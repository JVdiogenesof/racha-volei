import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllIn } from "@/lib/fetchAll";

export type PodiumMember = { id: string; name: string; avatarUrl: string | null };
export type PodiumTeam = {
  place: 1 | 2 | 3;
  teamName: string;
  members: PodiumMember[];
  /** Placar da partida que decidiu a posição: pontos do time e do adversário. */
  scoreFor: number;
  scoreAgainst: number;
  against: string;
};
export type PreTorneioResult = {
  eventId: string;
  /** 1 = o primeiro pré-torneio da temporada. */
  number: number;
  date: string;
  location: string | null;
  podium: PodiumTeam[];
};

type TeamMemberRow = { team_id: string; profiles: { id: string; full_name: string; avatar_url: string | null } | null };
type MatchRow = { event_id: string; stage: string; team_a_id: string; team_b_id: string; score_a: number | null; score_b: number | null };

/** Resultado de todos os pré-torneios encerrados (campeão, vice e 3º lugar), do mais novo para o mais antigo. */
export async function getPreTorneioHistory(supabase: SupabaseClient, community: string): Promise<PreTorneioResult[]> {
  const { data: events } = await supabase
    .from("events")
    .select("id, date, location")
    .eq("community", community)
    .eq("is_pre_torneio", true)
    .eq("status", "finished")
    .order("date", { ascending: true });
  if (!events?.length) return [];

  const eventIds = events.map((event) => event.id as string);
  const { data: matches } = await supabase
    .from("tournament_matches")
    .select("event_id, stage, team_a_id, team_b_id, score_a, score_b")
    .in("event_id", eventIds)
    .in("stage", ["final", "third_place"]);
  const decided = ((matches ?? []) as MatchRow[]).filter((match) => match.score_a !== null && match.score_b !== null && match.score_a !== match.score_b);

  const teamIds = [...new Set(decided.flatMap((match) => [match.team_a_id, match.team_b_id]))];
  if (!teamIds.length) {
    return events.map((event, index) => ({ eventId: event.id, number: index + 1, date: event.date, location: event.location ?? null, podium: [] })).reverse();
  }

  const [{ data: teams }, { data: members }] = await Promise.all([
    supabase.from("teams").select("id, name").in("id", teamIds),
    fetchAllIn<TeamMemberRow>(teamIds, (chunk, from, to) =>
      supabase.from("team_members").select("team_id, profiles(id, full_name, avatar_url)").in("team_id", chunk).order("id").range(from, to) as unknown as PromiseLike<{ data: TeamMemberRow[] | null; error: { message: string } | null }>,
    ),
  ]);

  const nameByTeam = new Map((teams ?? []).map((team) => [team.id as string, team.name as string]));
  const membersByTeam = new Map<string, PodiumMember[]>();
  for (const row of members ?? []) {
    if (!row.profiles) continue;
    const list = membersByTeam.get(row.team_id) ?? [];
    list.push({ id: row.profiles.id, name: row.profiles.full_name, avatarUrl: row.profiles.avatar_url });
    membersByTeam.set(row.team_id, list);
  }

  const build = (match: MatchRow, place: 1 | 2 | 3, winner: boolean): PodiumTeam => {
    const aWon = (match.score_a as number) > (match.score_b as number);
    const teamId = winner === aWon ? match.team_a_id : match.team_b_id;
    const otherId = teamId === match.team_a_id ? match.team_b_id : match.team_a_id;
    const mine = teamId === match.team_a_id ? (match.score_a as number) : (match.score_b as number);
    const theirs = teamId === match.team_a_id ? (match.score_b as number) : (match.score_a as number);
    return {
      place,
      teamName: nameByTeam.get(teamId) ?? "Time",
      members: (membersByTeam.get(teamId) ?? []).sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
      scoreFor: mine,
      scoreAgainst: theirs,
      against: nameByTeam.get(otherId) ?? "Time",
    };
  };

  return events
    .map((event, index): PreTorneioResult => {
      const final = decided.find((match) => match.event_id === event.id && match.stage === "final");
      const third = decided.find((match) => match.event_id === event.id && match.stage === "third_place");
      const podium: PodiumTeam[] = [];
      if (final) podium.push(build(final, 1, true), build(final, 2, false));
      if (third) podium.push(build(third, 3, true));
      return { eventId: event.id as string, number: index + 1, date: event.date as string, location: (event.location as string | null) ?? null, podium };
    })
    .reverse();
}
