/* eslint-disable @next/next/no-img-element */
import Link from "@/components/AppLink";
import { ChevronRight } from "lucide-react";
import { SEASON_YEAR } from "@/lib/theme2027";
import type { SeasonCountdown } from "@/lib/seasonOpening";

/** Faixa da temporada no Início, até o primeiro racha do ano acontecer. */
export function SeasonCard({ href, countdown }: { href: string; countdown: SeasonCountdown }) {
  return (
    <Link
      href={href}
      className="relative flex items-center gap-3 overflow-hidden rounded-2xl border border-[#c6f432]/40 px-3.5 py-3 text-white transition active:scale-[0.99]"
      style={{ background: "linear-gradient(120deg,#1d1244 0%,#3b1f8f 60%,#5a30d6 100%)" }}
    >
      <img src="/vpa-nova-logo-v3.webp" alt="" width={600} height={496} className="h-12 w-auto shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-black text-[#c6f432]">Temporada {SEASON_YEAR}</span>
        <span className="block text-[15px] font-bold leading-snug">{countdown.text}</span>
      </span>
      {countdown.big ? (
        <span className="shrink-0 text-center leading-none">
          <b className="block text-3xl font-black tabular-nums text-[#c6f432]">{countdown.big}</b>
          <span className="mt-1 block text-xs font-bold">{countdown.unit}</span>
        </span>
      ) : (
        <ChevronRight className="h-5 w-5 shrink-0 text-[#c6f432]" strokeWidth={2.75} aria-hidden />
      )}
    </Link>
  );
}
