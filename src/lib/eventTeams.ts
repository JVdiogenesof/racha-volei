import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getActiveCommunity } from "@/lib/community";
import { getRatingsFor, getRatingWeights } from "@/lib/ratings";
import { finalScoresForPlayer, overallScore } from "@/lib/scoring";
import { mergeConfirmedSetterSpots } from "@/lib/eventSetters";
import { computeStandings, generateRoundRobinPairs, roundRobinPairKey } from "@/lib/torneioStandings";
import { teamDisplayName } from "@/lib/teamNames";

export type EventTeamMember = {
  teamMemberId: string;
  profileId: string;
  fullName: string;
  avatarUrl: string | null;
  overall: number;
  isSetter: boolean;
};

export type EventTeam = {
  id: string;
  teamNumber: number;
  name: string;
  wins: number;
  losses: number;
  /** Jogador de referência (o de maior nota), pra identificar o time na quadra. */
  hint: string | null;
  members: EventTeamMember[];
};

export type EventMatch = { id: string; teamAId: string; teamBId: string; scoreA: number | null; scoreB: number | null };

export type Confrontation = { id: string; winnerTeamId: string; loserTeamId: string; winnerScore: number | null; loserScore: number | null };

/** O que as telas de Times e de Confrontos têm em comum. */
export async function loadEventTeams(eventId: string) {
  const profile = await requireProfile();
  const supabase = await createClient();
  const community = await getActiveCommunity();

  type MemberRow = { id: string; team_id: string; profile_id: string; profiles: unknown };
  type GenerationRow = {
    id: string;
    generated_at: string;
    teams: { id: string; team_number: number; name: string; team_members: MemberRow[] }[];
  };
  // Tudo que só depende do racha vai junto: times e jogadores vêm dentro da
  // geração mais recente (antes eram três idas ao banco, uma depois da outra).
  const [{ data: event }, { data: generationRow }, { data: attendanceRows }, { data: setterOverrideRows }, { data: winRows }, { data: tournamentMatchRows }, weights] = await Promise.all([
    supabase
      .from("events")
      .select("id, date, num_teams, team_size, official_list_open, is_pre_torneio, is_mini_torneio, community, status, special_rank_bonus")
      .eq("id", eventId)
      .maybeSingle(),
    supabase
      .from("team_generations")
      .select("id, generated_at, teams(id, team_number, name, team_members(id, team_id, profile_id, profiles(full_name, avatar_url, is_setter)))")
      .eq("event_id", eventId)
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle() as unknown as PromiseLike<{ data: GenerationRow | null }>,
    supabase
      .from("attendance")
      .select("profile_id, status, uses_setter_spot, profiles(full_name, avatar_url)")
      .eq("event_id", eventId)
      .in("status", ["confirmed", "interested"]),
    supabase.from("event_setter_overrides").select("profile_id, is_setter").eq("event_id", eventId),
    supabase
      .from("match_wins")
      .select("id, team_id, loser_team_id, recorded_at, winner_score, loser_score")
      .eq("event_id", eventId)
      .order("recorded_at", { ascending: false }),
    supabase
      .from("tournament_matches")
      .select("id, stage, team_a_id, team_b_id, score_a, score_b")
      .eq("event_id", eventId),
    getRatingWeights(supabase),
  ]);
  if (!event) notFound();
  if (event.community !== community) notFound();
  const isTournament = Boolean(event.is_pre_torneio || event.is_mini_torneio);
  const confirmedAttendance = attendanceRows ?? [];
  const setterOverrides = mergeConfirmedSetterSpots(
    new Map((setterOverrideRows ?? []).map((row) => [row.profile_id, row.is_setter])),
    (attendanceRows ?? []).filter((row) => row.status === "confirmed"),
  );
  const generation = generationRow ? { id: generationRow.id, generated_at: generationRow.generated_at } : null;

  let teams: EventTeam[] = [];
  let groupMatches: EventMatch[] = [];
  let finalMatch: EventMatch | null = null;
  let thirdPlaceMatch: EventMatch | null = null;
  let confrontations: Confrontation[] = [];

  if (generationRow) {
    const teamRows = [...(generationRow.teams ?? [])].sort((a, b) => a.team_number - b.team_number);
    const memberRows = teamRows.flatMap((team) => team.team_members ?? []);
    const { selfByProfile, organizerByProfile } = await getRatingsFor(supabase, memberRows.map((member) => member.profile_id));

    const winsByTeam = new Map<string, number>();
    const lossesByTeam = new Map<string, number>();
    for (const win of winRows ?? []) {
      winsByTeam.set(win.team_id, (winsByTeam.get(win.team_id) ?? 0) + 1);
      if (win.loser_team_id) lossesByTeam.set(win.loser_team_id, (lossesByTeam.get(win.loser_team_id) ?? 0) + 1);
    }

    if (!isTournament) {
      confrontations = (winRows ?? [])
        .filter((win): win is typeof win & { loser_team_id: string } => Boolean(win.loser_team_id))
        .map((win) => ({ id: win.id, winnerTeamId: win.team_id, loserTeamId: win.loser_team_id, winnerScore: win.winner_score, loserScore: win.loser_score }));
    }

    teams = (teamRows ?? []).map((team) => {
      const members = (memberRows ?? [])
        .filter((member) => member.team_id === team.id)
        .map((member) => {
          const person = member.profiles as unknown as { full_name: string; avatar_url: string | null; is_setter: boolean } | null;
          const scores = finalScoresForPlayer(
            selfByProfile.get(member.profile_id) ?? {},
            organizerByProfile.get(member.profile_id) ?? {},
            weights.selfWeight,
            weights.organizerWeight,
          );
          return {
            teamMemberId: member.id as string,
            profileId: member.profile_id as string,
            fullName: person?.full_name ?? "—",
            avatarUrl: person?.avatar_url ?? null,
            overall: overallScore(scores),
            isSetter: setterOverrides.get(member.profile_id) ?? person?.is_setter ?? false,
          };
        });
      const reference = [...members].sort((a, b) => b.overall - a.overall || a.fullName.localeCompare(b.fullName, "pt-BR"))[0];
      return {
        id: team.id as string,
        teamNumber: team.team_number as number,
        name: teamDisplayName({ name: team.name, teamNumber: team.team_number }),
        wins: winsByTeam.get(team.id) ?? 0,
        losses: lossesByTeam.get(team.id) ?? 0,
        hint: reference?.fullName ?? null,
        members,
      };
    });

    if (isTournament) {
      const matchRows = tournamentMatchRows;

      const toMatch = (match: NonNullable<typeof matchRows>[number]): EventMatch => ({
        id: match.id,
        teamAId: match.team_a_id,
        teamBId: match.team_b_id,
        scoreA: match.score_a,
        scoreB: match.score_b,
      });
      const groupOrder = new Map(
        generateRoundRobinPairs(teams.map((team) => team.id))
          .map(([teamAId, teamBId], index) => [roundRobinPairKey(teamAId, teamBId), index]),
      );
      groupMatches = (matchRows ?? [])
        .filter((match) => match.stage === "group")
        .map(toMatch)
        .sort((first, second) => (
          (groupOrder.get(roundRobinPairKey(first.teamAId, first.teamBId)) ?? Number.MAX_SAFE_INTEGER)
          - (groupOrder.get(roundRobinPairKey(second.teamAId, second.teamBId)) ?? Number.MAX_SAFE_INTEGER)
        ));
      finalMatch = (matchRows ?? []).filter((match) => match.stage === "final").map(toMatch)[0] ?? null;
      thirdPlaceMatch = (matchRows ?? []).filter((match) => match.stage === "third_place").map(toMatch)[0] ?? null;
    }
  }

  const standings = isTournament && groupMatches.length
    ? computeStandings(teams.map((team) => ({ id: team.id, teamNumber: team.teamNumber, name: team.name })), groupMatches)
    : [];

  return {
    profile,
    event,
    generation,
    isTournament,
    teams,
    attendance: confirmedAttendance ?? [],
    confrontations,
    groupMatches,
    finalMatch,
    thirdPlaceMatch,
    standings,
    canManage: profile.is_organizer && event.status !== "cancelled",
    eventDateLabel: new Date(`${event.date}T00:00:00`).toLocaleDateString("pt-BR"),
  };
}
