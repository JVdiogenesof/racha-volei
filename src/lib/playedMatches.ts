import type { SupabaseClient } from "@supabase/supabase-js";
import type { Community } from "@/lib/community";
import { fetchAllIn } from "@/lib/fetchAll";
import { getPresentProfileIdsByEvent, getProfileIdsByTeam } from "@/lib/presence";

export type PlayedEvent = { id: string; date: string; mvpIds: string[] };
export type PlayedMatch = { eventId: string; winners: string[]; losers: string[]; high: number | null; low: number | null };

/**
 * Jogos lançados nos rachas encerrados, com quem estava em cada lado. Conta
 * TODO jogo com vencedor e perdedor (racha comum, Liga VPA e pré-torneio),
 * mesmo os que não entram no ranking: aqui é história, não classificação.
 */
export async function getPlayedMatches(supabase: SupabaseClient, community: Community, range?: { from: string; before: string }) {
  let query = supabase.from("events").select("id, date, mvp_profile_id, mvp_profile_id_2").eq("community", community).eq("status", "finished");
  if (range) query = query.gte("date", range.from).lt("date", range.before);
  const { data: eventRows, error } = await query.order("date", { ascending: false });
  if (error) throw new Error(error.message);
  const events: PlayedEvent[] = (eventRows ?? []).map((row) => ({
    id: row.id,
    date: row.date,
    mvpIds: [row.mvp_profile_id, row.mvp_profile_id_2].filter((id): id is string => Boolean(id)),
  }));
  const ids = events.map((event) => event.id);
  const [present, teams, { data: winRows, error: winError }, { data: scoreRows, error: scoreError }] = await Promise.all([
    getPresentProfileIdsByEvent(supabase, ids),
    getProfileIdsByTeam(supabase, ids),
    fetchAllIn(ids, (chunk, from, to) =>
      supabase
        .from("match_wins")
        .select("event_id, match_id, team_id, loser_team_id, winning_profile_ids, losing_profile_ids, winner_score, loser_score")
        .in("event_id", chunk)
        .not("loser_team_id", "is", null)
        .order("id")
        .range(from, to)),
    fetchAllIn(ids, (chunk, from, to) =>
      supabase.from("tournament_matches").select("id, score_a, score_b").in("event_id", chunk).not("score_a", "is", null).not("score_b", "is", null).order("id").range(from, to)),
  ]);
  if (winError || scoreError) throw new Error((winError ?? scoreError)!.message);
  const fillError = await teams.fill((winRows ?? []).flatMap((row) => [row.team_id, row.loser_team_id as string]));
  if (fillError) throw new Error(fillError.message);

  const scoreById = new Map((scoreRows ?? []).map((row) => [row.id, [Math.max(row.score_a, row.score_b), Math.min(row.score_a, row.score_b)] as const]));
  const matches: PlayedMatch[] = (winRows ?? []).map((row) => {
    const score = row.match_id ? scoreById.get(row.match_id) : undefined;
    // Quem de fato jogou a partida (cobre substituto); sem isso, o time.
    const side = (played: string[] | null, teamId: string) => (played?.length ? played : teams.byTeam.get(teamId) ?? []);
    return {
      eventId: row.event_id,
      winners: side(row.winning_profile_ids, row.team_id),
      losers: side(row.losing_profile_ids, row.loser_team_id as string),
      high: score?.[0] ?? row.winner_score,
      low: score?.[1] ?? row.loser_score,
    };
  });
  return { events, matches, present };
}

export type Played = Awaited<ReturnType<typeof getPlayedMatches>>;
