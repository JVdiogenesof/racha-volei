"use client";

import type React from "react";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CHRISTMAS_CLOSED_EVENT } from "@/lib/christmas";

const LIME = "#c6f432";
const LILAC = "#b9a6ff";
const BULBS = ["#ff4d6d", LIME, "#ffd34d", LILAC, "#4dd4ff", "#ff7ad9"];

const CSS = `
@keyframes vpa-snow { from { transform: translate3d(0,-10vh,0); } to { transform: translate3d(var(--drift),110vh,0); } }
@keyframes vpa-bulb { 0%,100% { opacity: 1; filter: drop-shadow(0 0 6px var(--c)); } 50% { opacity: .35; filter: none; } }
@keyframes vpa-xmas-in { from { opacity: 0; transform: translateY(18px) scale(.96); } to { opacity: 1; transform: none; } }
@keyframes vpa-hat { 0%,100% { transform: rotate(12deg); } 50% { transform: rotate(17deg); } }
@keyframes vpa-swing { 0%,100% { transform: rotate(-6deg); } 50% { transform: rotate(6deg); } }
@media (prefers-reduced-motion: reduce) { .vpa-snowflake, .vpa-bulb, .vpa-hat, .vpa-ornament { animation: none !important; } }
`;

/** Número "aleatório" fixo por posição, igual no servidor e no navegador. */
function seeded(i: number, salt: number) {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Neve caindo por cima da tela, sem bloquear toques. */
export function Snowfall({ count = 28, fixed = true }: { count?: number; fixed?: boolean }) {
  return (
    <div aria-hidden className={`${fixed ? "fixed" : "absolute"} pointer-events-none inset-0 z-30 overflow-hidden`}>
      {Array.from({ length: count }, (_, i) => {
        // valores em texto, arredondados, para o servidor e o navegador gerarem igual
        const size = Math.round(3 + seeded(i, 1) * 5);
        const duration = (9 + seeded(i, 2) * 10).toFixed(1);
        const delay = (-seeded(i, 5) * Number(duration)).toFixed(1);
        return (
          <span
            key={i}
            className="vpa-snowflake absolute top-0 rounded-full bg-white"
            style={{
              left: `${(seeded(i, 3) * 100).toFixed(1)}%`,
              width: `${size}px`,
              height: `${size}px`,
              opacity: (0.35 + seeded(i, 4) * 0.5).toFixed(2),
              filter: size > 6 ? "blur(1px)" : "none",
              animation: `vpa-snow ${duration}s linear ${delay}s infinite`,
              ["--drift" as string]: `${Math.round((seeded(i, 6) - 0.5) * 80)}px`,
            }}
          />
        );
      })}
    </div>
  );
}

/** Fio de pisca-pisca. */
function Lights({ count = 13 }: { count?: number }) {
  return (
    <div aria-hidden className="relative h-6 w-full">
      <svg className="absolute inset-x-0 top-0 h-4 w-full" preserveAspectRatio="none" viewBox="0 0 100 10">
        <path d="M0 2 Q 8.33 9 16.66 2 T 33.33 2 T 50 2 T 66.66 2 T 83.33 2 T 100 2" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: count }, (_, i) => {
        const color = BULBS[i % BULBS.length];
        const x = (i + 0.5) / count;
        // acompanha a curva do fio
        const y = Math.round((2 + 7 * Math.abs(Math.sin(x * Math.PI * 6)) * 0.55) * 1.4);
        return (
          <span
            key={i}
            className="vpa-bulb absolute h-3 w-2 rounded-b-full rounded-t-[3px]"
            style={{
              left: `calc(${(x * 100).toFixed(2)}% - 4px)`,
              top: `${y}px`,
              background: color,
              ["--c" as string]: color,
              animation: `vpa-bulb 1.6s ease-in-out ${(i % 3) * 0.5}s infinite`,
            }}
          />
        );
      })}
    </div>
  );
}

