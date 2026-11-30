"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, RotateCcw } from "lucide-react";
import { useToast } from "@/components/Toast";
import { actionErrorMessage } from "@/lib/userError";
import { suggestNextPairs } from "@/lib/nextMatches";
import { teamColor } from "@/lib/teamColors";
import type { Confrontation } from "@/lib/eventTeams";
import { MatchBlock, MatchLine, TeamTable, type BoardTeam } from "./MatchParts";
import { ScoreCard, scoreIsValid, type Score } from "./ScoreCard";

type MatchAction = (formData: FormData) => Promise<void> | void;
const EMPTY: Score = { a: "", b: "" };

/** Confrontos de um racha comum: jogo de agora, ordem sugerida, placar do dia e jogos encerrados. */
export function NormalMatchBoard({
  eventId,
  teams,
  records,
  confrontations,
  canManage,
  finished,
  recordAction,
  undoAction,
}: {
  eventId: string;
  teams: BoardTeam[];
  records: { teamId: string; wins: number; losses: number }[];
  /** Do mais recente para o mais antigo. */
  confrontations: Confrontation[];
  canManage: boolean;
  finished: boolean;
  recordAction: MatchAction;
  undoAction: MatchAction;
}) {
  const [picked, setPicked] = useState<[string, string] | null>(null);
  /** null = não está escolhendo times; lista = escolhendo. */
  const [choosing, setChoosing] = useState<string[] | null>(null);
  const [score, setScore] = useState<Score>(EMPTY);
  const [victory, setVictory] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { showToast, showError } = useToast();
  const router = useRouter();
  const top = useRef<HTMLDivElement>(null);

  const byId = new Map(teams.map((team) => [team.id, team]));
  const ids = teams.map((team) => team.id);
  const played = confrontations.map((match): [string, string] => [match.winnerTeamId, match.loserTeamId]);
  const suggested = suggestNextPairs(ids, played, 1)[0] ?? null;
  const current = picked && byId.has(picked[0]) && byId.has(picked[1]) ? picked : suggested;
  // Com só um par possível não há o que sugerir como "próximo".
  const pairCount = (teams.length * (teams.length - 1)) / 2;
  const upcoming = current && !finished
    ? suggestNextPairs(ids, canManage ? [...played, current] : played, Math.min(3, pairCount - (canManage ? 1 : 0)))
    : [];

  function choose(pair: [string, string]) {
    setPicked(pair);
    setChoosing(null);
    setScore(EMPTY);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function toggleTeam(id: string) {
    const next = choosing?.includes(id) ? choosing.filter((item) => item !== id) : [...(choosing ?? []), id];
    if (next.length === 2) choose([next[0], next[1]]);
    else setChoosing(next);
  }

  function record() {
    if (!current || !scoreIsValid(score)) return;
    const winner = byId.get(Number(score.a) > Number(score.b) ? current[0] : current[1])!;
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set("eventId", eventId);
        formData.set("teamAId", current[0]);
        formData.set("teamBId", current[1]);
        formData.set("scoreA", score.a);
        formData.set("scoreB", score.b);
        await recordAction(formData);
        showToast(`Vitória do ${winner.name} registrada!`);
        setVictory(winner.name);
        setTimeout(() => setVictory(null), 1_600);
        setPicked(null);
        setScore(EMPTY);
        router.refresh();
      } catch (error) {
        showError(actionErrorMessage(error, "Não foi possível registrar o confronto."));
      }
    });
  }

  function undo(match: Confrontation) {
    const winner = byId.get(match.winnerTeamId)?.name ?? "time anterior";
    const loser = byId.get(match.loserTeamId)?.name ?? "time anterior";
    if (!window.confirm(`Desfazer o jogo ${winner} × ${loser}?`)) return;
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set("eventId", eventId);
        formData.set("matchWinId", match.id);
        await undoAction(formData);
        showToast("Confronto desfeito.");
        router.refresh();
      } catch (error) {
        showError(actionErrorMessage(error, "Não foi possível desfazer o confronto."));
      }
    });
  }

  const standings = [...records].sort((a, b) => b.wins - a.wins || a.losses - b.losses);

  return (
    <div ref={top} className="scroll-mt-24 space-y-3">
      {canManage && choosing && (
        <section className="rounded-2xl border border-purple-300/30 bg-gradient-to-br from-[#51339a] via-[#2f205e] to-[#171136] p-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-white">Quem vai jogar? Toque em dois times.</h2>
            <button type="button" onClick={() => setChoosing(null)} className="min-h-9 text-xs font-bold text-purple-200 underline">Voltar</button>
          </div>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {teams.map((team) => {
              const on = choosing.includes(team.id);
              return (
                <button key={team.id} type="button" aria-pressed={on} onClick={() => toggleTeam(team.id)} className={`flex min-h-14 items-center justify-between gap-1 rounded-xl px-3 py-2 text-left ${on ? "ring-2 ring-white" : ""}`} style={{ background: teamColor(team.name, team.teamNumber) }}>
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-black uppercase leading-tight text-white">{team.name}</span>
                    {team.hint && <span className="block break-words text-[11px] leading-tight text-white/85">com {team.hint}</span>}
                  </span>
                  {on && <Check className="h-4 w-4 shrink-0 text-white" strokeWidth={3} />}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {canManage && !choosing && current && (
        <ScoreCard
          label={finished ? "Lançar jogo" : "Agora"}
          link={teams.length > 2 ? "Trocar times" : undefined}
          onLink={() => setChoosing([])}
          teamA={byId.get(current[0])!}
          teamB={byId.get(current[1])!}
          score={score}
          onScore={setScore}
          onSubmit={record}
          pending={pending}
          verb="Registrar"
          victory={victory}
        />
      )}

      {upcoming.length > 0 && (
        <MatchBlock title="Próximos confrontos" note={canManage ? "ordem sugerida · toque para jogar agora" : "ordem sugerida"}>
          {upcoming.map(([a, b], index) => {
            const content = (
              <>
                <span className="mb-1.5 block text-left text-[10px] font-black uppercase tracking-wider text-white/40">{index === 0 ? (canManage ? "Em seguida" : "Próximo") : "Depois"}</span>
                <MatchLine a={byId.get(a)} b={byId.get(b)} middle="×" />
              </>
            );
            return (
              <li key={`${a}-${b}-${index}`}>
                {canManage ? (
                  <button type="button" onClick={() => choose([a, b])} className="block w-full px-3 py-2.5 hover:bg-white/5">{content}</button>
                ) : (
                  <div className="px-3 py-2.5">{content}</div>
                )}
              </li>
            );
          })}
        </MatchBlock>
      )}

      <MatchBlock title="Placar do dia">
        <TeamTable rows={standings.map((row) => ({ key: row.teamId, team: byId.get(row.teamId), value: `${row.wins}V · ${row.losses}D` }))} />
      </MatchBlock>

      <MatchBlock title="Jogos encerrados" note={confrontations.length ? `${confrontations.length} ${confrontations.length === 1 ? "jogo" : "jogos"}` : undefined}>
        {confrontations.map((match) => (
          <li key={match.id} className="flex items-center gap-1 py-2.5 pl-3 pr-1.5">
            <span className="min-w-0 flex-1">
              <MatchLine
                a={byId.get(match.winnerTeamId)}
                b={byId.get(match.loserTeamId)}
                middle={match.winnerScore != null && match.loserScore != null ? `${match.winnerScore} × ${match.loserScore}` : "venceu"}
                loser="b"
              />
            </span>
            {canManage && (
              <button type="button" onClick={() => undo(match)} disabled={pending} aria-label="Desfazer confronto" title="Desfazer confronto" className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-white/45 hover:bg-white/10 hover:text-white disabled:opacity-50">
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
          </li>
        ))}
        {!confrontations.length && <li className="px-3 py-4 text-center text-sm text-white/50">Nenhum jogo registrado ainda.</li>}
      </MatchBlock>
    </div>
  );
}
