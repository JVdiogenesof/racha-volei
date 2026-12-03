import { withConfirmedSetterSpots } from "@/lib/eventSetters";
import { createClient } from "@/lib/supabase/server";
import { embedAvatarUrls, imageUrlToDataUrl } from "@/lib/serverImageData";
import { loadArtAssets, loadArtFonts } from "@/lib/art/kit";
import { renderTeamArt } from "@/lib/art/racha";
import { teamBrandFor } from "@/lib/teamLogos";

export const dynamic = "force-dynamic";

// Arte individual de um time: ?modo=escalacao (antes do racha) ou ?modo=resultado.
// Somente leitura: nada aqui grava dados nem mexe em ranking.
type Line = { opponent: string; won: boolean | null; score: string | null; stage: string | null };

export async function GET(request: Request, context: { params: Promise<{ id: string; teamId: string }> }) {
  const { id, teamId } = await context.params;
  const mode = new URL(request.url).searchParams.get("modo") === "resultado" ? "resultado" : "escalacao";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Não autorizado", { status: 401 });

  const [{ data: event }, { data: team }] = await Promise.all([
    supabase.from("events").select("date, time, location, is_pre_torneio, is_mini_torneio").eq("id", id).maybeSingle(),
    supabase.from("teams").select("id, team_number, name, generation_id, team_generations(event_id)").eq("id", teamId).maybeSingle(),
  ]);
  const generationEvent = (team?.team_generations as unknown as { event_id: string } | null)?.event_id;
  if (!event || !team || generationEvent !== id) return new Response("Time não encontrado", { status: 404 });

  const [{ data: memberRows }, { data: confirmedRows }, { data: setterRows }, { data: teamRows }] = await Promise.all([
    supabase.from("team_members").select("profile_id, profiles(full_name, avatar_url, is_setter)").eq("team_id", teamId),
    supabase.from("attendance").select("profile_id").eq("event_id", id).eq("status", "confirmed"),
    supabase.from("event_setter_overrides").select("profile_id, is_setter").eq("event_id", id),
    supabase.from("teams").select("id, name, team_number").eq("generation_id", team.generation_id),
  ]);
  const confirmed = new Set((confirmedRows ?? []).map((row) => row.profile_id));
  const setters = await withConfirmedSetterSpots(supabase, id, new Map((setterRows ?? []).map((row) => [row.profile_id, row.is_setter])));
  const players = await embedAvatarUrls(
    (memberRows ?? []).filter((row) => confirmed.has(row.profile_id)).map((row) => {
      const profile = row.profiles as unknown as { full_name: string; avatar_url: string | null; is_setter: boolean } | null;
      return { id: row.profile_id, fullName: profile?.full_name ?? "Jogador", avatarUrl: profile?.avatar_url ?? null, isSetter: setters.get(row.profile_id) ?? profile?.is_setter ?? false };
    }),
  );
  const nameById = new Map((teamRows ?? []).map((row) => [row.id, row.name || `Time ${row.team_number}`]));

  const lines: Line[] = [];
  let wins = 0;
  let losses = 0;
  let placementLabel: string | null = null;
  if (mode === "resultado") {
    if (event.is_pre_torneio || event.is_mini_torneio) {
      const { data: matches } = await supabase.from("tournament_matches").select("stage, team_a_id, team_b_id, score_a, score_b").eq("event_id", id);
      for (const match of matches ?? []) {
        if (match.score_a == null || match.score_b == null) continue;
        if (match.team_a_id !== teamId && match.team_b_id !== teamId) continue;
        const mine = match.team_a_id === teamId ? match.score_a : match.score_b;
        const theirs = match.team_a_id === teamId ? match.score_b : match.score_a;
        const opponentId = match.team_a_id === teamId ? match.team_b_id : match.team_a_id;
        const won = mine === theirs ? null : mine > theirs;
        if (won === true) wins += 1;
        if (won === false) losses += 1;
        lines.push({ opponent: nameById.get(opponentId) ?? "Time", won, score: `${mine} x ${theirs}`, stage: match.stage === "final" ? "Final" : match.stage === "third_place" ? "Disputa de 3º" : null });
        if (match.stage === "final") placementLabel = won ? "CAMPEÃO" : "VICE-CAMPEÃO";
      }
    } else {
      const { data: rows } = await supabase.from("match_wins").select("team_id, loser_team_id, recorded_at").eq("event_id", id).order("recorded_at");
      for (const row of rows ?? []) {
        if (!row.loser_team_id) continue;
        if (row.team_id !== teamId && row.loser_team_id !== teamId) continue;
        const won = row.team_id === teamId;
        if (won) wins += 1; else losses += 1;
        lines.push({ opponent: nameById.get(won ? row.loser_team_id : row.team_id) ?? "Time", won, score: null, stage: null });
      }
    }
    if (!lines.length) return new Response("Ainda não há resultados deste time.", { status: 409 });
  }

  const brand = teamBrandFor(team.name);
  const [assets, fonts, teamLogo] = await Promise.all([
    loadArtAssets(request.url),
    loadArtFonts(request.url),
    brand ? imageUrlToDataUrl(new URL(brand.logo, request.url).toString()) : Promise.resolve(null),
  ]);
  return renderTeamArt({
    data: {
      mode,
      date: event.date,
      time: event.time,
      location: event.location,
      teamName: team.name || `Time ${team.team_number}`,
      placement: placementLabel,
      wins,
      losses,
      lines,
      players,
      teamLogo,
      accent: brand?.accent ?? "#c4b5fd",
    },
    assets,
    fonts,
    filename: `time-${mode}-${event.date}.png`,
  });
}
