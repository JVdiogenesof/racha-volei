import Link from "next/link";
import { withConfirmedSetterSpots } from "@/lib/eventSetters";
import { canSeePlayerNotes } from "@/lib/noteVisibility";
import { notFound } from "next/navigation";
import { Medal, RefreshCw, Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getRatingsFor, getRatingWeights } from "@/lib/ratings";
import { finalScoresForPlayer, overallScore } from "@/lib/scoring";
import { computeStandings, generateRoundRobinPairs, roundRobinPairKey } from "@/lib/torneioStandings";
import { PlayerActionSelect } from "@/components/PlayerActionSelect";
import { SwapPlayerRow, TeamSwapBoard } from "@/components/TeamSwapBoard";
import { AddToTeamSelect } from "@/components/AddToTeamSelect";
import { SetterBadge } from "@/components/SetterBadge";
import { Avatar } from "@/components/Avatar";
import { NormalMatchRecorder } from "@/components/NormalMatchRecorder";
import { ExportTeamsButton } from "@/components/ExportTeamsButton";
import { ShareTeamsArtButton } from "@/components/ShareTeamsArtButton";
import { ShareConfrontationsArtButton } from "@/components/ShareConfrontationsArtButton";
import { TournamentMatchScoreForm } from "@/components/TournamentMatchScoreForm";
import { ResetGroupStageButton } from "@/components/ResetGroupStageButton";
import { UndoFinalButton } from "@/components/UndoFinalButton";
import { TeamsGenerationDock } from "@/components/TeamsGenerationDock";
import { CancelTeamsButton } from "@/components/CancelTeamsButton";
import { ActionForm } from "@/components/ActionForm";
import { VictoryTeamCard } from "@/components/VictoryTeamCard";
import { TeamsWorkspaceTabs } from "@/components/TeamsWorkspaceTabs";
import { teamFormatLabel } from "@/lib/rachaFormat";
import { getActiveCommunity } from "@/lib/community";
import { teamDisplayName } from "@/lib/teamNames";
import { FloatingDock } from "@/components/FloatingDock";
import { teamBrandFor } from "@/lib/teamLogos";
import { TeamBadge } from "@/components/TeamBadge";
import { ShareTeamArtButton } from "@/components/ShareTeamArtButton";
import {
  generateTeams,
  cancelTeams,
  addToTeam,
  moveMember,
  swapMembers,
  replaceMember,
  removeFromTeam,
  recordNormalMatch,
  undoNormalMatch,
  recordTournamentMatchScore,
  generateMiniTournamentSchedule,
  resetGroupStage,
  undoFinal,
  simulateTeams,
} from "./actions";

