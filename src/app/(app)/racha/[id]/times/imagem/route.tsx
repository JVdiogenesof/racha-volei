import { withConfirmedSetterSpots } from "@/lib/eventSetters";
import { createClient } from "@/lib/supabase/server";
import { embedAvatarUrls } from "@/lib/serverImageData";

import { loadArtAssets, loadArtFonts } from "@/lib/art/kit";
import { renderTeamsArt, type TeamsArtData } from "@/lib/art/racha";

export const dynamic = "force-dynamic";
// Desenhar 20 a 30 jogadores com foto leva uns 8 segundos: sem isso a Vercel cortaria em 10 s.
export const maxDuration = 60;

export type { TeamsArtData };

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Não autorizado", { status: 401 });

  const [{ data: event, error: eventError }, { data: generation, error: generationError }] = await Promise.all([
    supabase.from("events").select("date, time, location, is_pre_torneio").eq("id", id).maybeSingle(),
    supabase.from("team_generations").select("id").eq("event_id", id).order("generated_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (eventError || generationError) return new Response("Não foi possível carregar os times", { status: 500 });
  if (!event) return new Response("Racha não encontrado", { status: 404 });
  if (!generation) return new Response("Os times ainda não foram gerados", { status: 409 });

  const { data: teamRows, error: teamError } = await supabase.from("teams").select("id, team_number, name").eq("generation_id", generation.id).order("team_number");
  if (teamError) return new Response("Não foi possível carregar os times", { status: 500 });
  const teamIds = (teamRows ?? []).map((team) => team.id);
  if (!teamIds.length) return new Response("Nenhum time encontrado", { status: 409 });

  const [{ data: memberRows, error: memberError }, { data: confirmedRows, error: confirmedError }, { data: setterOverrideRows, error: setterOverrideError }] = await Promise.all([
    supabase.from("team_members").select("team_id, profile_id, profiles(full_name, avatar_url, is_setter)").in("team_id", teamIds),
    supabase.from("attendance").select("profile_id").eq("event_id", id).eq("status", "confirmed"),
    supabase.from("event_setter_overrides").select("profile_id, is_setter").eq("event_id", id),
  ]);
  if (memberError || confirmedError || setterOverrideError) return new Response("Não foi possível carregar os jogadores", { status: 500 });

  const confirmedIds = new Set((confirmedRows ?? []).map((row) => row.profile_id));
  const setterOverrides = await withConfirmedSetterSpots(supabase, id, new Map((setterOverrideRows ?? []).map((row) => [row.profile_id, row.is_setter])));
  const players = await embedAvatarUrls((memberRows ?? []).filter((row) => confirmedIds.has(row.profile_id)).map((row) => {
    const profile = row.profiles as unknown as { full_name: string; avatar_url: string | null; is_setter: boolean } | null;
    return { id: row.profile_id, teamId: row.team_id, fullName: profile?.full_name ?? "Jogador", avatarUrl: profile?.avatar_url ?? null, isSetter: setterOverrides.get(row.profile_id) ?? profile?.is_setter ?? false };
  }));
  const data: TeamsArtData = {
    date: event.date,
    time: event.time,
    location: event.location,
    isPreTournament: event.is_pre_torneio,
    teams: (teamRows ?? []).map((team) => ({ id: team.id, teamNumber: team.team_number, name: team.name, members: players.filter((player) => player.teamId === team.id) })),
  };
  const [assets, fonts] = await Promise.all([loadArtAssets(request.url), loadArtFonts(request.url)]);
  return renderTeamsArt({ data, assets, fonts, filename: `times-racha-${data.date}.png` });
}
