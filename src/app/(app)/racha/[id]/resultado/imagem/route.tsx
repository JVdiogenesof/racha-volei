import { loadArtAssets, loadArtFonts } from "@/lib/art/kit";
import { renderPodioArt } from "@/lib/art/podio";
import { imageUrlToDataUrl } from "@/lib/serverImageData";
import { teamIconFor } from "@/lib/teamLogos";
import { computeStandings } from "@/lib/torneioStandings";
import { createClient } from "@/lib/supabase/server";
import { embedAvatarUrls } from "@/lib/serverImageData";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type ResultTeam = { id: string; name: string; members: { fullName: string; avatarUrl: string | null }[] };
type MatchRow = {
  stage: "group" | "final" | "third_place";
  team_a_id: string;
  team_b_id: string;
  score_a: number | null;
  score_b: number | null;
};

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Não autorizado", { status: 401 });

  const [{ data: event, error: eventError }, { data: generation, error: generationError }] = await Promise.all([
    supabase.from("events").select("date, is_pre_torneio, is_mini_torneio").eq("id", id).maybeSingle(),
    supabase.from("team_generations").select("id").eq("event_id", id).order("generated_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (eventError || generationError) return new Response("Não foi possível carregar o resultado", { status: 500 });
  if (!event || (!event.is_pre_torneio && !event.is_mini_torneio)) return new Response("Resultado não encontrado", { status: 404 });
  if (!generation) return new Response("Os times ainda não foram gerados", { status: 409 });

  const [{ data: teamRows, error: teamsError }, { data: matchRows, error: matchesError }] = await Promise.all([
    supabase.from("teams").select("id, team_number, name").eq("generation_id", generation.id).order("team_number"),
    supabase.from("tournament_matches").select("stage, team_a_id, team_b_id, score_a, score_b").eq("event_id", id),
  ]);
  if (teamsError || matchesError) return new Response("Não foi possível carregar o pódio", { status: 500 });
  const teamIds = (teamRows ?? []).map((team) => team.id);
  const { data: memberRows, error: membersError } = teamIds.length
    ? await supabase.from("team_members").select("team_id, profile_id, profiles(full_name, avatar_url)").in("team_id", teamIds)
    : { data: [], error: null };
  if (membersError) return new Response("Não foi possível carregar os jogadores", { status: 500 });

  const members = await embedAvatarUrls((memberRows ?? []).map((member) => {
    const profile = member.profiles as unknown as { full_name: string; avatar_url: string | null } | null;
    return {
      id: member.profile_id,
      teamId: member.team_id,
      fullName: profile?.full_name ?? "Jogador",
      avatarUrl: profile?.avatar_url ?? null,
    };
  }));

  const teams: ResultTeam[] = (teamRows ?? []).map((team) => ({
    id: team.id,
    name: team.name || `Time ${team.team_number}`,
    members: members
      .filter((member) => member.teamId === team.id)
      .map((member) => ({ fullName: member.fullName, avatarUrl: member.avatarUrl })),
  }));
  const matches = (matchRows ?? []) as MatchRow[];
  const finalMatch = matches.find((match) => match.stage === "final");
  if (!finalMatch || finalMatch.score_a == null || finalMatch.score_b == null) {
    return new Response("O pódio estará disponível após o placar da final.", { status: 409 });
  }

  const standings = computeStandings(
    (teamRows ?? []).map((team) => ({ id: team.id, teamNumber: team.team_number, name: team.name })),
    matches.filter((match) => match.stage === "group").map((match) => ({
      teamAId: match.team_a_id,
      teamBId: match.team_b_id,
      scoreA: match.score_a,
      scoreB: match.score_b,
    })),
  );
  const thirdPlaceMatch = matches.find((match) => match.stage === "third_place");
  const championId = finalMatch.score_a > finalMatch.score_b ? finalMatch.team_a_id : finalMatch.team_b_id;
  const runnerUpId = championId === finalMatch.team_a_id ? finalMatch.team_b_id : finalMatch.team_a_id;
  const thirdId = thirdPlaceMatch?.score_a != null && thirdPlaceMatch.score_b != null
    ? thirdPlaceMatch.score_a > thirdPlaceMatch.score_b ? thirdPlaceMatch.team_a_id : thirdPlaceMatch.team_b_id
    : standings[2]?.teamId;
  const fourthId = thirdPlaceMatch?.score_a != null && thirdPlaceMatch.score_b != null
    ? thirdId === thirdPlaceMatch.team_a_id ? thirdPlaceMatch.team_b_id : thirdPlaceMatch.team_a_id
    : standings[3]?.teamId;
  const teamById = new Map(teams.map((team) => [team.id, team]));
  const placements = [championId, runnerUpId, thirdId, fourthId]
    .map((teamId, index) => ({ place: (index + 1) as 1 | 2 | 3 | 4, team: teamId ? teamById.get(teamId) : undefined }))
    .filter((entry): entry is { place: 1 | 2 | 3 | 4; team: ResultTeam } => Boolean(entry.team));
  const dateLabel = new Date(`${event.date}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }).toUpperCase();
  const formatLabel = event.is_pre_torneio ? "PRÉ-TORNEIO VPA" : "LIGA VPA";
  const [assets, fonts] = await Promise.all([loadArtAssets(request.url), loadArtFonts(request.url)]);
  return renderPodioArt({
    placements: await Promise.all(placements.map(async ({ place, team }) => {
      const icon = teamIconFor(team.name);
      return { place, name: team.name, iconUrl: icon ? await imageUrlToDataUrl(new URL(icon, request.url).toString()) : null, members: team.members };
    })),
    formatLabel,
    dateLabel,
    assets,
    fonts,
    filename: `podio-racha-${event.date}.png`,
  });
}