export default async function TimesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requireProfile();
  const supabase = await createClient();
  const community = await getActiveCommunity();

  const [{ data: event }, { data: generation }, { data: confirmedAttendance }, { data: setterOverrideRows }] = await Promise.all([
    supabase
      .from("events")
      .select("id, date, num_teams, team_size, official_list_open, is_pre_torneio, is_mini_torneio, community, status")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("team_generations")
      .select("id, generated_at")
      .eq("event_id", id)
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("attendance")
      .select("profile_id, status, profiles(full_name, avatar_url)")
      .eq("event_id", id)
      .in("status", ["confirmed", "interested"]),
    supabase.from("event_setter_overrides").select("profile_id, is_setter").eq("event_id", id),
  ]);
  if (!event) notFound();
  if (event.community !== community) notFound();
  const canManage = profile.is_organizer && event.status !== "cancelled";
  const canRegenerate = canManage && event.status !== "finished";
  const isTournament = event.is_pre_torneio || event.is_mini_torneio;
  const setterOverrides = await withConfirmedSetterSpots(supabase, id, new Map((setterOverrideRows ?? []).map((row) => [row.profile_id, row.is_setter])));

  let teams: {
    id: string;
    teamNumber: number;
    name: string;
    wins: number;
    losses: number;
    members: {
      teamMemberId: string;
      profileId: string;
      fullName: string;
      avatarUrl: string | null;
      overall: number;
      isSetter: boolean;
    }[];
  }[] = [];

  type MatchLite = { id: string; teamAId: string; teamBId: string; scoreA: number | null; scoreB: number | null };
  let groupMatches: MatchLite[] = [];
  let finalMatch: MatchLite | null = null;
  let thirdPlaceMatch: MatchLite | null = null;
  let standings: ReturnType<typeof computeStandings> = [];
  let normalConfrontations: { id: string; winnerTeamId: string; loserTeamId: string; winnerScore: number | null; loserScore: number | null }[] = [];

  if (generation) {
    const { data: teamRows } = await supabase
      .from("teams")
      .select("id, team_number, name")
      .eq("generation_id", generation.id)
      .order("team_number");

    const teamIds = (teamRows ?? []).map((t) => t.id);

    const { data: memberRows } = await supabase
      .from("team_members")
      .select("id, team_id, profile_id, profiles(full_name, avatar_url, is_setter)")
      .in("team_id", teamIds);
    const memberProfileIds = (memberRows ?? []).map((m) => m.profile_id);

    const [{ selfByProfile, organizerByProfile }, weights, { data: winRows }] = await Promise.all([
      getRatingsFor(supabase, memberProfileIds),
      getRatingWeights(supabase),
      supabase
        .from("match_wins")
        .select("id, team_id, loser_team_id, recorded_at, winner_score, loser_score")
        .eq("event_id", id)
        .order("recorded_at", { ascending: false }),
    ]);

    const winsByTeam = new Map<string, number>();
    const lossesByTeam = new Map<string, number>();
    for (const w of winRows ?? []) {
      winsByTeam.set(w.team_id, (winsByTeam.get(w.team_id) ?? 0) + 1);
      if (w.loser_team_id) lossesByTeam.set(w.loser_team_id, (lossesByTeam.get(w.loser_team_id) ?? 0) + 1);
    }

    if (!isTournament) {
      normalConfrontations = (winRows ?? [])
        .filter((win): win is typeof win & { loser_team_id: string } => Boolean(win.loser_team_id))
        .map((win) => ({ id: win.id, winnerTeamId: win.team_id, loserTeamId: win.loser_team_id, winnerScore: win.winner_score, loserScore: win.loser_score }));
    }

    teams = (teamRows ?? []).map((t) => ({
      id: t.id,
      teamNumber: t.team_number,
      name: t.name,
      wins: winsByTeam.get(t.id) ?? 0,
      losses: lossesByTeam.get(t.id) ?? 0,
      members: (memberRows ?? [])
        .filter((m) => m.team_id === t.id)
        .map((m) => {
          const p = m.profiles as unknown as { full_name: string; avatar_url: string | null; is_setter: boolean } | null;
          const scores = finalScoresForPlayer(
            selfByProfile.get(m.profile_id) ?? {},
            organizerByProfile.get(m.profile_id) ?? {},
            weights.selfWeight,
            weights.organizerWeight,
          );
          return {
            teamMemberId: m.id,
            profileId: m.profile_id,
            fullName: p?.full_name ?? "—",
            avatarUrl: p?.avatar_url ?? null,
            overall: overallScore(scores),
            isSetter: setterOverrides.get(m.profile_id) ?? p?.is_setter ?? false,
          };
        }),
    }));

    if (isTournament) {
      const { data: matchRows } = await supabase
        .from("tournament_matches")
        .select("id, stage, team_a_id, team_b_id, score_a, score_b")
        .eq("event_id", id);

      const toMatch = (m: NonNullable<typeof matchRows>[number]) => ({
        id: m.id,
        teamAId: m.team_a_id,
        teamBId: m.team_b_id,
        scoreA: m.score_a,
        scoreB: m.score_b,
      });
      const groupOrder = new Map(
        generateRoundRobinPairs((teamRows ?? []).map((team) => team.id))
          .map(([teamAId, teamBId], index) => [roundRobinPairKey(teamAId, teamBId), index]),
      );
      groupMatches = (matchRows ?? [])
        .filter((m) => m.stage === "group")
        .map(toMatch)
        .sort((first, second) => (
          (groupOrder.get(roundRobinPairKey(first.teamAId, first.teamBId)) ?? Number.MAX_SAFE_INTEGER)
          - (groupOrder.get(roundRobinPairKey(second.teamAId, second.teamBId)) ?? Number.MAX_SAFE_INTEGER)
        ));
      finalMatch = (matchRows ?? []).filter((m) => m.stage === "final").map(toMatch)[0] ?? null;
      thirdPlaceMatch = (matchRows ?? []).filter((m) => m.stage === "third_place").map(toMatch)[0] ?? null;

      standings = computeStandings(
        teams.map((t) => ({ id: t.id, teamNumber: t.teamNumber, name: t.name })),
        groupMatches,
      );
    }
  }

  const teamLabelById = new Map(teams.map((t) => [t.id, teamDisplayName(t)]));
  // Um jogador de referência por time (o de maior nota; desempate por nome),
  // pra achar o time na quadra sem voltar na aba de times.
  const teamHintById = new Map(
    teams.map((t) => {
      const reference = [...t.members].sort((a, b) => b.overall - a.overall || a.fullName.localeCompare(b.fullName, "pt-BR"))[0];
      return [t.id, reference?.fullName ?? null] as const;
    }),
  );

  const eventDateLabel = new Date(`${event.date}T00:00:00`).toLocaleDateString("pt-BR");
  const allMembersFlat = teams.flatMap((t) =>
    t.members.map((m) => ({ teamMemberId: m.teamMemberId, fullName: m.fullName, teamNumber: t.teamNumber, teamName: t.name })),
  );

  // Gente confirmada que entrou depois da geração dos times (ex: substituiu
  // alguém que saiu) e por isso ainda não tem uma linha em team_members.
  const assignedProfileIds = new Set(teams.flatMap((t) => t.members.map((m) => m.profileId)));
  const unassignedConfirmed = (confirmedAttendance ?? [])
    .filter((a) => a.status === "confirmed")
    .filter((a) => !assignedProfileIds.has(a.profile_id))
    .map((a) => ({
      profileId: a.profile_id,
      fullName: (a.profiles as unknown as { full_name: string } | null)?.full_name ?? "?",
    }));
  const unassignedInterested = (confirmedAttendance ?? [])
    .filter((a) => a.status === "interested")
    .filter((a) => !assignedProfileIds.has(a.profile_id))
    .map((a) => ({
      profileId: a.profile_id,
      fullName: (a.profiles as unknown as { full_name: string } | null)?.full_name ?? "?",
    }));
  const addablePlayers = [
    ...unassignedConfirmed.map((player) => ({ ...player, status: "confirmed" as const })),
    ...unassignedInterested.map((player) => ({ ...player, status: "interested" as const })),
  ].sort((a, b) => a.fullName.localeCompare(b.fullName, "pt-BR"));

  // O caminho inverso: gente que já saiu da lista de confirmados mas ainda
  // está presa num time (a geração de times não se atualiza sozinha quando
  // alguém sai depois de gerada).
  const confirmedProfileIds = new Set(
    (confirmedAttendance ?? []).filter((a) => a.status === "confirmed").map((a) => a.profile_id),
  );
  const orphanedTeamMemberIds = new Set(
    teams.flatMap((t) => t.members.filter((m) => !confirmedProfileIds.has(m.profileId)).map((m) => m.teamMemberId)),
  );
  const orphanedMembers = teams.flatMap((t) =>
    t.members
      .filter((m) => !confirmedProfileIds.has(m.profileId))
      .map((m) => ({ fullName: m.fullName, teamName: t.name })),
  );

  const fixedTeamPlayerPool = (confirmedAttendance ?? [])
    .filter((a) => a.status === "confirmed")
    .map((a) => {
      const p = a.profiles as unknown as { full_name: string; avatar_url: string | null } | null;
      return { profileId: a.profile_id, fullName: p?.full_name ?? "?", avatarUrl: p?.avatar_url ?? null };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "pt-BR"));

  const tournamentMatchCount = groupMatches.length + (finalMatch ? 1 : 0) + (thirdPlaceMatch ? 1 : 0);
  const tournamentPlayedCount = [...groupMatches, finalMatch, thirdPlaceMatch].filter(
    (match) => match?.scoreA != null && match?.scoreB != null,
  ).length;
  const groupStageComplete = groupMatches.length > 0 && groupMatches.every(
    (match) => match.scoreA != null && match.scoreB != null,
  );
  const bottomMatchComplete = thirdPlaceMatch?.scoreA != null && thirdPlaceMatch.scoreB != null;
  const showActionDock = Boolean(generation) || canManage;

  return (
    <div className={`space-y-4 ${showActionDock ? "pb-40" : ""}`}>
      <header>
        <Link href={`/racha/${id}`} className="text-[10px] font-bold uppercase tracking-[0.14em] text-purple-300 hover:text-purple-200">← Racha · {eventDateLabel}</Link>
        <div className="mt-0.5 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-black text-white">Times e confrontos</h1>
          {event.is_pre_torneio && <span className="rounded-full border border-amber-300/20 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">PRÉ-TORNEIO</span>}
          {event.is_mini_torneio && <span className="inline-flex items-center gap-1 rounded-full border border-cyan-300/20 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-bold text-cyan-100"><Medal className="h-3 w-3" /> MINI TORNEIO</span>}
        </div>
        <p className="mt-1 text-xs text-white/50">{event.num_teams} times · {teamFormatLabel(event.team_size)}</p>
      </header>

      {showActionDock && (
        <FloatingDock>
          {canRegenerate && (
            <TeamsGenerationDock
              eventId={id}
              confirmedPlayers={fixedTeamPlayerPool}
              teamSize={event.team_size}
              generateAction={generateTeams}
              simulateAction={simulateTeams}
              hasGeneration={Boolean(generation)}
              canGenerate={Boolean(event.official_list_open || generation)}
              showNotes={canSeePlayerNotes(profile)}
            />
          )}
          {generation && (
            <>
              {canRegenerate && <CancelTeamsButton eventId={id} action={cancelTeams} />}
              <ShareTeamsArtButton eventId={id} eventDate={event.date} compact />
              <ExportTeamsButton eventDateLabel={eventDateLabel} teams={teams.map((team) => ({ teamNumber: team.teamNumber, name: team.name, members: team.members }))} compact />
            </>
          )}
          {finalMatch?.scoreA != null && finalMatch.scoreB != null && (
            <Link href={`/racha/${id}/resumo`} aria-label="Como foi o racha" title="Como foi o racha" className="flex h-11 w-11 items-center justify-center rounded-full border border-amber-300/30 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20">
              <Trophy className="h-5 w-5" />
            </Link>
          )}
        </FloatingDock>
      )}

      {generation && canManage && orphanedMembers.length > 0 && (
        <p className="rounded-xl border border-red-500/30 bg-red-500/15 px-4 py-3 text-sm text-red-300">
          {orphanedMembers.map((p) => `${p.fullName} (${p.teamName})`).join(", ")}{" "}
          {orphanedMembers.length === 1 ? "não está mais confirmado(a)" : "não estão mais confirmados(as)"} mas ainda{" "}
          {orphanedMembers.length === 1 ? "está" : "estão"} no time — use &ldquo;Substituir por&rdquo; (se já tiver
          alguém pra entrar no lugar) ou &ldquo;Remover do time&rdquo;.
        </p>
      )}

      {generation && canManage && unassignedConfirmed.length > 0 && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/15 px-4 py-3 text-sm text-amber-300">
          {unassignedConfirmed.map((p) => p.fullName).join(", ")}{" "}
          {unassignedConfirmed.length === 1 ? "está confirmado(a)" : "estão confirmados(as)"} mas ainda{" "}
          {unassignedConfirmed.length === 1 ? "não foi colocado(a)" : "não foram colocados(as)"} em nenhum time — use
          &ldquo;Completar time&rdquo; no card que ainda tem vaga.
        </p>
      )}

      {!generation && !event.official_list_open && (
        <p className="text-sm text-white/60">
          Os times oficiais só podem ser gerados depois que a lista oficial do racha abrir
          {canManage ? " — mas dá para usar o botão de simulação na ilha inferior." : "."}
        </p>
      )}

      {!generation && event.official_list_open && (
        <p className="text-sm text-white/60">
          Os times ainda não foram gerados. {canManage ? "Use o botão roxo de gerar times na ilha inferior." : "Aguarde o organizador gerar."}
        </p>
      )}

      {generation && (
        <TeamsWorkspaceTabs
          teamCount={teams.length}
          matchCount={isTournament ? tournamentMatchCount : normalConfrontations.length}
          standingCount={isTournament && groupMatches.length > 0 ? standings.length : 0}
          teamsContent={
            <TeamSwapBoard
              enabled={canManage}
              eventId={id}
              swapAction={swapMembers}
              moreOptions={Object.fromEntries(
                canManage
                  ? teams.flatMap((team) =>
                      team.members.map((member) => [
                        member.teamMemberId,
                        <PlayerActionSelect
                          key={member.teamMemberId}
                          moveAction={moveMember}
                          swapAction={swapMembers}
                          replaceAction={replaceMember}
                          removeAction={removeFromTeam}
                          eventId={id}
                          teamMemberId={member.teamMemberId}
                          currentTeamId={team.id}
                          fullName={member.fullName}
                          teams={teams.map((item) => ({ id: item.id, teamNumber: item.teamNumber, name: item.name }))}
                          otherMembers={allMembersFlat.filter((item) => item.teamMemberId !== member.teamMemberId)}
                          unassignedConfirmed={unassignedConfirmed}
                        />,
                      ]),
                    )
                  : [],
              )}
            >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {canManage && (
                <p className="text-xs text-white/45 sm:col-span-2 lg:col-span-3">Para trocar, toque em um jogador e depois em quem vai para o lugar dele.</p>
              )}
              {teams.map((team) => {
                const sum = team.members.reduce((total, member) => total + member.overall, 0);
                return (
                  <VictoryTeamCard key={team.id} teamId={team.id}>
                    {teamBrandFor(team.name) && (
                      <div className="-mx-1 mb-3 flex justify-center rounded-xl p-2" style={{ background: teamBrandFor(team.name)!.panel, border: `1px solid ${teamBrandFor(team.name)!.accent}55` }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={teamBrandFor(team.name)!.logoWeb} alt={`Time ${team.name}`} className="h-auto w-full max-w-[220px] object-contain" />
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-white">{team.name}</h3>
                      <div className="flex items-center gap-2">
                        {!isTournament && <span className="rounded-full bg-purple-400/10 px-2 py-1 text-[11px] font-bold text-purple-200">{team.wins}V · {team.losses}D</span>}
                        {canSeePlayerNotes(profile) && <span className="text-[11px] text-white/35">{sum.toFixed(1)}</span>}
                      </div>
                    </div>

                    <ul className="mt-2.5 divide-y divide-white/8">
                      {team.members.map((member) => (
                        <li key={member.teamMemberId} className="py-1 first:pt-0 last:pb-0">
                          <SwapPlayerRow teamMemberId={member.teamMemberId} teamId={team.id} fullName={member.fullName}>
                            <span className="flex min-w-0 flex-1 items-center gap-2 py-1">
                              <Avatar src={member.avatarUrl} name={member.fullName} size="sm" />
                              <span className="min-w-0 flex-1 truncate text-sm text-white">{member.fullName}</span>
                              {member.isSetter && <SetterBadge />}
                              {orphanedTeamMemberIds.has(member.teamMemberId) && <span title="Não está mais confirmado(a)" className="h-2 w-2 shrink-0 rounded-full bg-red-400" />}
                              {canSeePlayerNotes(profile) && <span className="shrink-0 text-xs text-white/35">{member.overall.toFixed(1)}</span>}
                            </span>
                          </SwapPlayerRow>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-3 flex flex-wrap gap-2 border-t border-white/8 pt-3">
                      <ShareTeamArtButton eventId={id} teamId={team.id} teamName={team.name} mode="escalacao" />
                      {(event.status === "finished" || team.wins + team.losses > 0 || finalMatch?.scoreA != null) && (
                        <ShareTeamArtButton eventId={id} teamId={team.id} teamName={team.name} mode="resultado" />
                      )}
                    </div>

                    {canManage && team.members.length < event.team_size && (
                      <div className="mt-3 border-t border-white/8 pt-3">
                        <AddToTeamSelect action={addToTeam} eventId={id} teamId={team.id} players={addablePlayers} />
                      </div>
                    )}
                  </VictoryTeamCard>
                );
              })}
            </div>
            </TeamSwapBoard>
          }
          matchesContent={
            isTournament ? (
              <div className="flex flex-col gap-3">
                {event.is_mini_torneio && groupMatches.length === 0 && (
                  <section className="rounded-2xl border border-cyan-300/20 bg-gradient-to-br from-cyan-400/10 to-purple-500/10 p-5 text-center sm:p-7">
                    <Medal className="mx-auto h-9 w-9 text-cyan-200" strokeWidth={1.8} />
                    <h2 className="mt-3 text-lg font-bold text-white">Tabela do mini torneio</h2>
                    <p className="mx-auto mt-1 max-w-md text-sm text-white/55">
                      Gere todos os confrontos da fase inicial. Cada time enfrentará todos os outros uma vez.
                    </p>
                    {canManage ? (
                      <ActionForm action={generateMiniTournamentSchedule} successMessage="Tabela de jogos gerada!" className="mt-4">
                        <input type="hidden" name="eventId" value={id} />
                        <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-bold text-[#09252b] transition hover:bg-cyan-300 active:scale-[0.98]">
                          <RefreshCw className="h-4 w-4" strokeWidth={2.2} />
                          Gerar tabela de jogos
                        </button>
                      </ActionForm>
                    ) : (
                      <p className="mt-4 text-sm text-white/45">Aguarde um administrador gerar a tabela.</p>
                    )}
                  </section>
                )}

                {event.is_mini_torneio && groupMatches.length > 0 && (
                  <section className="rounded-xl border border-cyan-300/20 bg-gradient-to-br from-cyan-400/[0.09] to-purple-500/[0.08] p-3.5 sm:p-4">
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <h2 className="font-semibold text-white">Classificação ao vivo</h2>
                        <p className="text-xs text-white/50">Os dois primeiros vão para a final. Os dois últimos jogam entre si.</p>
                      </div>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${groupStageComplete ? "bg-emerald-400/15 text-emerald-200" : "bg-cyan-400/15 text-cyan-100"}`}>
                        {groupStageComplete ? "DEFINIDA" : "PARCIAL"}
                      </span>
                    </div>
                    <ol className="mt-3 space-y-2">
                      {standings.map((standing, index) => {
                        const advancesToFinal = index < 2;
                        const playsBottomMatch = index >= standings.length - 2;
                        return (
                          <li key={standing.teamId} className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-3 py-2.5 ${advancesToFinal ? "border-amber-300/25 bg-amber-400/[0.08]" : "border-white/10 bg-black/10"}`}>
                            <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${advancesToFinal ? "bg-amber-400/15 text-amber-200" : "bg-white/5 text-white/50"}`}>{index + 1}</span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-white"><TeamBadge name={standing.name} size={24} hint={teamHintById.get(standing.teamId)} /></p>
                              <p className={`mt-0.5 text-[10px] font-bold ${advancesToFinal ? "text-amber-200/85" : "text-white/45"}`}>{advancesToFinal ? "VAI PARA A FINAL" : playsBottomMatch ? "JOGO DOS DOIS ÚLTIMOS" : "CLASSIFICAÇÃO PARCIAL"}</p>
                            </div>
                            <div className="text-right text-xs text-white/60"><strong className="text-white">{standing.wins}V</strong><span className="mx-1 text-white/20">•</span>{standing.pointsFor} pts</div>
                          </li>
                        );
                      })}
                    </ol>
                  </section>
                )}

                {groupMatches.length > 0 && <section className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-semibold text-white">Fase de grupos</h2>
                      <p className="text-xs text-white/40">{groupMatches.filter((match) => match.scoreA != null && match.scoreB != null).length} de {groupMatches.length} partidas concluídas</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {canManage && <ShareConfrontationsArtButton eventId={id} eventDate={event.date} compact />}
                      {canManage && <ResetGroupStageButton eventId={id} action={resetGroupStage} isPreTournament={event.is_pre_torneio} />}
                    </div>
                  </div>
                  <div className="mt-3 grid gap-2 lg:grid-cols-2">
                    {groupMatches.map((match, index) => (
                      canManage ? (
                        <TournamentMatchScoreForm key={match.id} action={recordTournamentMatchScore} eventId={id} matchId={match.id} teamALabel={teamLabelById.get(match.teamAId) ?? "?"} teamBLabel={teamLabelById.get(match.teamBId) ?? "?"} teamAHint={teamHintById.get(match.teamAId)} teamBHint={teamHintById.get(match.teamBId)} scoreA={match.scoreA} scoreB={match.scoreB} />
                      ) : (
                        <article key={match.id} className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-white/35">Jogo {index + 1}</p>
                          <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center text-sm font-semibold text-white">
                            <span className="flex justify-center"><TeamBadge name={teamLabelById.get(match.teamAId) ?? "?"} size={30} stacked hint={teamHintById.get(match.teamAId)} /></span>
                            <span className="rounded-lg bg-white/5 px-2 py-1 text-base">{match.scoreA ?? "–"} × {match.scoreB ?? "–"}</span>
                            <span className="flex justify-center"><TeamBadge name={teamLabelById.get(match.teamBId) ?? "?"} size={30} stacked hint={teamHintById.get(match.teamBId)} /></span>
                          </div>
                        </article>
                      )
                    ))}
                  </div>
                </section>}

                {finalMatch && (
                  <section className="order-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="flex items-center gap-1.5 font-semibold text-white"><Trophy className="h-4 w-4 text-amber-400" /> Final</h2>
                      {canManage && <UndoFinalButton eventId={id} action={undoFinal} isPreTournament={event.is_pre_torneio} />}
                    </div>
                    {finalMatch.scoreA != null && finalMatch.scoreB != null && <p className="mt-2 text-sm font-medium text-amber-200">🏆 {finalMatch.scoreA > finalMatch.scoreB ? teamLabelById.get(finalMatch.teamAId) : teamLabelById.get(finalMatch.teamBId)} {event.is_pre_torneio ? "é campeão e garante vaga no Torneio VPA!" : "é campeão do mini torneio!"}</p>}
                    <div className="mt-3">
                      {canManage && (!event.is_mini_torneio || bottomMatchComplete) ? (
                        <TournamentMatchScoreForm action={recordTournamentMatchScore} eventId={id} matchId={finalMatch.id} teamALabel={teamLabelById.get(finalMatch.teamAId) ?? "?"} teamBLabel={teamLabelById.get(finalMatch.teamBId) ?? "?"} teamAHint={teamHintById.get(finalMatch.teamAId)} teamBHint={teamHintById.get(finalMatch.teamBId)} scoreA={finalMatch.scoreA} scoreB={finalMatch.scoreB} />
                      ) : canManage ? (
                        <p className="rounded-xl border border-amber-300/15 bg-black/10 px-3 py-3 text-center text-sm text-amber-100/70">
                          A final libera depois do placar do jogo dos dois últimos.
                        </p>
                      ) : (
                        <p className="rounded-xl border border-white/10 bg-black/10 px-3 py-3 text-center font-semibold text-white">{teamLabelById.get(finalMatch.teamAId) ?? "?"} <span className="mx-2 text-amber-200">{finalMatch.scoreA ?? "–"} × {finalMatch.scoreB ?? "–"}</span> {teamLabelById.get(finalMatch.teamBId) ?? "?"}</p>
                      )}
                    </div>
                  </section>
                )}

                {thirdPlaceMatch && (
                  <section className="order-1 rounded-xl border border-white/10 p-3.5 sm:p-4">
                    <h2 className="font-semibold text-white">{event.is_mini_torneio ? "Jogo dos dois últimos" : "Disputa de 3º lugar"}</h2>
                    <p className="text-xs text-white/40">{event.is_mini_torneio ? "3º colocado × 4º colocado" : "Partida opcional"}</p>
                    {thirdPlaceMatch.scoreA != null && thirdPlaceMatch.scoreB != null && (
                      <p className="mt-2 text-sm text-white/70">🥉 {thirdPlaceMatch.scoreA > thirdPlaceMatch.scoreB ? teamLabelById.get(thirdPlaceMatch.teamAId) : teamLabelById.get(thirdPlaceMatch.teamBId)} ficou em 3º lugar.</p>
                    )}
                    <div className="mt-3">
                      {canManage ? (
                        <TournamentMatchScoreForm action={recordTournamentMatchScore} eventId={id} matchId={thirdPlaceMatch.id} teamALabel={teamLabelById.get(thirdPlaceMatch.teamAId) ?? "?"} teamBLabel={teamLabelById.get(thirdPlaceMatch.teamBId) ?? "?"} teamAHint={teamHintById.get(thirdPlaceMatch.teamAId)} teamBHint={teamHintById.get(thirdPlaceMatch.teamBId)} scoreA={thirdPlaceMatch.scoreA} scoreB={thirdPlaceMatch.scoreB} />
                      ) : (
                        <p className="rounded-xl bg-white/[0.025] px-3 py-3 text-center font-semibold text-white">{teamLabelById.get(thirdPlaceMatch.teamAId) ?? "?"} <span className="mx-2 text-white/60">{thirdPlaceMatch.scoreA ?? "–"} × {thirdPlaceMatch.scoreB ?? "–"}</span> {teamLabelById.get(thirdPlaceMatch.teamBId) ?? "?"}</p>
                      )}
                    </div>
                  </section>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {canManage && normalConfrontations.length > 0 && (
                  <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5 sm:p-4">
                    <div>
                      <h2 className="font-semibold text-white">Arte dos confrontos</h2>
                      <p className="text-xs text-white/45">Envie os duelos já realizados para a galera.</p>
                    </div>
                    <ShareConfrontationsArtButton eventId={id} eventDate={event.date} />
                  </section>
                )}
                <NormalMatchRecorder eventId={id} teams={teams.map((team) => ({ id: team.id, teamNumber: team.teamNumber, name: team.name, hint: teamHintById.get(team.id) ?? null }))} confrontations={normalConfrontations} isOrganizer={canManage} recordAction={recordNormalMatch} undoAction={undoNormalMatch} />
              </div>
            )
          }
          standingsContent={
            isTournament ? (
              <section className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 sm:p-4">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-white">Classificação</h2>
                    <p className="text-xs text-white/40">{event.is_mini_torneio ? "Os dois primeiros vão para a final. Os dois últimos jogam entre si." : "Os dois primeiros avançam para a final."}</p>
                  </div>
                  <span className="text-xs text-white/35">{tournamentPlayedCount} jogos</span>
                </div>
                <ol className="mt-3 space-y-2">
                  {standings.map((standing, index) => (
                    <li key={standing.teamId} className={`grid grid-cols-[auto_minmax(0,1fr)_repeat(3,auto)] items-center gap-3 rounded-xl border px-3 py-3 ${index < 2 ? "border-amber-300/20 bg-amber-400/[0.06]" : "border-white/10 bg-white/[0.025]"}`}>
                      <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${index < 2 ? "bg-amber-400/15 text-amber-200" : "bg-white/5 text-white/45"}`}>{index + 1}</span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white"><TeamBadge name={standing.name} size={24} hint={teamHintById.get(standing.teamId)} /></p>
                        {index < 2 && <p className="text-[10px] font-bold text-amber-200/70">{event.is_mini_torneio ? "VAI PARA A FINAL" : "CLASSIFICADO"}</p>}
                        {event.is_mini_torneio && index >= standings.length - 2 && <p className="text-[10px] font-bold text-white/40">JOGO DOS DOIS ÚLTIMOS</p>}
                      </div>
                      <Stat label="V" value={standing.wins} />
                      <Stat label="Saldo" value={`${standing.balance > 0 ? "+" : ""}${standing.balance}`} />
                      <Stat label="Pontos" value={standing.pointsFor} />
                    </li>
                  ))}
                </ol>
                {groupMatches.length === 0 && (
                  <p className="mt-4 rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-white/45">
                    A classificação aparece depois que a tabela de jogos for gerada.
                  </p>
                )}
              </section>
            ) : undefined
          }
        />
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <span className="text-center">
      <span className="block text-[9px] font-bold uppercase tracking-wide text-white/30">{label}</span>
      <span className="block text-sm font-bold text-white/80">{value}</span>
    </span>
  );
}
