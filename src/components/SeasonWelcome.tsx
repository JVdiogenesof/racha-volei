"use client";

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Anton } from "next/font/google";
import { CalendarDays, Sparkles } from "lucide-react";
import { hasSeenAnnouncement, markAnnouncementSeen } from "@/app/(app)/perfil/actions";

const ID = "estreia-2027";
const LOCAL_KEY = `vpa-aviso-${ID}`;
const LIME = "#c6f432";
// A mesma letra do título do login.
const anton = Anton({ weight: "400", subsets: ["latin"] });

const LILAC = "#b9a6ff";

const CSS = `
.vpa-raio { stroke-dasharray:.55 1.6; stroke-dashoffset:.6; animation:vpa-raio var(--t) cubic-bezier(.12,.7,.3,1) var(--d) infinite both; }
.vpa-ponta { opacity:0; animation:vpa-ponta var(--t) ease-out var(--d) infinite both; }
@keyframes vpa-raio { 0% { stroke-dashoffset:.6; opacity:0; } 4% { opacity:1; } 38% { stroke-dashoffset:-.45; opacity:1; } 62%,100% { stroke-dashoffset:-1.05; opacity:0; } }
@keyframes vpa-ponta { 0%,24% { opacity:0; } 34% { opacity:1; } 58% { opacity:.8; } 78%,100% { opacity:0; } }
@keyframes vpa-entra { from { opacity:0; transform:translateY(22px); } to { opacity:1; transform:none; } }
.vpa-entra { animation:vpa-entra .6s cubic-bezier(.16,1,.3,1) both; animation-delay:var(--d,0s); }
@keyframes vpa-acende { 0% { opacity:0; } 12% { opacity:.9; } 20% { opacity:.25; } 32% { opacity:1; } 42% { opacity:.45; } 55%,100% { opacity:1; } }
.vpa-acende { animation:vpa-acende 1s linear .1s both; }
@keyframes vpa-carimbo { from { opacity:0; transform:scale(1.7) rotate(-5deg); } 40% { opacity:1; } to { opacity:1; transform:none; } }
.vpa-carimbo { animation:vpa-carimbo .5s cubic-bezier(.2,1.5,.4,1) .75s both; }
@keyframes vpa-rola { from { transform:translateX(-46vw) rotate(-540deg); } to { transform:none; } }
.vpa-rola { animation:vpa-rola 1s cubic-bezier(.2,.8,.25,1) .8s both; }
.vpa-brilho { position:relative; overflow:hidden; }
.vpa-brilho::after { content:""; position:absolute; inset:0; pointer-events:none; background:linear-gradient(110deg,transparent 38%,rgb(255 255 255/.75) 50%,transparent 62%); transform:translateX(-100%); animation:vpa-brilho .9s ease-in-out 2.2s both; }
@keyframes vpa-brilho { to { transform:translateX(100%); } }
@media (prefers-reduced-motion: reduce) {
  .vpa-entra, .vpa-acende, .vpa-carimbo, .vpa-rola { animation:none; }
  .vpa-raio { animation:none; stroke-dashoffset:-.35; } .vpa-ponta { animation:none; opacity:1; } .vpa-brilho::after { display:none; }
}
`;

/** Fogo de artifício: riscos que saem do centro e deixam uma faísca na ponta. */
function Firework({ left, top, size, color, delay, duration }: { left: string; top: string; size: number; color: string; delay: number; duration: number }) {
  return (
    <svg
      viewBox="-100 -100 200 200"
      className="absolute"
      style={{ left, top, width: `min(${size}px, ${(size / 3.9).toFixed(1)}vw)`, aspectRatio: "1", translate: "-50% -50%", "--d": `${delay}s`, "--t": `${duration}s` } as CSSProperties}
    >
      {Array.from({ length: 24 }, (_, i) => {
        const long = i % 2 === 0;
        const end = long ? 86 : 56;
        return (
          <g key={i} transform={`rotate(${i * 15})`}>
            <line className="vpa-raio" pathLength={1} x1="0" x2="0" y1={long ? -18 : -14} y2={-end} stroke={long ? color : "#ffffff"} strokeWidth={long ? 3 : 2} strokeLinecap="round" />
            <circle className="vpa-ponta" cx="0" cy={-end - 6} r={long ? 2.6 : 1.8} fill={long ? color : "#ffffff"} />
          </g>
        );
      })}
    </svg>
  );
}

