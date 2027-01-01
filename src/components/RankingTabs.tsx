"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/AppLink";
import { CalendarCheck, CalendarRange, CheckCircle2, Gauge, Info, Medal, Star, Swords, Target, type LucideIcon } from "lucide-react";
import { Leaderboard, type RankingEntry } from "./Leaderboard";
import { AnimatedMetric } from "./AnimatedMetric";
import { RankingExport } from "./RankingExport";
import { ROLLING_INDEX_EVENT_COUNT } from "@/lib/seasonRanking";
import css from "./RankingPoster.module.css";
import { getTournamentZone } from "@/lib/tournamentQualification";

type RankingId = "performance" | "wins" | "mvp" | "attendance";

const CONFIG: Record<RankingId, { label: string; shortLabel: string; unit: string; description: string; icon: LucideIcon }> = {
  performance: { label: "Índice VPA", shortLabel: "Índice", unit: "pontos", description: "", icon: Gauge },
  wins: { label: "Mais vitórias", shortLabel: "Vitórias", unit: "vitórias", description: "Total de confrontos vencidos por cada jogador.", icon: Swords },
  mvp: { label: "Jogador Destaque", shortLabel: "Destaque", unit: "vezes", description: "Quantidade de vezes em que a pessoa foi eleita destaque do racha.", icon: Star },
  attendance: { label: "Mais presença", shortLabel: "Presença", unit: "presenças", description: "Participações confirmadas em rachas que já foram encerrados.", icon: CalendarCheck },
};