/** Gorro de Papai Noel (desenho), para pôr em cima de uma logo. */
export function SantaHat({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg aria-hidden viewBox="0 0 100 74" className={className} style={style}>
      <path d="M12 58 C 16 30, 40 6, 74 10 C 86 12, 92 22, 90 34 C 80 26, 70 30, 70 58 Z" fill="#e11d48" />
      <path d="M26 46 C 36 26, 54 14, 72 13" stroke="#9f1239" strokeWidth="4" fill="none" opacity=".45" strokeLinecap="round" />
      <rect x="4" y="52" width="76" height="18" rx="9" fill="#fff" />
      <circle cx="90" cy="38" r="9" fill="#fff" />
    </svg>
  );
}

/** Logo do VPA com gorro de Papai Noel. */
function LogoWithHat({ size = 132 }: { size?: number }) {
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <img src="/logo-vpa-v3.webp" alt="Vôlei Por Amor" width={size} height={size} className="h-full w-full object-contain drop-shadow-[0_8px_30px_rgba(143,107,255,.55)]" />
      <SantaHat
        className="vpa-hat absolute"
        style={{ width: size * 0.56, left: size * 0.3, top: -size * 0.2, transformOrigin: "10% 85%", animation: "vpa-hat 3s ease-in-out infinite" }}
      />
    </div>
  );
}

/** Bolinha de Natal pendurada num fio. */
function Ornament({ x, len, color, size = 18, volley = false, delay = 0 }: { x: string; len: number; color: string; size?: number; volley?: boolean; delay?: number }) {
  return (
    <div className="vpa-ornament absolute top-3 flex flex-col items-center" style={{ left: x, transformOrigin: "50% 0", animation: `vpa-swing 3.4s ease-in-out ${delay}s infinite` }}>
      <span className="w-px bg-white/40" style={{ height: len }} />
      <span className="h-1.5 w-2 rounded-sm bg-amber-300/90" />
      {volley ? (
        <svg viewBox="0 0 24 24" width={size + 4} height={size + 4} className="-mt-0.5 drop-shadow-[0_2px_6px_rgba(0,0,0,.4)]">
          <circle cx="12" cy="12" r="11" fill="#fff" stroke="#1d1430" strokeWidth="1" />
          <path d="M12 1 C 8 7, 8 15, 12 23 M2 9 C 9 10, 16 8, 22 5 M3 17 C 10 14, 17 15, 22 18" stroke="#5a30d6" strokeWidth="1.6" fill="none" />
        </svg>
      ) : (
        <span
          className="-mt-0.5 rounded-full shadow-[0_2px_8px_rgba(0,0,0,.35)]"
          style={{ width: size, height: size, background: `radial-gradient(circle at 35% 30%, #fff8 0 12%, ${color} 40%, #0003 100%)` }}
        />
      )}
    </div>
  );
}

/** Decoração do Início: festão com pisca-pisca e bolinhas no topo, e neve caindo. Não é um card. */
export function ChristmasDecor() {
  return (
    <>
      <style>{CSS}</style>
      <Snowfall />
      <div aria-hidden className="pointer-events-none relative -mx-4 -mt-6 mb-2 h-[5.5rem] sm:-mt-8 xl:-mx-6">
        {/* festão verde, cheio, caindo em 4 curvas */}
        <svg className="absolute inset-x-0 top-0 h-9 w-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 100 12">
          <path d={GARLAND} fill="none" stroke="#0b3d25" strokeWidth="14" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <path d={GARLAND} fill="none" stroke="#167a43" strokeWidth="10" strokeDasharray="1 2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <path d={GARLAND} fill="none" stroke="#2fb866" strokeWidth="4" strokeDasharray="0.6 3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {/* pisca-pisca em cima do festão */}
        {Array.from({ length: 20 }, (_, i) => {
          const x = (i + 0.5) / 20;
          const y = Math.round(1 + 18 * Math.abs(Math.sin(x * Math.PI * 4)));
          const color = BULBS[i % BULBS.length];
          return (
            <span
              key={i}
              className="vpa-bulb absolute h-2.5 w-2.5 rounded-full"
              style={{ left: `calc(${(x * 100).toFixed(2)}% - 5px)`, top: `${y}px`, background: color, ["--c" as string]: color, animation: `vpa-bulb 1.6s ease-in-out ${(i % 3) * 0.5}s infinite` }}
            />
          );
        })}
        {/* lacinhos vermelhos onde o festão prende */}
        {[0, 25, 50, 75, 100].map((x) => (
          <span key={x} className="absolute -top-1 text-xl leading-none drop-shadow" style={{ left: `calc(${x}% - 10px)` }}>🎀</span>
        ))}
        <Ornament x="8%" len={30} color="#e11d48" delay={0} />
        <Ornament x="18%" len={44} color={LIME} size={15} delay={0.6} />
        <Ornament x="33%" len={30} color="#ffd34d" size={16} delay={1.1} />
        <Ornament x="47%" len={40} color="#fff" volley delay={0.3} />
        <Ornament x="61%" len={28} color="#e11d48" size={15} delay={0.8} />
        <Ornament x="74%" len={46} color={LILAC} size={17} delay={0.9} />
        <Ornament x="88%" len={30} color="#ffd34d" delay={0.45} />
      </div>
    </>
  );
}

