import Link from "@/components/AppLink";
import { ArrowLeft, Medal, RefreshCw, Trophy } from "lucide-react";
import { loadEventTeams } from "@/lib/eventTeams";
import { ActionForm } from "@/components/ActionForm";
import { ShareConfrontationsArtButton } from "@/components/ShareConfrontationsArtButton";
import { ResetGroupStageButton } from "@/components/ResetGroupStageButton";
import { UndoFinalButton } from "@/components/UndoFinalButton";
import { NormalMatchBoard } from "@/components/matches/NormalMatchBoard";
import { TournamentMatchBoard } from "@/components/matches/TournamentMatchBoard";
import {
  recordNormalMatch,
  undoNormalMatch,
  recordTournamentMatchScore,
  generateMiniTournamentSchedule,
  resetGroupStage,
  undoFinal,
} from "../times/actions";
import { MzHeader } from "@/components/MzHeader";
import { LigaBadge } from "@/components/LigaBadge";

export default async function ConfrontosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event, generation, isTournament, teams, confrontations, groupMatches, finalMatch, thirdPlaceMatch, standings, canManage, eventDateLabel } = await loadEventTeams(id);
  const boardTeams = teams.map(({ id: teamId, teamNumber, name, hint }) => ({ id: teamId, teamNumber, name, hint }));
  const finalDone = finalMatch?.scoreA != null && finalMatch.scoreB != null;

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <MzHeader title="Confrontos" tag={eventDateLabel}>
        <Link href={`/racha/${id}`} className="inline-flex items-center gap-1 text-xs font-bold text-white/70 hover:text-white"><ArrowLeft className="h-3.5 w-3.5" /> Racha</Link>
        <Link href={`/racha/${id}/times`} className="ml-2 text-xs font-bold text-white/70 hover:text-white">Times</Link>
        {event.is_pre_torneio && <span className="rounded-lg bg-[#ffd23f] px-2 py-0.5 text-[10px] font-black text-[#1b0b47]">PRÉ-TORNEIO</span>}
        {event.is_mini_torneio && <LigaBadge />}
      </MzHeader>

      {event.special_rank_bonus && (
        <p className="rounded-xl border border-fuchsia-300/30 bg-fuchsia-400/10 px-3 py-2 text-xs font-bold text-fuchsia-100">
          Racha especial: o 1º e o 2º do dia ganham +5% no ranking. Com final, vale campeão e vice; sem final, quem vencer mais (empate no saldo de pontos).
        </p>
      )}

      {finalDone && (
        <Link href={`/racha/${id}/resumo`} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 text-sm font-bold text-amber-100 hover:bg-amber-400/20">
          <Trophy className="h-4 w-4 text-amber-300" /> Ver como foi o racha
        </Link>
      )}

      {!generation ? (
        <p className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 text-center text-sm text-white/60">
          Os confrontos aparecem depois que os times forem gerados.
        </p>
      ) : !isTournament ? (
        <>
          <NormalMatchBoard
            eventId={id}
            teams={boardTeams}
            records={teams.map((team) => ({ teamId: team.id, wins: team.wins, losses: team.losses }))}
            confrontations={confrontations}
            canManage={canManage}
            finished={event.status === "finished"}
            recordAction={recordNormalMatch}
            undoAction={undoNormalMatch}
          />
          {canManage && confrontations.length > 0 && (
            <div className="flex justify-center"><ShareConfrontationsArtButton eventId={id} eventDate={event.date} /></div>
          )}
        </>
      ) : groupMatches.length === 0 ? (
        <section className={`rounded-2xl border border-cyan-300/20 bg-gradient-to-br from-cyan-400/10 to-purple-500/10 p-5 text-center sm:p-7 ${event.is_mini_torneio ? "liga-card" : ""}`}>
          <Medal className="mx-auto h-9 w-9 text-cyan-200" strokeWidth={1.8} />
          <h2 className="mt-3 text-lg font-bold text-white">Tabela de jogos</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-white/55">Cada time enfrenta todos os outros uma vez na fase inicial.</p>
          {canManage && event.is_mini_torneio ? (
            <ActionForm action={generateMiniTournamentSchedule} successMessage="Tabela de jogos gerada!" className="mt-4">
              <input type="hidden" name="eventId" value={id} />
              <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-bold text-[#09252b] transition hover:bg-cyan-300 active:scale-[0.98]">
                <RefreshCw className="h-4 w-4" strokeWidth={2.2} />
                Gerar tabela de jogos
              </button>
            </ActionForm>
          ) : canManage ? (
            <div className="mt-4 flex justify-center"><ResetGroupStageButton eventId={id} action={resetGroupStage} isPreTournament={event.is_pre_torneio} /></div>
          ) : (
            <p className="mt-4 text-sm text-white/45">Aguarde um administrador gerar a tabela.</p>
          )}
        </section>
      ) : (
        <TournamentMatchBoard
          eventId={id}
          teams={boardTeams}
          groupMatches={groupMatches}
          thirdPlaceMatch={thirdPlaceMatch}
          finalMatch={finalMatch}
          standings={standings}
          mini={Boolean(event.is_mini_torneio)}
          canManage={canManage}
          championText={event.is_pre_torneio ? "é campeão e garante vaga no Torneio VPA!" : "é campeão da Liga VPA!"}
          saveAction={recordTournamentMatchScore}
          shareButton={canManage ? <div className="flex justify-center"><ShareConfrontationsArtButton eventId={id} eventDate={event.date} /></div> : null}
          adjustments={canManage ? (
            <div className="flex flex-wrap justify-center gap-2 border-t border-white/10 pt-3">
              {finalMatch && <UndoFinalButton eventId={id} action={undoFinal} isPreTournament={event.is_pre_torneio} />}
              <ResetGroupStageButton eventId={id} action={resetGroupStage} isPreTournament={event.is_pre_torneio} />
            </div>
          ) : null}
        />
      )}
    </div>
  );
}
