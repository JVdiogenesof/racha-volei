"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUp,
  BadgeCheck,
  ChevronLeft,
  Coins,
  Crown,
  Flame,
  ListChecks,
  Medal,
  Pause,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Trophy,
  Zap,
} from "lucide-react";

/**
 * Apresentação da plataforma antes do login: o que o VPA oferece, em telas
 * curtas no estilo stories, cada uma com uma "mini tela" animada do app.
 * Números conferidos no banco em 03/12/2026 (sempre com "+", só crescem).
 */

type Slide = {
  kicker: string;
  title: string;
  text: string;
  visual: ReactNode;
};

const SLIDE_MS = 7000;

function Glass({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`plt-glass w-full max-w-[21rem] rounded-[1.6rem] border border-white/20 bg-[#1a0742]/70 p-3.5 shadow-[0_24px_60px_rgba(5,0,20,0.6)] backdrop-blur-xl ${className}`}>{children}</div>;
}

function Capa() {
  return (
    <div className="flex flex-col items-center">
      <div className="plt-logo relative">
        <div aria-hidden className="plt-halo absolute -inset-10 rounded-full bg-[radial-gradient(circle,rgba(217,70,239,0.55),transparent_65%)]" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/vpa-nova-logo-v3.webp" alt="" className="relative h-40 w-auto drop-shadow-[0_10px_30px_rgba(0,0,0,0.6)]" />
      </div>
      <span className="plt-pop mt-5 flex items-center gap-1.5 rounded-full border border-amber-200/50 bg-gradient-to-r from-amber-300 to-yellow-200 px-4 py-1.5 text-[11px] font-black uppercase tracking-[0.18em] text-[#3a2300] shadow-[0_0_24px_rgba(251,191,36,0.55)]" style={{ animationDelay: ".7s" }}>
        <Crown className="h-3.5 w-3.5" strokeWidth={2.75} /> Pioneiro em Fortaleza
      </span>
    </div>
  );
}

const LISTA = [
  { n: "Ana", c: "from-pink-400 to-fuchsia-600" },
  { n: "Bruno", c: "from-sky-400 to-indigo-600" },
  { n: "Carla", c: "from-amber-300 to-orange-500" },
  { n: "Diego", c: "from-emerald-300 to-teal-600" },
];
function ListaVisual() {
  return (
    <Glass>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-white/85"><ListChecks className="h-4 w-4 text-fuchsia-300" /> Lista do domingo</span>
        <span className="rounded-full bg-sky-400/20 px-2 py-0.5 text-[10px] font-black uppercase text-sky-200">Lote 1 aberto</span>
      </div>
      <div className="mt-3 space-y-1.5">
        {LISTA.map((p, i) => (
          <div key={p.n} className="plt-row flex items-center gap-2.5 rounded-xl bg-white/[0.07] px-2.5 py-2" style={{ animationDelay: `${0.5 + i * 0.45}s` }}>
            <span className={`flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br ${p.c} text-[11px] font-black`}>{p.n[0]}</span>
            <span className="flex-1 text-sm font-bold">{i + 1}º {p.n}</span>
            <BadgeCheck className="h-4.5 w-4.5 text-emerald-300" />
          </div>
        ))}
      </div>
      <p className="plt-pop mt-3 text-center text-xs font-black text-emerald-300" style={{ animationDelay: "2.5s" }}>Ainda tem vaga · entre pelo app</p>
    </Glass>
  );
}

