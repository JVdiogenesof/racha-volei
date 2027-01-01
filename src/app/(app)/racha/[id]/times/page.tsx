import Link from "@/components/AppLink";
import { ArrowRight, Trophy } from "lucide-react";
import { loadEventTeams } from "@/lib/eventTeams";
import { canSeePlayerNotes } from "@/lib/noteVisibility";
import { teamFormatLabel } from "@/lib/rachaFormat";
import { teamColor } from "@/lib/teamColors";
import { teamBrandFor } from "@/lib/teamLogos";
import { MzHeader } from "@/components/MzHeader";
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
      <MzHeader title="Times" tag={`${event.num_teams} times · ${teamFormatLabel(event.team_size)}`}>
        <Link href={`/racha/${id}`} className="text-xs font-bold text-white/70 hover:text-white">Racha · {eventDateLabel}</Link>
        {event.is_pre_torneio && <span className="rounded-lg bg-[#ffd23f] px-2 py-0.5 text-[10px] font-black text-[#1b0b47]">PRÉ-TORNEIO</span>}
        {event.is_mini_torneio && <LigaBadge />}
      </MzHeader>

      <Link href={`/racha/${id}/confrontos`} className="mz-bloco mz-amarelo flex min-h-13 items-center justify-center gap-2 text-sm font-black">
        Ver confrontos <ArrowRight className="h-4 w-4" />
      </Link>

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
              const logo = teamBrandFor(team.name)?.logoWeb ?? null;
              const sum = team.members.reduce((total, member) => total + member.overall, 0);
              const info = [!isTournament && team.wins + team.losses > 0 ? `${team.wins}V · ${team.losses}D` : null, showNotes ? `soma ${sum.toFixed(1)}` : null].filter(Boolean).join(" · ");
              return (
                <section key={team.id} className="mz-bloco min-w-0 self-start text-white" style={{ background: color, color: "#fff" }}>
                  <header className="px-2 pt-3 text-center">
                    {logo ? (
                      <h2>
                        {/* eslint-disable-next-line @next/next/no-img-element -- logo local já no tamanho certo */}
                        <img src={logo} alt={team.name} width={640} height={516} className="mx-auto w-full max-w-44 drop-shadow-lg" />
                      </h2>
                    ) : (
                      <h2 className="mz-titulo break-words text-[1.6rem]">{team.name}</h2>
                    )}
                    {info && <p className="text-[11px] font-bold leading-tight text-white/85">{info}</p>}
                    <div className="mt-1 flex justify-center gap-1">
                      {(event.status === "finished" || team.wins + team.losses > 0 || finalMatch?.scoreA != null) && (
                        <ShareTeamArtButton eventId={id} teamId={team.id} teamName={team.name} mode="resultado" iconOnly />
                      )}
                      <ShareTeamArtButton eventId={id} teamId={team.id} teamName={team.name} mode="escalacao" iconOnly />
                    </div>
                  </header>

                  <ul className="grid grid-cols-3 gap-x-1 gap-y-2 px-1.5 pb-3 pt-2 lg:grid-cols-3">
                    {team.members.map((member) => (
                      <li key={member.teamMemberId} className="min-w-0">
                        <SwapPlayerRow teamMemberId={member.teamMemberId} teamId={team.id} fullName={member.fullName}>
                          <span className="flex w-full min-w-0 flex-col items-center gap-0.5 text-center">
                            <span className="relative">
                              <span className="block rounded-full border-2 border-white">
                                <Avatar src={member.avatarUrl} name={member.fullName} size="sm" />
                              </span>
                              {member.isSetter && <span title="Levantador(a)" aria-label="Levantador(a)" className="absolute -right-1.5 -top-1.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-white text-[10px] font-black text-[#1b0b47]">L</span>}
                              {orphanedTeamMemberIds.has(member.teamMemberId) && <span title="Não está mais confirmado(a)" className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-red-500" />}
                            </span>
                            <span className="line-clamp-2 w-full break-words text-[11px] font-extrabold leading-tight">{member.fullName.split(" ")[0]}</span>
                            {showNotes && <span className="text-[10px] leading-none text-white/75">{member.overall.toFixed(1)}</span>}
                          </span>
                        </SwapPlayerRow>
                      </li>
                    ))}
                  </ul>

                  {canManage && team.members.length < event.team_size && (
                    <div className="border-t border-white/25 bg-[#1b0b47]/35 p-2">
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
