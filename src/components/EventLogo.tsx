import type { ReactNode } from "react";
import { eventTheme, type EventLogoId } from "@/lib/eventStyle";

const W = { fill: "none", stroke: "#fff", strokeWidth: 6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Desenhos dos 10 logos (caixa 100×100, traço branco). */
const GLYPHS: Record<EventLogoId, ReactNode> = {
  brinde: (
    <g {...W}>
      <g transform="rotate(-16 36 62)">
        <path d="M24 18h24l-3 24a9 9 0 0 1-18 0z" />
        <path d="M36 51v22M28 76h16" />
      </g>
      <g transform="rotate(16 64 62)">
        <path d="M52 18h24l-3 24a9 9 0 0 1-18 0z" />
        <path d="M64 51v22M56 76h16" />
      </g>
      <path d="M50 8v8M41 12l4 5M59 12l-4 5" strokeWidth={4} />
    </g>
  ),
  bolo: (
    <g {...W}>
      <path d="M20 84V56a4 4 0 0 1 4-4h52a4 4 0 0 1 4 4v28zM14 84h72" />
      <path d="M20 66c8 8 14-6 22 0s14-6 22 0 10 4 16-2" strokeWidth={5} />
      <path d="M36 52V36M50 52V32M64 52V36" />
      <path d="M50 16c-5 5-5 9 0 12 5-3 5-7 0-12z" fill="#fff" strokeWidth={2} />
    </g>
  ),
  churrasco: (
    <g {...W}>
      <path d="M50 10c4 16 24 24 24 46a24 24 0 0 1-48 0c0-10 6-16 10-22 2 8 6 10 8 10 2-12-2-22 6-34z" />
      <path d="M50 88c-8 0-13-5-13-12 0-8 8-12 13-22 5 10 13 14 13 22 0 7-5 12-13 12z" fill="#fff" strokeWidth={2} />
    </g>
  ),
  praia: (
    <g {...W}>
      <circle cx="50" cy="38" r="16" />
      <path d="M50 8v6M20 38h6M74 38h6M29 17l4 4M71 17l-4 4" strokeWidth={5} />
      <path d="M10 66c10-8 20-8 30 0s20 8 30 0 14-6 20-2" />
      <path d="M10 84c10-8 20-8 30 0s20 8 30 0 14-6 20-2" />
    </g>
  ),
  festa: (
    <g {...W}>
      <path d="M50 12l11 23 25 3-18 17 5 25-23-12-23 12 5-25-18-17 25-3z" />
      <path d="M12 14l6 6M88 14l-6 6M10 82l7-5M90 84l-8-5" strokeWidth={5} />
      <circle cx="84" cy="48" r="3" fill="#fff" stroke="none" />
      <circle cx="16" cy="50" r="3" fill="#fff" stroke="none" />
    </g>
  ),
  trofeu: (
    <g {...W}>
      <path d="M30 14h40v22a20 20 0 0 1-40 0z" />
      <path d="M30 22H16c0 14 6 22 17 24M70 22h14c0 14-6 22-17 24" />
      <path d="M50 56v14M34 86h32M40 70h20v16H40z" />
    </g>
  ),
  bola: (
    <g {...W}>
      <circle cx="50" cy="50" r="38" />
      <path d="M50 12c-14 14-14 62 0 76M14 36c24 6 52 6 72 0M16 70c22-6 44-6 68 4" strokeWidth={5} />
    </g>
  ),
  coracao: (
    <g {...W}>
      <path d="M50 86C20 66 10 50 10 34a22 22 0 0 1 40-12 22 22 0 0 1 40 12c0 16-10 32-40 52z" />
      <path d="M26 34a12 12 0 0 1 10-10" strokeWidth={5} />
    </g>
  ),
  musica: (
    <g {...W}>
      <path d="M38 72V22l40-10v50" />
      <circle cx="28" cy="74" r="11" fill="#fff" strokeWidth={4} />
      <circle cx="68" cy="64" r="11" fill="#fff" strokeWidth={4} />
      <path d="M38 40l40-10" />
    </g>
  ),
  presente: (
    <g {...W}>
      <path d="M16 40h68v14H16zM22 54h56v32H22z" />
      <path d="M50 40v46" />
      <path d="M50 40c-4-16-24-22-24-10 0 8 14 10 24 10zM50 40c4-16 24-22 24-10 0 8-14 10-24 10z" />
    </g>
  ),
};

/** Escudo com o logo escolhido, pintado na paleta do evento. */
export function EventLogo({ logoId, themeId, size = 64, className }: { logoId: string | null | undefined; themeId: string | null | undefined; size?: number; className?: string }) {
  const theme = eventTheme(themeId);
  const glyph = GLYPHS[(logoId as EventLogoId) in GLYPHS ? (logoId as EventLogoId) : "brinde"];
  const gradient = `evg-${theme.id}`;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-hidden className={className} style={{ filter: `drop-shadow(0 6px 14px ${theme.to}99)` }}>
      <defs>
        <linearGradient id={gradient} x1="12" y1="4" x2="88" y2="97" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={theme.from} />
          <stop offset="1" stopColor={theme.to} />
        </linearGradient>
      </defs>
      <path d="M50 3 90 15v36c0 25-19 40-40 47C29 91 10 76 10 51V15z" fill={`url(#${gradient})`} stroke="#fff" strokeOpacity=".5" strokeWidth="2.5" />
      <path d="M50 10 83 20v31c0 21-16 34-33 40C33 85 17 72 17 51V20z" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1.5" />
      <path d="M50 3 90 15v14C68 40 32 40 10 29V15z" fill="#fff" fillOpacity=".14" />
      <g transform="translate(50 52) scale(.56) translate(-50 -50)">{glyph}</g>
    </svg>
  );
}