/** O zero de 2027 é uma bola de vôlei. */
function BallZero() {
  return (
    <svg viewBox="0 0 100 100" className="vpa-rola inline-block h-[0.83em] w-[0.83em] align-baseline" aria-hidden>
      <defs><clipPath id="vpa-bola"><circle cx="50" cy="50" r="50" /></clipPath></defs>
      <g clipPath="url(#vpa-bola)">
        <rect width="100" height="100" fill={LIME} />
        <g fill="none" stroke="#24135a" strokeWidth="5" strokeLinecap="round">
          {[0, 120, 240].map((angle) => (
            <g key={angle} transform={`rotate(${angle} 50 50)`}>
              <path d="M50 50 C 50 28, 62 10, 84 2" />
              <path d="M57 30 C 74 28, 92 36, 104 52" />
              <path d="M52 41 C 72 40, 90 52, 98 72" />
            </g>
          ))}
        </g>
      </g>
    </svg>
  );
}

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
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-[26rem] max-w-2xl overflow-hidden">
        <Firework left="11%" top="17%" size={132} color={LIME} delay={0.2} duration={3.6} />
        <Firework left="88%" top="14%" size={158} color={LILAC} delay={0.9} duration={4.2} />
        <Firework left="97%" top="50%" size={88} color={LIME} delay={1.9} duration={3.8} />
        <Firework left="3%" top="45%" size={96} color={LILAC} delay={1.4} duration={4} />
      </div>
      <div className="relative mx-auto flex min-h-full w-full max-w-sm flex-col items-center justify-center px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-center">
        <img src="/vpa-logo-2027.webp" alt="Vôlei Por Amor" width={760} height={643} className="vpa-acende h-auto w-52 [@media(max-height:44rem)]:w-36" />
        <h2 id="estreia-titulo" className="mt-2 font-black">
          <span className="vpa-entra block text-xl" style={{ "--d": ".45s" } as CSSProperties}>{firstName ? `${firstName}, chegou` : "Chegou"}</span>
          <span className="sr-only">2027</span>
          <span aria-hidden className={`${anton.className} vpa-carimbo mt-1 flex items-baseline justify-center gap-[0.03em] text-[7.5rem] font-normal leading-[1.08] [@media(max-height:44rem)]:text-[5.5rem]`} style={{ color: LIME, textShadow: "0 0 34px rgb(198 244 50 / .25)" }}>
            <span>2</span><BallZero /><span>27</span>
          </span>
        </h2>
        <p className="vpa-entra mt-3 text-balance text-base font-medium leading-relaxed text-white/85" style={{ "--d": "1.05s" } as CSSProperties}>
          Obrigado por jogar com a gente em 2026. A nova temporada começa agora.
        </p>
        <ul className="vpa-entra mt-6 w-full space-y-2 text-left" style={{ "--d": "1.15s" } as CSSProperties}>
          <li className="flex items-center gap-3 rounded-2xl border border-[#8f6bff]/35 bg-[#23154e] px-3 py-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#c6f432] text-[#17131f]"><Sparkles className="h-5 w-5" strokeWidth={2.4} aria-hidden /></span>
            <span className="text-sm leading-snug"><b className="block text-[15px]">O app está de cara nova</b>Novas cores, em roxo e verde-limão</span>
          </li>
          {opener && (
            <li className="flex items-center gap-3 rounded-2xl border border-[#8f6bff]/35 bg-[#23154e] px-3 py-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#c6f432] text-[#17131f]"><CalendarDays className="h-5 w-5" strokeWidth={2.4} aria-hidden /></span>
              <span className="text-sm leading-snug"><b className="block text-[15px]">{opener.title}</b>{opener.detail}</span>
            </li>
          )}
        </ul>
        <button
          type="button"
          ref={buttonRef}
          onClick={onClose}
          className="vpa-entra vpa-brilho mt-7 min-h-14 w-full rounded-2xl text-lg font-black text-[#17131f] outline-none focus-visible:ring-4 focus-visible:ring-white/60 active:scale-[.98]"
          style={{ background: LIME, "--d": "1.25s" } as CSSProperties}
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
