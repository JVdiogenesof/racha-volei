import Link from "next/link";
import { Gauge, ShoppingBag } from "lucide-react";
import { COIN_PATH } from "@/lib/coins";

const card = "flex min-h-14 min-w-[6.75rem] items-center gap-2 rounded-2xl py-1.5 pl-2 pr-3 transition active:scale-[0.97]";
const icon = "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white";
const label = "block text-[10px] font-black uppercase leading-none tracking-[0.1em]";
const value = "mt-1 flex items-center gap-1 text-lg font-black leading-none tabular-nums";

/** Em cima do próximo racha, encostados à direita: o Índice VPA e, para quem a vê, a Loja VPA. */
export function HomeShortcuts({ position, coins, showStore }: { position: number | null; coins: number | null; showStore: boolean }) {
  return (
    <div className="flex justify-end gap-2">
      <Link href="/ranking" aria-label={position !== null ? `Sua posição no Índice VPA: ${position}º` : "Ver Índice VPA"} className={`${card} border border-white/15 bg-white/[0.07] hover:bg-white/10`}>
        <span className={`${icon} border border-white/20 bg-white/15`}><Gauge className="h-[18px] w-[18px]" strokeWidth={2.25} aria-hidden /></span>
        <span>
          <span className={`${label} text-white/60`}>Índice</span>
          <span className={`${value} text-white`}>{position !== null ? `${position}º` : "—"}</span>
        </span>
      </Link>

      {showStore && <Link href={COIN_PATH} aria-label={coins !== null ? `Loja VPA: você tem ${coins} moedas` : "Abrir a Loja VPA"} className={`${card} liga-card bg-gradient-to-br from-[#6d28d9] to-[#2e0a66]`}>
        <span className={`${icon} liga-neon`}><ShoppingBag className="h-5 w-5" strokeWidth={2.4} aria-hidden /></span>
        <span>
          <span className={`${label} text-fuchsia-100 [text-shadow:0_0_8px_#d946ef]`}>Loja</span>
          <span className={`${value} text-amber-200`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/moeda-vpa-icone.png" alt="" width={18} height={18} className="h-[18px] w-[18px]" />
            {coins ?? "—"}
          </span>
        </span>
      </Link>}
    </div>
  );
}
