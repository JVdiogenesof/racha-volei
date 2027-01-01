import type { ReactNode } from "react";
import { teamColor } from "@/lib/teamColors";
import { teamIconWebFor } from "@/lib/teamLogos";

export type BoardTeam = { id: string; teamNumber: number; name: string; hint: string | null };

/** Nome do time com a cor e, embaixo, o jogador de referência. */
export function MatchTeam({ team, end = false, dim = false, stack = false }: { team: BoardTeam | undefined; end?: boolean; dim?: boolean; stack?: boolean }) {
  if (!team) return <span className="text-[13px] opacity-60">Time anterior</span>;
  return (
    <span className={`flex min-w-0 gap-1.5 ${stack ? "flex-col items-center text-center" : `items-stretch text-left ${end ? "flex-row-reverse !text-right" : ""}`}`}>
      {teamIconWebFor(team.name) ? (
        // eslint-disable-next-line @next/next/no-img-element -- escudo local já no tamanho certo
        <img src={teamIconWebFor(team.name)!} alt="" width={220} height={110} className="h-6 w-auto shrink-0 self-center object-contain" />
      ) : (
        <span className="w-1.5 shrink-0 rounded-full" style={{ background: teamColor(team.name, team.teamNumber) }} />
      )}
      <span className="min-w-0">
        <span className={`block break-words text-[13px] font-black leading-tight ${dim ? "opacity-60" : ""}`}>{team.name}</span>
        {team.hint && <span className="mt-0.5 block break-words text-[11px] leading-tight opacity-70">com {team.hint}</span>}
      </span>
    </span>
  );
}

/** Linha de um confronto: time, placar (ou ×), time. */
export function MatchLine({ a, b, middle, loser }: { a: BoardTeam | undefined; b: BoardTeam | undefined; middle: string; loser?: "a" | "b" }) {
  return (
    <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
      <MatchTeam team={a} dim={loser === "a"} stack />
      <span className="mz-titulo rounded-lg px-1.5 text-xl tabular-nums">{middle}</span>
      <MatchTeam team={b} dim={loser === "b"} stack />
    </span>
  );
}

export function MatchBlock({ title, note, children, tone = "bg-white" }: { title: string; note?: string; children: ReactNode; tone?: string }) {
  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h2 className="mz-titulo text-2xl text-white">{title}</h2>
        {note && <span className="text-[11px] text-white/60">{note}</span>}
      </div>
      <ol className={`mt-1 divide-y divide-[#1b0b47]/15 overflow-hidden rounded-3xl text-[#1b0b47] ${tone}`}>{children}</ol>
    </section>
  );
}

/** Placar do dia / classificação. */
export function TeamTable({ rows, highlight = 0 }: { rows: { team: BoardTeam | undefined; key: string; value: string; note?: string }[]; highlight?: number }) {
  return rows.map((row, index) => (
    <li key={row.key} className={`flex items-center gap-2.5 px-3 py-2 ${highlight && index >= highlight ? "opacity-70" : ""}`}>
      <span className={`w-4 shrink-0 text-center mz-titulo text-lg`}>{index + 1}</span>
      <span className="min-w-0 flex-1"><MatchTeam team={row.team} /></span>
      <span className="shrink-0 text-right">
        <span className="block text-sm font-black tabular-nums">{row.value}</span>
        {row.note && <span className="block text-[11px] tabular-nums opacity-70">{row.note}</span>}
      </span>
    </li>
  ));
}
