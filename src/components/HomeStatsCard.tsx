"use client";

import { useEffect, useState } from "react";
import { Avatar } from "./Avatar";
import { GoldIcon, RankBadge } from "./VpaStatIcons";
import type { HomeStats, Insight } from "@/lib/homeInsights";
import { NeonCard } from "./NeonCard";

const ROTATE_MS = 5000;

function InsightRows({ insight }: { insight: Insight }) {
  return (
    <>
      <span className="flex items-center gap-2 text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-white/60">
        <GoldIcon name={insight.id} />
        <span className="min-w-0 truncate">{insight.title}</span>
      </span>
      <span className="mt-2 block space-y-1.5">
        {insight.kind === "list"
          ? insight.rows.map((row, index) => (
              <span key={row.id} className="flex items-center gap-2">
                <RankBadge position={(index + 1) as 1 | 2 | 3} />
                <Avatar src={row.avatarUrl} name={row.name} size="sm" />
                <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-white">{row.name}</span>
                <span className="text-[13px] font-black text-amber-200">
                  {row.value}
                  <span className="ml-0.5 text-[9px] font-semibold text-white/45">{insight.unit}</span>
                </span>
              </span>
            ))
          : insight.rows.map((row, index) => (
              <span key={`${row.a.id}-${row.b.id}`} className="flex items-center gap-2">
                <RankBadge position={(index + 1) as 1 | 2 | 3} />
                <span className="flex -space-x-2">
                  <Avatar src={row.a.avatarUrl} name={row.a.name} size="sm" />
                  <Avatar src={row.b.avatarUrl} name={row.b.name} size="sm" />
                </span>
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-bold text-white">
                  {row.a.name} <span className="font-medium text-amber-300/80">{insight.sign}</span> {row.b.name}
                </span>
                <span className="text-[13px] font-black text-amber-200">
                  {row.value}
                  <span className="ml-0.5 text-[9px] font-semibold text-white/45">{insight.unit}</span>
                </span>
              </span>
            ))}
      </span>
    </>
  );
}

/** "VPA em números": um cartão por vez, trocando sozinho ou no toque. */
export function HomeStatsCard({ stats }: { stats: HomeStats }) {
  const [index, setIndex] = useState(0);
  const total = stats.insights.length;
  const current = total ? index % total : 0;
  const mine = stats.myAttendance;
  const totals = [
    { icon: "jogos", value: stats.finishedRachas, label: "rachas" },
    { icon: "jogadores", value: stats.activePlayers, label: "jogadores" },
    { icon: "presencas", value: stats.totalPresences, label: "presenças" },
  ];

  useEffect(() => {
    if (total < 2) return;
    // O tempo recomeça a cada troca, inclusive quando a pessoa toca.
    const timer = window.setTimeout(() => setIndex((value) => value + 1), ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [index, total]);

  return (
    <NeonCard solid innerClassName="vpa-numeros p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-extrabold text-white">VPA em números</h2>
        <div className="flex items-center gap-2.5">
          {totals.map((item) => (
            <span key={item.label} className="flex items-center gap-1 text-[11px] text-white/60" title={item.label}>
              <GoldIcon name={item.icon} />
              <b className="font-black text-white">{item.value}</b>
              <span className="sr-only">{item.label}</span>
            </span>
          ))}
        </div>
      </div>

      {total > 0 && (
        <button type="button" onClick={() => setIndex((value) => value + 1)} aria-label="Ver o próximo número" className="mt-2.5 block w-full rounded-2xl border border-white/10 bg-white/[0.06] p-2.5 text-left">
          {/* Todos ocupam o mesmo lugar: a altura é a do maior e a tela não pula na troca. */}
          <span className="grid">
            {stats.insights.map((insight, position) => (
              <span key={insight.id} aria-hidden={position !== current} className={`col-start-1 row-start-1 block min-w-0 transition-opacity duration-500 ${position === current ? "opacity-100" : "invisible opacity-0"}`}>
                <InsightRows insight={insight} />
              </span>
            ))}
          </span>
        </button>
      )}

      {total > 1 && (
        <div className="mt-2 flex justify-center gap-1.5" aria-hidden>
          {stats.insights.map((insight, position) => (
            <span key={insight.id} className={`h-1.5 rounded-full transition-all ${position === current ? "w-5 bg-amber-300" : "w-1.5 bg-white/25"}`} />
          ))}
        </div>
      )}

      {mine && (
        <p className="mt-2.5 flex items-center gap-2 rounded-xl border border-fuchsia-300/30 bg-gradient-to-r from-fuchsia-500/20 to-amber-400/10 px-2.5 py-1.5 text-[11.5px] text-white/85">
          <GoldIcon name={mine.position === 1 ? "duplas-vitorias" : "subiu"} />
          <span className="min-w-0">
            {mine.position === 1 ? (
              <><b className="font-extrabold text-white">Você é quem mais joga!</b> Segura a liderança.</>
            ) : (
              <><b className="font-extrabold text-white">Você é o {mine.position}º em presença.</b> Faltam {mine.toNext} {mine.toNext === 1 ? "racha" : "rachas"} pro {mine.position - 1}º.</>
            )}
          </span>
        </p>
      )}
    </NeonCard>
  );
}
