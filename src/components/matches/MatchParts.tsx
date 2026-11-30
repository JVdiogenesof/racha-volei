import type { ReactNode } from "react";
import { teamColor } from "@/lib/teamColors";

export type BoardTeam = { id: string; teamNumber: number; name: string; hint: string | null };

/** Nome do time com a cor e, embaixo, o jogador de referência. */
export function MatchTeam({ team, end = false, dim = false }: { team: BoardTeam | undefined; end?: boolean; dim?: boolean }) {
  if (!team) return <span className="text-[13px] text-white/50">Time anterior</span>;
  return (
    <span className={`flex min-w-0 items-stretch gap-2 text-left ${end ? "flex-row-reverse !text-right" : ""}`}>
      <span className="w-1.5 shrink-0 rounded-full" style={{ background: teamColor(team.name, team.teamNumber) }} />
      <span className="min-w-0">
        <span className={`block break-words text-[13px] font-black leading-tight ${dim ? "text-white/60" : "text-white"}`}>{team.name}</span>
        {team.hint && <span className="mt-0.5 block break-words text-[11px] leading-tight text-white/55">com {team.hint}</span>}
      </span>
    </span>
  );
}

/** Linha de um confronto: time, placar (ou ×), time. */
export function MatchLine({ a, b, middle, loser }: { a: BoardTeam | undefined; b: BoardTeam | undefined; middle: string; loser?: "a" | "b" }) {
  return (
    <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
      <MatchTeam team={a} dim={loser === "a"} />
      <span className="rounded-lg bg-white/10 px-2 py-1 text-sm font-black tabular-nums text-white">{middle}</span>
      <MatchTeam team={b} end dim={loser === "b"} />
    </span>
  );
}

export function MatchBlock({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h2 className="text-sm font-black text-white">{title}</h2>
        {note && <span className="text-[11px] text-white/45">{note}</span>}
      </div>
      <ol className="mt-1.5 divide-y divide-white/8 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]">{children}</ol>
    </section>
  );
}

/** Placar do dia / classificação. */
export function TeamTable({ rows, highlight = 0 }: { rows: { team: BoardTeam | undefined; key: string; value: string; note?: string }[]; highlight?: number }) {
  return rows.map((row, index) => (
    <li key={row.key} className={`flex items-center gap-2.5 px-3 py-2 ${index < highlight ? "bg-amber-400/[0.07]" : ""}`}>
      <span className={`w-4 shrink-0 text-center text-xs font-black ${index < highlight ? "text-amber-200" : "text-white/40"}`}>{index + 1}</span>
      <span className="min-w-0 flex-1"><MatchTeam team={row.team} /></span>
      <span className="shrink-0 text-right">
        <span className="block text-sm font-black tabular-nums text-white">{row.value}</span>
        {row.note && <span className="block text-[11px] tabular-nums text-white/45">{row.note}</span>}
      </span>
    </li>
  ));
}
