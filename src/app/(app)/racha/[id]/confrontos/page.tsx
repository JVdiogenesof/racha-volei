import Link from "next/link";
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

export default async function ConfrontosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event, generation, isTournament, teams, confrontations, groupMatches, finalMatch, thirdPlaceMatch, standings, canManage, eventDateLabel } = await loadEventTeams(id);
  const boardTeams = teams.map(({ id: teamId, teamNumber, name, hint }) => ({ id: teamId, teamNumber, name, hint }));
  const finalDone = finalMatch?.scoreA != null && finalMatch.scoreB != null;

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/racha/${id}`} className="text-[10px] font-bold uppercase tracking-[0.14em] text-purple-300 hover:text-purple-200">← Racha · {eventDateLabel}</Link>
          <h1 className="mt-0.5 flex flex-wrap items-center gap-2 text-2xl font-black text-white">
            Confrontos
            {event.is_pre_torneio && <span className="rounded-full border border-amber-300/20 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">PRÉ-TORNEIO</span>}
            {event.is_mini_torneio && <span className="inline-flex items-center gap-1 rounded-full border border-cyan-300/20 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-bold text-cyan-100"><Medal className="h-3 w-3" /> MINI TORNEIO</span>}
          </h1>
        </div>
        <Link href={`/racha/${id}/times`} className="mb-1 inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-sm font-bold text-white hover:bg-white/10">
          <ArrowLeft className="h-4 w-4" /> Times
        </Link>
      </header>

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
        <section className="rounded-2xl border border-cyan-300/20 bg-gradient-to-br from-cyan-400/10 to-purple-500/10 p-5 text-center sm:p-7">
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
          championText={event.is_pre_torneio ? "é campeão e garante vaga no Torneio VPA!" : "é campeão do mini torneio!"}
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