function PixVisual() {
  return (
    <Glass className="text-center">
      <div className="mx-auto flex w-fit items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-black uppercase tracking-wide text-white/80"><QrCode className="h-3.5 w-3.5" /> Pix da vaga</div>
      <p className="mt-2 text-4xl font-black tabular-nums">R$ 13,00</p>
      <div className="relative mx-auto mt-3 h-28 w-28">
        <div className="plt-qr absolute inset-0 grid grid-cols-6 gap-[3px] rounded-xl bg-white p-2">
          {Array.from({ length: 36 }, (_, i) => (
            <span key={i} className={`rounded-[2px] ${[0, 1, 2, 6, 8, 12, 13, 14, 3, 5, 11, 17, 21, 22, 23, 27, 29, 33, 34, 35, 18, 25, 30, 9].includes(i) ? "bg-[#1a0742]" : "bg-transparent"}`} />
          ))}
        </div>
        <div className="plt-paid absolute inset-0 flex items-center justify-center rounded-xl bg-emerald-400 shadow-[0_0_40px_rgba(52,211,153,0.7)]">
          <BadgeCheck className="h-16 w-16 text-white" strokeWidth={2.25} />
        </div>
      </div>
      <p className="plt-pop mt-3 text-sm font-black text-emerald-300" style={{ animationDelay: "2.6s" }}>Pago · vaga confirmada na hora</p>
      <p className="mt-1 text-[11px] font-bold text-white/55">Enquanto você paga, a vaga fica segura.</p>
    </Glass>
  );
}