const GARLAND = "M0 1 Q 12.5 13 25 1 Q 37.5 13 50 1 Q 62.5 13 75 1 Q 87.5 13 100 1";

const STORAGE_PREFIX = "vpa-natal-visto-";

/** Mensagem de Feliz Natal que abre uma vez por pessoa (por aparelho) a cada ano. */
export function ChristmasGreeting({ year, firstName }: { year: number; firstName: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const key = STORAGE_PREFIX + year;
    let seen = false;
    try { seen = window.localStorage.getItem(key) === "1"; } catch { seen = true; }
    if (seen) return;
    // marca já agora, para a retrospectiva saber que deve esperar
    window.vpaNatalAberto = true;
    const timer = window.setTimeout(() => setOpen(true), 250);
    return () => window.clearTimeout(timer);
  }, [year]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  function close() {
    try { window.localStorage.setItem(STORAGE_PREFIX + year, "1"); } catch {}
    setOpen(false);
    window.vpaNatalAberto = false;
    window.dispatchEvent(new Event(CHRISTMAS_CLOSED_EVENT));
  }

  if (!open) return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Feliz Natal do Vôlei Por Amor"
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden px-6"
      style={{ background: "radial-gradient(120% 80% at 50% 0%, #4a1f9e 0%, #1d1430 55%, #120d1c 100%)" }}
    >
      <style>{CSS}</style>
      <Snowfall count={45} fixed={false} />
      <div className="absolute inset-x-0 top-0 px-2 pt-[env(safe-area-inset-top)]">
        <Lights count={15} />
      </div>
      <div className="relative w-full max-w-sm text-center text-white" style={{ animation: "vpa-xmas-in .6s ease-out both" }}>
        <LogoWithHat />
        <div className="mt-6 text-sm font-black uppercase tracking-[0.25em]" style={{ color: LILAC }}>Vôlei Por Amor</div>
        <h2 className="mt-1 text-4xl font-black leading-tight">
          Feliz Natal{firstName ? <>,<br />{firstName}!</> : "!"} <span aria-hidden>🎄</span>
        </h2>
        <p className="mt-4 text-base font-medium leading-relaxed text-white/85">
          A administração do Vôlei Por Amor deseja a você e à sua família um Natal cheio de paz, saúde e amor. Obrigado por
          fazer parte desse ano incrível com a gente. Nos vemos na quadra! <span aria-hidden>💜🏐</span>
        </p>
        <button
          type="button"
          onClick={close}
          className="mt-8 w-full rounded-2xl py-4 text-lg font-black text-[#17131f] shadow-lg active:scale-[.98]"
          style={{ background: LIME }}
        >
          Feliz Natal! <span aria-hidden>🎅</span>
        </button>
      </div>
    </div>,
    document.body,
  );
}
