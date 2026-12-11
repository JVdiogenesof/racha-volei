import Link from "@/components/AppLink";
import { ArrowRight, Radio, Sparkles } from "lucide-react";

/** Destaque no topo da tela de início durante a live do sorteio dos times da Copa. */
export function CopaDrawLiveCard({ href, name, started }: { href: string; name: string; started: boolean }) {
  return (
    <Link href={href} className="copa-frame block rounded-2xl transition active:scale-[0.99]" aria-label={`Assistir ao sorteio dos times da ${name} ao vivo`}>
      <div className="copa-hero copa-shine relative overflow-hidden rounded-[14px] px-4 py-4">
        <span aria-hidden className="copa-orb -right-10 -top-12 h-36 w-36 bg-pink-400" />
        <span aria-hidden className="copa-orb -bottom-14 -left-10 h-32 w-32 bg-fuchsia-500" />

        <div className="relative z-10 flex items-center gap-2">
          <span className="copa-pulse inline-flex items-center gap-1.5 rounded-full bg-red-500 px-2.5 py-1 text-[11px] font-black uppercase tracking-wide text-white shadow-lg shadow-red-500/40">
            <span className="h-2 w-2 animate-ping rounded-full bg-white" aria-hidden />
            Ao vivo
          </span>
          <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-pink-100/85">{name}</span>
        </div>

        <div className="relative z-10 mt-3 flex items-center gap-3">
          <span className="copa-float flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15">
            <Sparkles className="h-6 w-6 text-white drop-shadow-[0_0_10px_rgba(244,114,182,0.9)]" strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="copa-title text-2xl font-black uppercase leading-tight">Sorteio dos times</p>
            <p className="mt-0.5 text-sm text-white/85">
              {started ? "Os times estão sendo revelados agora. Vem ver!" : "Começa às 20h. Entre agora para ver cada jogador sendo revelado."}
            </p>
          </div>
        </div>

        <div className="relative z-10 mt-3 flex items-center justify-center gap-2 rounded-xl bg-pink-400 px-3 py-2.5 text-sm font-black uppercase tracking-wide text-pink-950">
          <Radio className="h-4 w-4" strokeWidth={2.5} />
          Assistir ao sorteio
          <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
        </div>
      </div>
    </Link>
  );
}
