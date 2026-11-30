"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trophy } from "lucide-react";
import { useToast } from "@/components/Toast";
import { actionErrorMessage } from "@/lib/userError";
import type { EventMatch } from "@/lib/eventTeams";
import type { StandingRow } from "@/lib/torneioStandings";
import { MatchBlock, MatchLine, TeamTable, type BoardTeam } from "./MatchParts";
import { ScoreCard, scoreIsValid, type Score } from "./ScoreCard";

type Stage = "group" | "third_place" | "final";
type BoardMatch = EventMatch & { stage: Stage; title: string };

const played = (match: EventMatch) => match.scoreA != null && match.scoreB != null;
const storedScore = (match: BoardMatch): Score => ({ a: match.scoreA?.toString() ?? "", b: match.scoreB?.toString() ?? "" });

/** Confrontos de racha com torneio: tabela na ordem, jogo de agora, classificação, 3º lugar e final. */
export function TournamentMatchBoard({
  eventId,
  teams,
  groupMatches,
  thirdPlaceMatch,
  finalMatch,
  standings,
  mini,
  canManage,
  championText,
  saveAction,
  shareButton,
  adjustments,
}: {
  eventId: string;
  teams: BoardTeam[];
  groupMatches: EventMatch[];
  thirdPlaceMatch: EventMatch | null;
  finalMatch: EventMatch | null;
  standings: StandingRow[];
  mini: boolean;
  canManage: boolean;
  /** Frase depois de "<time> " quando a final tem resultado. */
  championText: string;
  saveAction: (formData: FormData) => Promise<void>;
  shareButton?: ReactNode;
  adjustments?: ReactNode;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ matchId: string; score: Score } | null>(null);
  const [victory, setVictory] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { showToast, showError } = useToast();
  const router = useRouter();
  const top = useRef<HTMLDivElement>(null);

  const byId = new Map(teams.map((team) => [team.id, team]));
  const thirdTitle = mini ? "Jogo dos dois últimos" : "3º lugar";
  const matches: BoardMatch[] = [
    ...groupMatches.map((match, index): BoardMatch => ({ ...match, stage: "group", title: `Jogo ${index + 1}` })),
    ...(thirdPlaceMatch ? [{ ...thirdPlaceMatch, stage: "third_place" as const, title: thirdTitle }] : []),
    ...(finalMatch ? [{ ...finalMatch, stage: "final" as const, title: "Final" }] : []),
  ];
  // Na Liga VPA a final só libera depois do jogo dos dois últimos.
  const locked = (match: BoardMatch) => mini && match.stage === "final" && !(thirdPlaceMatch && played(thirdPlaceMatch));
  const pendingMatches = matches.filter((match) => !played(match));
  const selected = matches.find((match) => match.id === selectedId && !locked(match)) ?? null;
  const current = canManage ? selected ?? pendingMatches.find((match) => !locked(match)) ?? null : null;
  const upcoming = pendingMatches.filter((match) => match.id !== current?.id);
  const done = matches.filter(played);
  const score = current ? (draft?.matchId === current.id ? draft.score : storedScore(current)) : null;

  function choose(matchId: string | null) {
    setSelectedId(matchId);
    setDraft(null);
    if (matchId) top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function save() {
    if (!current || !score || !scoreIsValid(score)) return;
    const winner = byId.get(Number(score.a) > Number(score.b) ? current.teamAId : current.teamBId);
    const correcting = played(current);
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set("eventId", eventId);
        formData.set("matchId", current.id);
        formData.set("scoreA", score.a);
        formData.set("scoreB", score.b);
        await saveAction(formData);
        showToast(correcting ? "Placar atualizado!" : "Placar salvo!");
        if (winner && !correcting) {
          setVictory(winner.name);
          setTimeout(() => setVictory(null), 1_600);
        }
        choose(null);
        router.refresh();
      } catch (error) {
        showError(actionErrorMessage(error, "Não foi possível salvar o placar."));
      }
    });
  }

  const champion = finalMatch && played(finalMatch) ? byId.get(finalMatch.scoreA! > finalMatch.scoreB! ? finalMatch.teamAId : finalMatch.teamBId) : null;
  const third = !mini && thirdPlaceMatch && played(thirdPlaceMatch) ? byId.get(thirdPlaceMatch.scoreA! > thirdPlaceMatch.scoreB! ? thirdPlaceMatch.teamAId : thirdPlaceMatch.teamBId) : null;
  const groupDone = groupMatches.length > 0 && groupMatches.every(played);
  const groupIndex = current?.stage === "group" ? groupMatches.findIndex((match) => match.id === current.id) : -1;

  return (
    <div ref={top} className={`scroll-mt-24 space-y-3 ${mini ? "liga-board" : ""}`}>
      {champion && (
        <div className="rounded-2xl border border-amber-300/40 bg-amber-400/10 px-3.5 py-3">
          <p className="flex items-start gap-2 text-sm font-black text-amber-100">
            <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <span>{champion.name}{champion.hint ? ` (com ${champion.hint})` : ""} {championText}</span>
          </p>
          {third && <p className="mt-1 pl-6 text-xs text-white/70">🥉 {third.name} ficou em 3º lugar.</p>}
        </div>
      )}

      {current && score && (
        <ScoreCard
          label={played(current) ? `Corrigir · ${current.title}` : groupIndex >= 0 ? `Agora · jogo ${groupIndex + 1} de ${groupMatches.length}` : `Agora · ${current.title}`}
          link={selected ? "Cancelar" : undefined}
          onLink={() => choose(null)}
          teamA={byId.get(current.teamAId)!}
          teamB={byId.get(current.teamBId)!}
          score={score}
          onScore={(next) => setDraft({ matchId: current.id, score: next })}
          onSubmit={save}
          pending={pending}
          verb={played(current) ? "Atualizar" : "Salvar"}
          victory={victory}
        />
      )}

      {(upcoming.length > 0 || !finalMatch) && groupMatches.length > 0 && (
        <MatchBlock title="Próximos confrontos" note={canManage && upcoming.length ? "toque para jogar agora" : undefined}>
          {upcoming.map((match, index) => {
            const blocked = locked(match);
            const content = (
              <>
                <span className={`mb-1.5 block text-left text-[10px] font-black uppercase tracking-wider ${match.stage === "final" ? "text-amber-200" : "text-white/40"}`}>
                  {match.title}{index === 0 && !blocked ? " · em seguida" : ""}{blocked ? ` · libera depois do ${thirdTitle.toLowerCase()}` : ""}
                </span>
                <MatchLine a={byId.get(match.teamAId)} b={byId.get(match.teamBId)} middle="×" />
              </>
            );
            return (
              <li key={match.id}>
                {canManage && !blocked ? (
                  <button type="button" onClick={() => choose(match.id)} className="block w-full px-3 py-2.5 hover:bg-white/5">{content}</button>
                ) : (
                  <div className={`px-3 py-2.5 ${blocked ? "opacity-60" : ""}`}>{content}</div>
                )}
              </li>
            );
          })}
          {!finalMatch && (
            <li className="px-3 py-2.5 text-xs leading-snug text-white/55">
              <strong className="text-white/80">{groupDone ? "Fase inicial encerrada:" : "Depois dos grupos:"}</strong>{" "}
              {mini ? "jogo dos dois últimos (3º × 4º)" : "disputa de 3º lugar (3º × 4º)"} e a <strong className="text-amber-200">final</strong> (1º × 2º). {groupDone ? "Salve de novo um placar de grupo para gerar os jogos." : "Os times entram sozinhos aqui."}
            </li>
          )}
        </MatchBlock>
      )}

      {standings.length > 0 && (
        <MatchBlock title={groupDone ? "Classificação" : "Classificação ao vivo"} note="os 2 primeiros vão à final">
          <TeamTable
            highlight={2}
            rows={standings.map((row) => ({
              key: row.teamId,
              team: byId.get(row.teamId),
              value: `${row.wins}V · ${row.balance > 0 ? "+" : ""}${row.balance}`,
              note: `${row.pointsFor} pts`,
            }))}
          />
        </MatchBlock>
      )}

      {done.length > 0 && (
        <MatchBlock title="Jogos encerrados" note={canManage ? "corrigir: toque no jogo" : undefined}>
          {done.map((match) => {
            const content = (
              <>
                <span className="mb-1.5 flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-white/40">
                  {match.title}
                  {canManage && <Pencil className="h-3 w-3" />}
                </span>
                <MatchLine a={byId.get(match.teamAId)} b={byId.get(match.teamBId)} middle={`${match.scoreA} × ${match.scoreB}`} loser={match.scoreA! > match.scoreB! ? "b" : "a"} />
              </>
            );
            return (
              <li key={match.id}>
                {canManage ? (
                  <button type="button" onClick={() => choose(match.id)} className="block w-full px-3 py-2.5 hover:bg-white/5">{content}</button>
                ) : (
                  <div className="px-3 py-2.5">{content}</div>
                )}
              </li>
            );
          })}
        </MatchBlock>
      )}

      {shareButton}
      {adjustments}
    </div>
  );
}
