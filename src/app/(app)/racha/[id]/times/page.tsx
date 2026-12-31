import Link from "@/components/AppLink";
import { ArrowRight, Trophy } from "lucide-react";
import { loadEventTeams } from "@/lib/eventTeams";
import { canSeePlayerNotes } from "@/lib/noteVisibility";
import { teamFormatLabel } from "@/lib/rachaFormat";
import { teamColor } from "@/lib/teamColors";
import { PlayerActionSelect } from "@/components/PlayerActionSelect";
import { SwapPlayerRow, TeamSwapBoard } from "@/components/TeamSwapBoard";
import { AddToTeamSelect } from "@/components/AddToTeamSelect";
import { Avatar } from "@/components/Avatar";
import { TeamsToolbar } from "@/components/TeamsToolbar";
import { ShareTeamArtButton } from "@/components/ShareTeamArtButton";
import { generateTeams, cancelTeams, addToTeam, moveMember, swapMembers, replaceMember, removeFromTeam, simulateTeams, applySimulatedTeams } from "./actions";
import { LigaBadge } from "@/components/LigaBadge";
import { ChampionGuessCard } from "@/components/ChampionGuessCard";
import { createClient } from "@/lib/supabase/server";
import { getGuessState, hourLabel } from "@/lib/rachaPlay";
import { saveChampionGuess } from "../jogo-actions";