export function RankingTabs({
  currentProfileId,
  rankings,
  qualifying,
  eyebrow,
  badge,
  period,
}: {
  currentProfileId: string;
  rankings: Record<RankingId, RankingEntry[]>;
  /** Linha pequena do topo (ex.: "Quadra · 8 rachas"). */
  eyebrow: string;
  badge?: string;
  /** Janela atual ("season") ou um mês, e o que dá para escolher. */
  period: { value: string; options: { value: string; label: string }[] };
  /** Corte de vagas pro torneio oficial, mostrado só na aba do Índice VPA. */
  qualifying?: { slots: number; label: string };
}) {
  const [active, setActive] = useState<RankingId>("performance");
  const router = useRouter();
  const [loadingPeriod, startPeriod] = useTransition();
  const changePeriod = (value: string) => startPeriod(() => router.push(value === "season" ? "/ranking" : `/ranking?month=${value}`));
  const [showInfo, setShowInfo] = useState(false);
  const ids = Object.keys(CONFIG) as RankingId[];
  const activeConfig = CONFIG[active];
  const ActiveIcon = activeConfig.icon;
  const cutoff = active === "performance" ? qualifying : undefined;

  function currentEntry(id: RankingId) {
    const ranking = rankings[id];
    const index = ranking.findIndex((entry) => entry.profileId === currentProfileId);
    const entry = index >= 0 ? ranking[index] : null;
    const position = entry && entry.ranked !== false
      ? ranking.filter((item) => item.ranked !== false).findIndex((item) => item.profileId === currentProfileId) + 1
      : null;
    return { entry, position };
  }

  const mine = currentEntry(active);
  const rankedActive = rankings[active].filter((item) => item.ranked !== false);
  // Quem já garantiu vaga no pré-torneio não ocupa vaga do ranking: a zona desce.
  const zone = cutoff
    ? getTournamentZone(
        rankedActive.map((item) => item.profileId),
        new Set(rankedActive.filter((item) => item.guaranteed).map((item) => item.profileId)),
        cutoff.slots,
      )
    : null;
  const cutoffScore = zone && zone.cutoffPosition !== null ? rankedActive[zone.cutoffPosition - 1].count : null;
  const isQualified = Boolean(cutoff && zone && mine.entry && (mine.entry.guaranteed || (mine.position && mine.position <= zone.zoneEnd)));
  const missing = cutoff && mine.position && !isQualified && cutoffScore !== null && mine.entry
    ? Math.max(0, Math.round((cutoffScore - mine.entry.count) * 10) / 10)
    : null;

  const positionCard = (
    <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-white/15 bg-black/25 px-3 py-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
        <ActiveIcon className="h-4.5 w-4.5" strokeWidth={2.25} />
      </span>
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-[10px] font-bold uppercase tracking-wide text-white/60">Sua posição · {activeConfig.label}</p>
        <p className="flex flex-wrap items-baseline gap-x-2 text-white">
          <AnimatedMetric className="text-xl font-black leading-tight" value={mine.position ? `${mine.position}º` : "—"} />
          <span className="text-xs font-medium text-white/70">
            {mine.entry ? (mine.position ? mine.entry.displayValue ?? `${mine.entry.count} ${activeConfig.unit}` : mine.entry.detail ?? "Em classificação") : "Ainda sem registros"}
          </span>
        </p>
      </div>
      {cutoff && mine.position && (
        isQualified ? (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2.5} />
            Classificado
          </span>
        ) : missing !== null && missing > 0 ? (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-amber-200">
            <Target className="h-3.5 w-3.5" strokeWidth={2.5} />
            −{missing.toFixed(1)} p/ vaga
          </span>
        ) : null
      )}
    </div>
  );

  const infoBox = (
    <div className="rounded-xl border border-white/10 bg-white/[0.02]">
      <button
        type="button"
        onClick={() => setShowInfo((v) => !v)}
        aria-expanded={showInfo}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11px] font-semibold text-white/55 transition hover:text-white/80"
      >
        <span className="flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5 text-purple-300" strokeWidth={2.25} />
          Como funciona o {activeConfig.label}
        </span>
        <span className="text-white/30">{showInfo ? "fechar" : "ver"}</span>
      </button>
      {showInfo && (
        <div className="border-t border-white/10 px-3 py-2.5 text-xs leading-relaxed text-white/55">
          {active === "performance" ? (
            <div className="space-y-2">
              <p>A nota junta três coisas. Toque em qualquer pessoa pra ver a conta dela:</p>
              <ul className="space-y-1">
                <li className="flex gap-2">
                  <span className="w-9 shrink-0 rounded bg-white/[0.06] text-center font-bold text-white/70">30%</span>
                  <span><strong className="text-white/75">Aproveitamento</strong> — % de vitórias. Com poucos jogos, a nota fica mais perto de 50 até você jogar o suficiente.</span>
                </li>
                <li className="flex gap-2">
                  <span className="w-9 shrink-0 rounded bg-white/[0.06] text-center font-bold text-white/70">30%</span>
                  <span><strong className="text-white/75">Presença</strong> — quanto você apareceu nos últimos {ROLLING_INDEX_EVENT_COUNT} rachas.</span>
                </li>
                <li className="flex gap-2">
                  <span className="w-9 shrink-0 rounded bg-white/[0.06] text-center font-bold text-white/70">40%</span>
                  <span><strong className="text-white/75">Saldo de pontos</strong> — a diferença entre pontos feitos e sofridos: ganhar folgado e perder apertado ajuda.</span>
                </li>
              </ul>
              <p className="rounded-lg border border-purple-300/15 bg-purple-400/[0.07] px-2.5 py-2">
                <strong className="text-purple-200">Os 4 rachas mais recentes valem 2,5x</strong> os mais antigos. Por isso dá pra ter mais vitórias no total e mesmo assim ficar atrás: o que conta mais é como você está agora, e faltar num racha recente pesa bem mais do que num antigo.
              </p>
              <p>Melhorar de forma de verdade rende até 10 pontos de bônus. Fica em classificação só quem ainda não jogou 2 rachas no VPA ao todo; depois disso não volta, e quem para de jogar desce pela presença. Em empate, vale o saldo de pontos, depois o aproveitamento, depois a presença. Estes pesos valem a partir do primeiro racha de dezembro/2026 (antes eram 55% aproveitamento, 35% presença e 10% saldo); os rachas anteriores continuam como foram registrados.</p>
            </div>
          ) : (
            <p>{activeConfig.description}</p>
          )}
          {cutoff && <span className="mt-1.5 block font-semibold text-emerald-300/80">O ranking dá {cutoff.slots} vagas no torneio oficial de abril/2027 (número provisório). As vagas são além dos campeões do pré-torneio, e o Top 10 aparece em verde. Quem já garantiu vaga num pré-torneio continua no ranking, mas não ocupa uma dessas vagas: a zona desce até completar {cutoff.slots} pessoas.</span>}
          {active === "performance" && <span className="mt-1.5 block">O selo de bônus é de quem usou Moedas VPA ou ficou em 1º ou 2º num racha especial. Os bônus não somam, valem até o próximo racha, aparecem no ranking e não contam para vaga de Copa nem para a Seleção do Mês.</span>}
        </div>
      )}
    </div>
  );

  const rail = (
    <div className={css.rail} role="group" aria-label="Qual ranking mostrar">
      {ids.map((id) => {
        const config = CONFIG[id];
        const Icon = config.icon;
        const position = currentEntry(id).position;
        return (
          <button key={id} type="button" onClick={() => setActive(id)} aria-pressed={active === id} aria-label={`${config.label}${position ? `, você está em ${position}º` : ""}`}>
            <Icon className="h-5 w-5" strokeWidth={2.25} aria-hidden />
            <span>{config.shortLabel}</span>
            {position ? <small>{position}º</small> : null}
          </button>
        );
      })}
      <Link href="/medalhas" aria-label="Quadro de medalhas VPA">
        <Medal className="h-5 w-5" strokeWidth={2.25} aria-hidden />
        <span>Medalhas</span>
      </Link>
      <label className={css.period} data-loading={loadingPeriod || undefined}>
        <CalendarRange className="h-5 w-5" strokeWidth={2.25} aria-hidden />
        <span>Período</span>
        <select aria-label="Período do ranking" value={period.value} disabled={loadingPeriod} onChange={(event) => changePeriod(event.target.value)}>
          {period.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
    </div>
  );

  return (
    <div className="-mt-2 space-y-3 sm:mt-0">
      <Leaderboard
        title={activeConfig.label}
        eyebrow={eyebrow}
        badge={badge}
        footer={positionCard}
        rail={rail}
        belowList={
          <>
            <RankingExport key={active} title={activeConfig.label} eyebrow={eyebrow} unit={activeConfig.unit} ranking={rankings[active]} />
            {infoBox}
          </>
        }
        icon={<ActiveIcon className="h-4 w-4 text-purple-300" strokeWidth={2.25} />}
        unit={activeConfig.unit}
        ranking={rankings[active]}
        currentProfileId={currentProfileId}
        cutoff={cutoff}
      />
    </div>
  );
}
