"use client";

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Sparkles } from "lucide-react";
import { hasSeenAnnouncement, markAnnouncementSeen } from "@/app/(app)/perfil/actions";

const ID = "estreia-2027";
const LOCAL_KEY = `vpa-aviso-${ID}`;
const LIME = "#c6f432";

const ring = (count: number, radius: number) =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    return `${Math.round(Math.cos(angle) * radius)}px ${Math.round(Math.sin(angle) * radius)}px currentColor`;
  }).join(", ");

const CSS = `
.vpa-fogo { position:absolute; width:5px; height:5px; border-radius:9999px; opacity:0; box-shadow:${ring(14, 62)}, ${ring(8, 34)}; animation:vpa-fogo 3.4s ease-out infinite; }
@keyframes vpa-fogo { 0% { transform:scale(.05); opacity:0; } 8% { opacity:1; } 45% { transform:scale(1); opacity:.95; } 75%,100% { transform:scale(1.25) translateY(14px); opacity:0; } }
@keyframes vpa-entra { from { opacity:0; transform:translateY(20px) scale(.97); } to { opacity:1; transform:none; } }
.vpa-entra { animation:vpa-entra .6s ease-out both; animation-delay:var(--d,0s); }
@media (prefers-reduced-motion: reduce) { .vpa-fogo { animation:none; opacity:.55; } .vpa-entra { animation:none; } }
`;

const FIREWORKS: [string, string, string, number, number][] = [
  // x, y, cor, tamanho, atraso
  ["16%", "13%", LIME, 1, 0],
  ["82%", "10%", "#b9a6ff", 1.15, 0.7],
  ["50%", "6%", "#ffffff", 0.7, 1.5],
  ["88%", "36%", LIME, 0.75, 2.1],
  ["9%", "42%", "#b9a6ff", 0.8, 1.2],
  ["22%", "88%", "#ffffff", 0.65, 2.6],
  ["80%", "86%", LIME, 0.85, 1.8],
];

/** A tela de boas-vindas em si. Também serve de prévia em /tema-novo. */
export function SeasonWelcomeScreen({ firstName, opener, onClose }: { firstName: string; opener: { title: string; detail: string } | null; onClose: () => void }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Foco sem rolar: em tela pequena a logo tem que aparecer primeiro.
    buttonRef.current?.focus({ preventScroll: true });
    return () => { document.body.style.overflow = previous; };
  }, []);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="estreia-titulo"
      className="fixed inset-0 z-[100] overflow-y-auto text-white"
      style={{ background: "radial-gradient(110% 70% at 50% 0%, #5a30d6 0%, #2e1a6b 45%, #140c26 100%)" }}
    >
      <style>{CSS}</style>
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden opacity-70">
        {FIREWORKS.map(([left, top, color, size, delay]) => (
          <span key={left + top} className="absolute" style={{ left, top, transform: `scale(${size})` }}>
            <i className="vpa-fogo" style={{ color, background: color, animationDelay: `${delay}s` }} />
          </span>
        ))}
      </div>
      <div className="relative mx-auto flex min-h-full w-full max-w-sm flex-col items-center justify-center px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-center">
        <img src="/vpa-nova-logo.webp" alt="Vôlei Por Amor" width={600} height={496} className="vpa-entra h-auto w-40" />
        <h2 id="estreia-titulo" className="vpa-entra mt-6 font-black" style={{ "--d": ".12s" } as CSSProperties}>
          <span className="block text-xl">{firstName ? `${firstName}, chegou` : "Chegou"}</span>
          <span className="block text-[6.5rem] leading-[0.95] tracking-tight tabular-nums" style={{ color: LIME }}>2027</span>
        </h2>
        <p className="vpa-entra mt-3 text-base font-medium leading-relaxed text-white/85" style={{ "--d": ".22s" } as CSSProperties}>
          Obrigado por jogar com a gente em 2026. A nova temporada começa agora.
        </p>
        <ul className="vpa-entra mt-6 w-full space-y-2 text-left" style={{ "--d": ".32s" } as CSSProperties}>
          <li className="flex items-center gap-3 rounded-2xl bg-[#23154e] px-4 py-3">
            <Sparkles className="h-5 w-5 shrink-0" style={{ color: LIME }} aria-hidden />
            <span className="text-sm leading-snug"><b className="block text-[15px]">O app está de cara nova</b>Novas cores, em roxo e verde-limão</span>
          </li>
          {opener && (
            <li className="flex items-center gap-3 rounded-2xl bg-[#23154e] px-4 py-3">
              <CalendarDays className="h-5 w-5 shrink-0" style={{ color: LIME }} aria-hidden />
              <span className="text-sm leading-snug"><b className="block text-[15px]">{opener.title}</b>{opener.detail}</span>
            </li>
          )}
        </ul>
        <button
          type="button"
          ref={buttonRef}
          onClick={onClose}
          className="vpa-entra mt-7 min-h-14 w-full rounded-2xl text-lg font-black text-[#17131f] outline-none focus-visible:ring-4 focus-visible:ring-white/60 active:scale-[.98]"
          style={{ background: LIME, "--d": ".42s" } as CSSProperties}
        >
          Bora jogar
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** Abre uma vez por pessoa (gravado no perfil, vale em qualquer aparelho). */
export function SeasonWelcome(props: { firstName: string; opener: { title: string; detail: string } | null }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(LOCAL_KEY)) return;
    } catch {}
    let cancelled = false;
    hasSeenAnnouncement(ID).then((seen) => {
      if (cancelled) return;
      if (!seen) return setOpen(true);
      try { window.localStorage.setItem(LOCAL_KEY, "1"); } catch {}
    }, () => {});
    return () => { cancelled = true; };
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    try { window.localStorage.setItem(LOCAL_KEY, "1"); } catch {}
    markAnnouncementSeen(ID).catch(() => {});
  }, []);

  return open ? <SeasonWelcomeScreen {...props} onClose={close} /> : null;
}