export default async function TimesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile, event, generation, isTournament, teams, attendance, finalMatch, canManage, eventDateLabel } = await loadEventTeams(id);
  const guess = generation && event.status !== "cancelled" ? await getGuessState(await createClient(), id) : null;
  const showGuess = guess && (guess.can_guess || (!guess.open && Object.keys(guess.counts ?? {}).length > 0));
  const canRegenerate = canManage && event.status !== "finished";
  const showNotes = canSeePlayerNotes(profile);
  const finalDone = finalMatch?.scoreA != null && finalMatch.scoreB != null;

  const nameOf = (row: (typeof attendance)[number]) => (row.profiles as unknown as { full_name: string } | null)?.full_name ?? "?";
  const allMembersFlat = teams.flatMap((t) =>
    t.members.map((m) => ({ teamMemberId: m.teamMemberId, fullName: m.fullName, teamNumber: t.teamNumber, teamName: t.name })),
  );

  // Gente confirmada que entrou depois da geração dos times (ex: substituiu
  // alguém que saiu) e por isso ainda não tem uma linha em team_members.
  const assignedProfileIds = new Set(teams.flatMap((t) => t.members.map((m) => m.profileId)));
  const unassigned = (status: "confirmed" | "interested") =>
    attendance
      .filter((a) => a.status === status && !assignedProfileIds.has(a.profile_id))
      .map((a) => ({ profileId: a.profile_id as string, fullName: nameOf(a), status }));
  const unassignedConfirmed = unassigned("confirmed");
  const addablePlayers = [...unassignedConfirmed, ...unassigned("interested")].sort((a, b) => a.fullName.localeCompare(b.fullName, "pt-BR"));

  // O caminho inverso: gente que já saiu da lista de confirmados mas ainda
  // está presa num time (a geração de times não se atualiza sozinha quando
  // alguém sai depois de gerada).
  const confirmedProfileIds = new Set(attendance.filter((a) => a.status === "confirmed").map((a) => a.profile_id));
  const orphanedMembers = teams.flatMap((t) =>
    t.members.filter((m) => !confirmedProfileIds.has(m.profileId)).map((m) => ({ teamMemberId: m.teamMemberId, fullName: m.fullName, teamName: t.name })),
  );
  const orphanedTeamMemberIds = new Set(orphanedMembers.map((member) => member.teamMemberId));

  const fixedTeamPlayerPool = attendance
    .filter((a) => a.status === "confirmed")
    .map((a) => {
      const p = a.profiles as unknown as { full_name: string; avatar_url: string | null } | null;
      return { profileId: a.profile_id as string, fullName: p?.full_name ?? "?", avatarUrl: p?.avatar_url ?? null };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "pt-BR"));

  return (
    <div className="space-y-3">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/racha/${id}`} className="text-[10px] font-bold uppercase tracking-[0.14em] text-purple-300 hover:text-purple-200">← Racha · {eventDateLabel}</Link>
          <h1 className="mt-0.5 flex flex-wrap items-center gap-2 text-2xl font-black text-white">
            Times
            {event.is_pre_torneio && <span className="rounded-full border border-amber-300/20 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">PRÉ-TORNEIO</span>}
            {event.is_mini_torneio && <LigaBadge />}
          </h1>
          <p className="mt-0.5 text-xs text-white/50">{event.num_teams} times · {teamFormatLabel(event.team_size)}</p>
        </div>
        <Link href={`/racha/${id}/confrontos`} className="mb-1 inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-sm font-bold text-white hover:bg-white/10">
          Confrontos <ArrowRight className="h-4 w-4" />
        </Link>
      </header>

      <TeamsToolbar
        eventId={id}
        eventDate={event.date}
        eventDateLabel={eventDateLabel}
        confirmedPlayers={canRegenerate ? fixedTeamPlayerPool : []}
        teamSize={event.team_size}
        teams={generation ? teams.map((team) => ({ teamNumber: team.teamNumber, name: team.name, members: team.members.map((m) => ({ fullName: m.fullName, isSetter: m.isSetter })) })) : []}
        generateAction={generateTeams}
        simulateAction={simulateTeams}
        applySimulationAction={applySimulatedTeams}
        cancelAction={cancelTeams}
        canRegenerate={canRegenerate}
        canGenerate={Boolean(event.official_list_open || generation)}
        showNotes={showNotes}
      />

      {finalDone && (
        <Link href={`/racha/${id}/resumo`} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 text-sm font-bold text-amber-100 hover:bg-amber-400/20">
          <Trophy className="h-4 w-4 text-amber-300" /> Ver como foi o racha
        </Link>
      )}

      {showGuess && (
        <ChampionGuessCard
          eventId={id}
          teams={teams.map((team) => ({ id: team.id, name: team.name, color: teamColor(team.name, team.teamNumber) }))}
          canGuess={guess.can_guess}
          closesLabel={guess.closes_at ? hourLabel(guess.closes_at) : null}
          myTeamId={guess.my_team_id}
          reward={guess.reward}
          counts={guess.counts}
          action={saveChampionGuess}
        />
      )}

      {generation && canManage && orphanedMembers.length > 0 && (
        <p className="rounded-xl border border-red-500/30 bg-red-500/15 px-4 py-3 text-sm text-red-300">
          {orphanedMembers.map((p) => `${p.fullName} (${p.teamName})`).join(", ")}{" "}
          {orphanedMembers.length === 1 ? "não está mais confirmado(a)" : "não estão mais confirmados(as)"} mas ainda{" "}
          {orphanedMembers.length === 1 ? "está" : "estão"} no time. Toque no nome e use &ldquo;Mais opções&rdquo; para substituir (se já tiver alguém pra entrar no lugar) ou remover.
        </p>
      )}

      {generation && canManage && unassignedConfirmed.length > 0 && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/15 px-4 py-3 text-sm text-amber-300">
          {unassignedConfirmed.map((p) => p.fullName).join(", ")}{" "}
          {unassignedConfirmed.length === 1 ? "está confirmado(a)" : "estão confirmados(as)"} mas ainda{" "}
          {unassignedConfirmed.length === 1 ? "não foi colocado(a)" : "não foram colocados(as)"} em nenhum time. Use &ldquo;Completar time&rdquo; no card que ainda tem vaga.
        </p>
      )}

      {!generation && (
        <p className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 text-center text-sm text-white/60">
          {!event.official_list_open
            ? `Os times oficiais só podem ser gerados depois que a lista oficial do racha abrir${canRegenerate ? ". Mas já dá para simular." : "."}`
            : canRegenerate
              ? "Os times ainda não foram gerados. Toque em “Gerar times”."
              : "Os times ainda não foram gerados. Aguarde o organizador gerar."}
        </p>
      )}

      {generation && (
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
          {canManage && <p className="mb-2 text-xs text-white/45">Para trocar, toque em um jogador e depois em quem vai para o lugar dele.</p>}
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {teams.map((team) => {
              const color = teamColor(team.name, team.teamNumber);
              const sum = team.members.reduce((total, member) => total + member.overall, 0);
              const info = [!isTournament && team.wins + team.losses > 0 ? `${team.wins}V · ${team.losses}D` : null, showNotes ? `soma ${sum.toFixed(1)}` : null].filter(Boolean).join(" · ");
              return (
                <section key={team.id} className="min-w-0 self-start overflow-hidden rounded-2xl border bg-white/[0.025]" style={{ borderColor: `${color}80` }}>
                  <header className="flex items-center gap-1 py-1 pl-2.5 pr-1" style={{ background: color }}>
                    <span className="min-w-0 flex-1 py-1">
                      <h2 className="break-words text-sm font-black uppercase leading-tight tracking-wide text-white">{team.name}</h2>
                      {info && <p className="text-[10px] font-bold leading-tight text-white/85">{info}</p>}
                    </span>
                    {(event.status === "finished" || team.wins + team.losses > 0 || finalMatch?.scoreA != null) && (
                      <ShareTeamArtButton eventId={id} teamId={team.id} teamName={team.name} mode="resultado" iconOnly />
                    )}
                    <ShareTeamArtButton eventId={id} teamId={team.id} teamName={team.name} mode="escalacao" iconOnly />
                  </header>

                  <ul className="divide-y divide-white/8 px-2">
                    {team.members.map((member) => (
                      <li key={member.teamMemberId} className="py-0.5">
                        <SwapPlayerRow teamMemberId={member.teamMemberId} teamId={team.id} fullName={member.fullName}>
                          <span className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 py-1">
                            <Avatar src={member.avatarUrl} name={member.fullName} size="sm" />
                            <span className="min-w-0 flex-1">
                              <span className="block break-words text-[13px] font-semibold leading-tight text-white">{member.fullName}</span>
                              {showNotes && <span className="block text-[10px] leading-tight text-white/40">{member.overall.toFixed(1)}</span>}
                            </span>
                            {orphanedTeamMemberIds.has(member.teamMemberId) && <span title="Não está mais confirmado(a)" className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-400" />}
                            {member.isSetter && (
                              <span title="Levantador(a)" aria-label="Levantador(a)" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black text-white ring-1 ring-white/40" style={{ background: color }}>L</span>
                            )}
                          </span>
                        </SwapPlayerRow>
                      </li>
                    ))}
                  </ul>

                  {canManage && team.members.length < event.team_size && (
                    <div className="border-t border-white/8 p-2">
                      <AddToTeamSelect action={addToTeam} eventId={id} teamId={team.id} players={addablePlayers} compact />
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </TeamSwapBoard>
      )}
    </div>
  );
}