const RANK = [
  { n: "Rafa", pts: 312, up: 2 },
  { n: "Lia", pts: 298, up: 0 },
  { n: "Téo", pts: 287, up: 3 },
  { n: "Malu", pts: 271, up: 1 },
];
function RankingVisual() {
  return (
    <Glass>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-white/85"><Trophy className="h-4 w-4 text-amber-300" /> Ranking da temporada</span>
        <span className="flex items-center gap-1 rounded-full bg-red-500/25 px-2 py-0.5 text-[10px] font-black uppercase text-red-200"><span className="plt-live h-1.5 w-1.5 rounded-full bg-red-400" /> Ao vivo</span>
      </div>
      <div className="mt-3 space-y-1.5">
        {RANK.map((p, i) => (
          <div key={p.n} className={`plt-row flex items-center gap-2.5 rounded-xl px-2.5 py-2 ${i === 0 ? "bg-gradient-to-r from-amber-300/30 to-amber-300/5 ring-1 ring-amber-200/40" : "bg-white/[0.07]"}`} style={{ animationDelay: `${0.4 + i * 0.35}s` }}>
            <span className={`w-6 text-center text-sm font-black ${i === 0 ? "text-amber-200" : "text-white/70"}`}>{i + 1}º</span>
            <span className="flex-1 text-sm font-bold">{p.n}</span>
            {p.up > 0 && <span className="flex items-center text-[11px] font-black text-emerald-300"><ArrowUp className="h-3 w-3" strokeWidth={3} />{p.up}</span>}
            <span className="w-12 text-right text-sm font-black tabular-nums text-fuchsia-200">{p.pts}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-center text-[11px] font-bold text-white/60">Cada vitória conta. Atualiza a cada jogo.</p>
    </Glass>
  );
}

function PerfilVisual() {
  return (
    <Glass className="overflow-hidden !p-0">
      <div className="plt-banner relative h-20 bg-[linear-gradient(120deg,#7c3aed,#db2777,#f59e0b)]">
        <Sparkles className="absolute right-3 top-3 h-5 w-5 text-white/80" />
      </div>
      <div className="relative -mt-9 px-4 pb-4">
        <div className="flex items-end gap-3">
          <span className="flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full border-4 border-[#1a0742] bg-gradient-to-br from-violet-400 to-fuchsia-600 text-2xl font-black">JV</span>
          <div className="pb-1">
            <p className="text-lg font-black leading-tight">Seu nome aqui</p>
            <span className="plt-pop mt-1 inline-block rounded-full border border-violet-200/60 bg-violet-600 px-2.5 py-0.5 text-[11px] font-black" style={{ animationDelay: ".6s" }}>NV 5 · Craque</span>
          </div>
        </div>
        <div className="mt-3">
          <div className="flex justify-between text-[10px] font-bold text-white/60"><span>XP</span><span>1.240 / 1.500</span></div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10"><div className="plt-xp h-full rounded-full bg-gradient-to-r from-fuchsia-400 to-violet-300" /></div>
        </div>
        <div className="mt-3 flex gap-2">
          {[{ I: Medal, c: "from-amber-300 to-orange-500" }, { I: Flame, c: "from-rose-400 to-red-600" }, { I: Star, c: "from-sky-300 to-indigo-600" }, { I: ShieldCheck, c: "from-emerald-300 to-teal-600" }].map(({ I, c }, i) => (
            <span key={i} className={`plt-medal flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br ${c} shadow-[0_4px_14px_rgba(0,0,0,0.4)] ring-2 ring-white/70`} style={{ animationDelay: `${1 + i * 0.25}s` }}>
              <I className="h-5 w-5 text-white" strokeWidth={2.5} />
            </span>
          ))}
        </div>
      </div>
    </Glass>
  );
}

function TorneioVisual() {
  return (
    <div className="flex w-full max-w-[21rem] flex-col gap-2.5">
      <div className="plt-row relative overflow-hidden rounded-[1.4rem] border border-amber-200/40 bg-gradient-to-br from-amber-400/35 via-amber-600/20 to-[#1a0742]/80 p-4 backdrop-blur-xl" style={{ animationDelay: ".3s" }}>
        <Trophy className="plt-float absolute -right-2 -top-1 h-24 w-24 text-amber-300/35" />
        <p className="text-[11px] font-black uppercase tracking-[0.2em] text-amber-200">Copa VPA</p>
        <p className="mt-1 text-2xl font-black">Mata-mata valendo taça</p>
        <p className="mt-1 text-xs font-bold text-white/70">Classificatórias, final e prêmio em Moedas VPA.</p>
      </div>
      <div className="plt-row relative overflow-hidden rounded-[1.4rem] border border-fuchsia-300/40 bg-gradient-to-br from-fuchsia-500/35 via-violet-700/25 to-[#1a0742]/80 p-4 backdrop-blur-xl" style={{ animationDelay: ".75s" }}>
        <Zap className="plt-float absolute -right-1 top-1 h-20 w-20 text-fuchsia-300/35" style={{ animationDelay: "1s" }} />
        <p className="text-[11px] font-black uppercase tracking-[0.2em] text-fuchsia-200">Liga VPA</p>
        <p className="mt-1 text-2xl font-black">Rachas especiais</p>
        <p className="mt-1 text-xs font-bold text-white/70">Chaveamento, placar ao vivo e bônus de ranking.</p>
      </div>
    </div>
  );
}

function LojaVisual() {
  return (
    <Glass>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-white/85"><ShoppingBag className="h-4 w-4 text-fuchsia-300" /> Loja VPA</span>
        <span className="plt-pop flex items-center gap-1 rounded-full bg-amber-300/20 px-2.5 py-0.5 text-xs font-black text-amber-200" style={{ animationDelay: ".4s" }}><Coins className="h-3.5 w-3.5" /> 340</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {[
          { t: "Racha grátis", p: 200, c: "from-emerald-400/40 to-teal-700/30", I: Zap },
          { t: "Bônus de ranking", p: 75, c: "from-fuchsia-400/40 to-violet-700/30", I: ArrowUp },
          { t: "Banner do perfil", p: 120, c: "from-sky-400/40 to-indigo-700/30", I: Sparkles },
          { t: "Missões semanais", p: 10, c: "from-amber-300/40 to-orange-700/30", I: Star },
        ].map(({ t, p, c, I }, i) => (
          <div key={t} className={`plt-row rounded-xl bg-gradient-to-br ${c} p-2.5 ring-1 ring-white/15`} style={{ animationDelay: `${0.6 + i * 0.3}s` }}>
            <I className="h-5 w-5 text-white" strokeWidth={2.5} />
            <p className="mt-1.5 text-[12px] font-black leading-tight">{t}</p>
            <p className="mt-1 flex items-center gap-1 text-[11px] font-black text-amber-200"><Coins className="h-3 w-3" />{i === 3 ? `+${p}` : p}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-center text-[11px] font-bold text-white/60">Jogue, cumpra missões e ganhe Moedas VPA.</p>
    </Glass>
  );
}

function CountUp({ to, delay, from = 0 }: { to: number; delay: number; from?: number }) {
  const [value, setValue] = useState(from);
  useEffect(() => {
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 1400));
      setValue(Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, delay, from]);
  return <>{value}</>;
}

const NUMEROS = [
  { to: 70, label: "membros", plus: true },
  { to: 80, label: "jogadores no ranking", plus: true },
  { to: 230, label: "Pix automáticos", plus: true },
  { to: 2024, label: "racha desde", plus: false },
];
function NumerosVisual() {
  return (
    <div className="grid w-full max-w-[21rem] grid-cols-2 gap-2.5">
      {NUMEROS.map((n, i) => (
        <div key={n.label} className="plt-row rounded-[1.3rem] border border-white/20 bg-[#1a0742]/70 px-3 py-4 text-center backdrop-blur-xl" style={{ animationDelay: `${0.2 + i * 0.2}s` }}>
          <p className="apr-neon text-4xl font-black tabular-nums">{n.plus ? "+" : ""}<CountUp to={n.to} from={n.plus ? 0 : 2000} delay={300 + i * 200} /></p>
          <p className="mt-1 text-[11px] font-black uppercase leading-tight tracking-wide text-white/80">{n.label}</p>
        </div>
      ))}
    </div>
  );
}

export const PLATAFORMA_SLIDES: Slide[] = [
  { kicker: "Fortaleza · desde 2024", title: "Vôlei Por Amor", text: "O primeiro racha de Fortaleza a criar uma plataforma própria e completa.", visual: <Capa /> },
  { kicker: "Lista automática", title: "Sua vaga em um toque", text: "A lista abre sozinha no horário, em lotes, com vagas guardadas para levantadores e novatos.", visual: <ListaVisual /> },
  { kicker: "Pix automático", title: "Pagou, confirmou", text: "O Pix é gerado no app e a vaga é confirmada na hora. Sem print, sem conferência manual.", visual: <PixVisual /> },
  { kicker: "Ranking ao vivo", title: "Cada jogo conta", text: "Vitórias, placares e destaques entram no ranking da temporada, atualizado em tempo real.", visual: <RankingVisual /> },
  { kicker: "Perfil personalizado", title: "Do seu jeito", text: "Foto, banner, nível, XP e medalhas que você conquista jogando.", visual: <PerfilVisual /> },
  { kicker: "Torneios", title: "Copa e Liga VPA", text: "Competições próprias com chaveamento, placar ao vivo e premiação.", visual: <TorneioVisual /> },
  { kicker: "Loja interna", title: "Moedas VPA", text: "Troque suas moedas por racha grátis, bônus e itens para o seu perfil.", visual: <LojaVisual /> },
  { kicker: "Feito em Fortaleza", title: "Isso é o VPA", text: "Um racha que virou plataforma. Entre e faça parte.", visual: <NumerosVisual /> },
];

export function ApresentacaoPlataforma({ onFinish, finishLabel = "Entrar no VPA" }: { onFinish: () => void; finishLabel?: string }) {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const [ready, setReady] = useState(false);
  const pressedAt = useRef(0);
  const last = index === PLATAFORMA_SLIDES.length - 1;
  const slide = PLATAFORMA_SLIDES[index];

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- marca que o navegador assumiu a tela
    setReady(true);
  }, []);

  const next = useCallback(() => setIndex((value) => Math.min(value + 1, PLATAFORMA_SLIDES.length - 1)), []);
  const previous = useCallback(() => setIndex((value) => Math.max(value - 1, 0)), []);

  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, []);

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") next();
      if (event.key === "ArrowLeft") previous();
      if (event.key === "Escape") onFinish();
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [next, previous, onFinish]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Conheça a plataforma do Vôlei Por Amor" className={`apr plt fixed inset-0 z-[80] overflow-hidden bg-[#0b0320] text-white ${held ? "apr-held" : ""}`}>
      {/* Fundo liso: só um degradê roxo parado, sem fotos. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_70%_at_50%_30%,#2a0f6b_0%,#14063a_55%,#0b0320_100%)]" />

      <div className="absolute inset-0 grid select-none grid-cols-[1fr_2fr] [-webkit-touch-callout:none]" onPointerDown={(event) => { pressedAt.current = event.timeStamp; setHeld(true); }} onPointerUp={() => setHeld(false)} onPointerCancel={() => setHeld(false)} onPointerLeave={() => setHeld(false)}>
        <button type="button" tabIndex={-1} aria-hidden onClick={(event) => { if (event.timeStamp - pressedAt.current < 350) previous(); }} />
        <button type="button" tabIndex={-1} aria-hidden onClick={(event) => { if (event.timeStamp - pressedAt.current < 350) next(); }} />
      </div>

      <div className="pointer-events-none relative mx-auto flex h-full w-full max-w-xl flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(0.9rem,env(safe-area-inset-top))]">
        <div className="flex gap-1.5">
          {PLATAFORMA_SLIDES.map((_, position) => (
            <span key={position} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
              <span
                key={position === index ? `ativo-${index}` : "parado"}
                className={`block h-full rounded-full bg-gradient-to-r from-[#ff7ae8] to-[#c084fc] ${position < index ? "w-full" : position > index || !ready ? "w-0" : "apr-progress"}`}
                style={position === index ? { animationDuration: `${SLIDE_MS}ms` } : undefined}
                onAnimationEnd={position === index && !last ? next : undefined}
              />
            </span>
          ))}
        </div>
        <div className="mt-2.5 flex items-center justify-between">
          <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.28em] text-white/80">
            {index > 0 && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/vpa-nova-logo-v3.webp" alt="" className="h-8 w-auto" />
            )}
            Plataforma VPA
          </span>
          <div className="flex items-center gap-2">
            {held && <Pause aria-label="Pausado" className="h-4 w-4 text-white/80" />}
            <button type="button" onClick={onFinish} className="pointer-events-auto min-h-10 rounded-full border border-white/25 bg-black/35 px-4 text-xs font-bold text-white backdrop-blur">Pular</button>
          </div>
        </div>

        <div key={`v-${index}`} className="plt-stage flex flex-1 items-center justify-center py-3">
          {slide.visual}
        </div>

        <div aria-live="polite">
          <div key={index} className="apr-caption">
            <p className="apr-kicker text-[12px] font-black uppercase tracking-[0.28em]">{slide.kicker}</p>
            <h2 className="apr-neon mt-1.5 text-balance text-[2.1rem] font-black uppercase leading-[1.02] tracking-tight sm:text-5xl">{slide.title}</h2>
            <p className="apr-text mt-2.5 text-balance text-[1rem] font-bold leading-snug sm:text-xl">{slide.text}</p>
          </div>

          <div className="mt-4 flex min-h-12 items-center gap-2">
            {index > 0 && (
              <button type="button" onClick={previous} aria-label="Voltar" className="pointer-events-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 backdrop-blur">
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            <button type="button" onClick={last ? onFinish : next} className={`pointer-events-auto flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-black uppercase tracking-wide ${last ? "liga-neon" : "border border-white/25 bg-white/10 backdrop-blur"}`}>
              {last ? finishLabel : "Próximo"} <ArrowRight className="h-4 w-4" strokeWidth={2.75} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
