"use client";

import { Minus, Plus, Trophy } from "lucide-react";
import { teamColor } from "@/lib/teamColors";
import { teamBrandFor } from "@/lib/teamLogos";
import type { BoardTeam } from "./MatchParts";

export type Score = { a: string; b: string };

export function scoreIsValid(score: Score) {
  return score.a !== "" && score.b !== "" && Number(score.a) !== Number(score.b);
}

const clamp = (value: number) => String(Math.min(99, Math.max(0, value)));

/** Placar grande do jogo em andamento: − / + ou toque no número para digitar. */
export function ScoreCard({
  label,
  link,
  onLink,
  teamA,
  teamB,
  score,
  onScore,
  onSubmit,
  pending,
  verb,
  victory,
}: {
  label: string;
  link?: string;
  onLink?: () => void;
  teamA: BoardTeam;
  teamB: BoardTeam;
  score: Score;
  onScore: (score: Score) => void;
  onSubmit: () => void;
  pending: boolean;
  verb: "Registrar" | "Salvar" | "Atualizar";
  /** Nome do time que acabou de vencer, para a comemoração rápida. */
  victory?: string | null;
}) {
  const valid = scoreIsValid(score);
  const winner = valid ? (Number(score.a) > Number(score.b) ? teamA : teamB) : null;

  return (
    <section className="relative">
      {victory && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center" aria-hidden>
          <span className="animate-victory-badge flex items-center gap-2 rounded-full border border-amber-200/35 bg-[#241447]/95 px-4 py-2 font-bold text-amber-200 shadow-2xl">
            <Trophy className="h-5 w-5" strokeWidth={2.5} />
            Vitória: {victory}!
          </span>
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 rounded-xl bg-[#c6f432] px-3 py-1.5 text-xs font-black uppercase tracking-wide text-[#1b0b47]">{label}</h2>
        {link && (
          <button type="button" onClick={onLink} className="min-h-9 text-xs font-bold text-white underline">
            {link}
          </button>
        )}
      </div>

      <div className="mt-2 grid grid-cols-2 overflow-hidden rounded-3xl">
        {([["a", teamA], ["b", teamB]] as const).map(([side, team]) => (
          <div key={side} className="flex min-w-0 flex-col items-center px-2 pb-2 pt-3 text-center text-white" style={{ background: teamColor(team.name, team.teamNumber) }}>
            {teamBrandFor(team.name) && (
              // eslint-disable-next-line @next/next/no-img-element -- logo local já no tamanho certo
              <img src={teamBrandFor(team.name)!.logoWeb} alt="" width={640} height={516} className="w-full max-w-36 drop-shadow-lg" />
            )}
            <div className="flex min-h-6 flex-1 flex-col items-center justify-center">
              <p className={teamBrandFor(team.name) ? "sr-only" : "mz-titulo break-words text-2xl"}>{team.name}</p>
              {team.hint && <p className="break-words text-xs font-bold leading-tight text-white/90">com {team.hint}</p>}
            </div>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={99}
              value={score[side]}
              placeholder="0"
              disabled={pending}
              aria-label={`Placar de ${team.name}`}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => onScore({ ...score, [side]: event.target.value === "" ? "" : clamp(Math.trunc(Number(event.target.value))) })}
              className="mz-titulo w-full !border-0 !bg-transparent py-1 text-center !text-8xl tabular-nums text-white outline-none [appearance:textfield] placeholder:text-white/40 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <div className="grid w-full grid-cols-2 gap-1.5">
              <button type="button" disabled={pending} onClick={() => onScore({ ...score, [side]: clamp(Number(score[side] || 0) - 1) })} aria-label={`Tirar um ponto de ${team.name}`} className="flex min-h-12 touch-manipulation items-center justify-center rounded-2xl bg-white/20 active:bg-white/40">
                <Minus className="h-5 w-5" strokeWidth={3} />
              </button>
              <button type="button" disabled={pending} onClick={() => onScore({ ...score, [side]: clamp(Number(score[side] || 0) + 1) })} aria-label={`Marcar um ponto para ${team.name}`} className="flex min-h-12 touch-manipulation items-center justify-center rounded-2xl bg-[#c6f432] text-[#1b0b47] active:brightness-90">
                <Plus className="h-5 w-5" strokeWidth={3} />
              </button>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-center text-[11px] text-white/60">Toque no número para digitar o placar.</p>

      <button type="button" onClick={onSubmit} disabled={pending || !valid} className="mt-2 flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[#c6f432] px-3 text-sm font-black text-[#1b0b47] disabled:bg-white/20 disabled:text-white/60">
        <Trophy className="h-4 w-4 shrink-0" />
        {pending ? "Salvando..." : winner ? `${verb}: ${winner.name} venceu` : score.a !== "" && score.a === score.b ? "Vôlei não empata" : "Preencha o placar"}
      </button>
    </section>
  );
}
