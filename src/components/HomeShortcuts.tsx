import Link from "@/components/AppLink";
import { Check, Gauge, ShoppingBag, Target } from "lucide-react";
import { COIN_PATH } from "@/lib/coins";

// Três cards precisam caber lado a lado em celular pequeno: nada quebra de linha.
const card = "flex min-h-[3.25rem] min-w-0 flex-1 basis-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-1.5 py-1.5 transition active:scale-[0.97] sm:max-w-40";
const icon = "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white max-[339px]:hidden";
const label = "block text-[9px] font-black uppercase leading-none tracking-[0.06em]";
const value = "tema-destaque mt-1 flex items-center gap-1 text-base font-black leading-none tabular-nums";

/**
 * Em cima do próximo racha, juntos e do mesmo tamanho: a missão do mês, o
 * Índice VPA e, para quem a vê, a Loja VPA.
 */
export function HomeShortcuts({ position, coins, showStore, mission }: {
  position: number | null;
  coins: number | null;
  showStore: boolean;
  mission: { played: number; goal: number } | null;
}) {
  const done = mission !== null && mission.played >= mission.goal;
  return (
    <div className="flex gap-1.5">
      {mission && (
        <Link href={`${COIN_PATH}?aba=missoes`} aria-label={done ? "Missão do mês cumprida. Ver missões" : `Missão do mês: ${mission.played} de ${mission.goal} rachas. Ver missões`} className={`${card} border border-amber-300/40 bg-amber-300/10 hover:bg-amber-300/15`}>
          <span className={`${icon} ${done ? "bg-emerald-500" : "bg-gradient-to-br from-amber-400 to-orange-500"}`}>
            {done ? <Check className="h-5 w-5" strokeWidth={3} aria-hidden /> : <Target className="h-[18px] w-[18px]" strokeWidth={2.4} aria-hidden />}
          </span>
          <span>
            <span className={`${label} text-amber-100`}>Missões</span>
            <span className={`${value} text-white`}>{Math.min(mission.played, mission.goal)}/{mission.goal}</span>
          </span>
        </Link>
      )}

      <Link href="/ranking" aria-label={position !== null ? `Sua posição no Índice VPA: ${position}º` : "Ver Índice VPA"} className={`${card} border border-white/15 bg-white/[0.07] hover:bg-white/10`}>
        <span className={`${icon} border border-white/20 bg-white/15`}><Gauge className="h-[18px] w-[18px]" strokeWidth={2.25} aria-hidden /></span>
        <span>
          <span className={`${label} text-white/60`}>Índice</span>
          <span className={`${value} text-white`}>{position !== null ? `${position}º` : "—"}</span>
        </span>
      </Link>

      {showStore && <Link href={COIN_PATH} aria-label={coins !== null ? `Loja VPA: você tem ${coins} moedas` : "Abrir a Loja VPA"} className={`${card} liga-card loja-card bg-gradient-to-br from-[#6d28d9] to-[#2e0a66]`}>
        <span className={`${icon} liga-neon`}><ShoppingBag className="h-[18px] w-[18px]" strokeWidth={2.4} aria-hidden /></span>
        <span>
          <span className={`${label} text-fuchsia-100 [text-shadow:0_0_8px_#d946ef]`}>Loja</span>
          <span className={`${value} text-amber-200`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/moeda-vpa-icone-v3.webp" alt="" width={16} height={16} className="h-4 w-4" />
            {coins ?? "—"}
          </span>
        </span>
      </Link>}
    </div>
  );
}
