"use client";

import { Minus, Plus, Trophy } from "lucide-react";
import { teamColor } from "@/lib/teamColors";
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
    <section className="relative rounded-2xl border border-purple-300/30 bg-gradient-to-br from-[#51339a] via-[#2f205e] to-[#171136] p-3">
      {victory && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center" aria-hidden>
          <span className="animate-victory-badge flex items-center gap-2 rounded-full border border-amber-200/35 bg-[#241447]/95 px-4 py-2 font-bold text-amber-200 shadow-2xl">
            <Trophy className="h-5 w-5" strokeWidth={2.5} />
            Vitória: {victory}!
          </span>
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-white">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400" /> {label}
        </h2>
        {link && (
          <button type="button" onClick={onLink} className="min-h-9 text-xs font-bold text-purple-200 underline">
            {link}
          </button>
        )}
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2">
        {([["a", teamA], ["b", teamB]] as const).map(([side, team]) => (
          <div key={side} className="flex min-w-0 flex-col overflow-hidden rounded-xl bg-black/30">
            <div className="flex min-h-[4.25rem] flex-1 flex-col items-center justify-center px-1.5 py-1.5 text-center" style={{ background: teamColor(team.name, team.teamNumber) }}>
              <p className="break-words text-sm font-black uppercase leading-tight text-white">{team.name}</p>
              {team.hint && <p className="mt-0.5 break-words text-xs font-bold leading-tight text-white/90">com {team.hint}</p>}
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
              className="w-full !border-0 !bg-transparent py-1 text-center !text-6xl font-black tabular-nums text-white outline-none [appearance:textfield] placeholder:text-white/30 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <div className="grid grid-cols-2 gap-px bg-white/10">
              <button type="button" disabled={pending} onClick={() => onScore({ ...score, [side]: clamp(Number(score[side] || 0) - 1) })} aria-label={`Tirar um ponto de ${team.name}`} className="flex min-h-12 touch-manipulation items-center justify-center bg-[#1c1238] text-white/70 active:bg-white/20">
                <Minus className="h-5 w-5" strokeWidth={3} />
              </button>
              <button type="button" disabled={pending} onClick={() => onScore({ ...score, [side]: clamp(Number(score[side] || 0) + 1) })} aria-label={`Marcar um ponto para ${team.name}`} className="flex min-h-12 touch-manipulation items-center justify-center bg-[#1c1238] text-white active:bg-white/20">
                <Plus className="h-5 w-5" strokeWidth={3} />
              </button>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-center text-[11px] text-white/55">Toque no número para digitar o placar.</p>

      <button type="button" onClick={onSubmit} disabled={pending || !valid} className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-3 text-sm font-black text-[#4c1d95] disabled:bg-white/25 disabled:text-white/60">
        <Trophy className="h-4 w-4 shrink-0" />
        {pending ? "Salvando..." : winner ? `${verb}: ${winner.name} venceu` : score.a !== "" && score.a === score.b ? "Vôlei não empata" : "Preencha o placar"}
      </button>
    </section>
  );
}
