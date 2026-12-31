"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, ChevronLeft, Pause } from "lucide-react";

type Slide = {
  photo: string;
  /** De onde a "câmera" sai e aonde chega (posição horizontal da foto). */
  pan: [string, string];
  kicker: string;
  title: string;
  text: string;
};

// Textos conferidos com o regulamento e com o cadastro: quem acabou de se
// cadastrar não entra direto na lista; a organização chama.
export const APRESENTACAO_SLIDES: Slide[] = [
  { photo: "galera", pan: ["18%", "82%"], kicker: "Seja bem-vindo", title: "Vôlei Por Amor", text: "O melhor racha de vôlei de Fortaleza." },
  { photo: "time-1", pan: ["85%", "15%"], kicker: "Nosso jeito", title: "Resenha com respeito", text: "Aqui o respeito, a diversão e a boa convivência valem para todo mundo." },
  { photo: "time-2", pan: ["15%", "85%"], kicker: "Como você entra", title: "Primeiro, se cadastre", text: "Depois você já conhece o app. A organização chama você para um racha ou libera seu acesso de membro." },
  { photo: "time-3", pan: ["85%", "15%"], kicker: "Como funciona", title: "Lista direto no app", text: "Nos rachas do fim de semana, quem está na lista paga o Pix pelo site, e a vaga é confirmada na hora." },
  { photo: "time-4", pan: ["15%", "85%"], kicker: "Dia de jogo", title: "Times equilibrados", text: "O app ajuda a montar os times, guarda os placares e registra o destaque do dia. No Índice VPA, cada racha conta." },
  { photo: "galera", pan: ["82%", "18%"], kicker: "Vem com a gente", title: "É a nossa resenha", text: "Mais que um jogo: um grupo que joga por amor." },
];

const SLIDE_MS = 6500;

const src = (photo: string, background = false) => `/apresentacao/${photo}${background ? "-fundo" : ""}.webp`;

/**
 * Apresentação do racha em tela cheia: fotos ao fundo em carrossel, com
 * movimento e troca suave, e legendas em rosa-roxo neon por cima.
 */
export function Apresentacao({ finishLabel, onFinish }: { finishLabel: string; onFinish: () => void }) {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const last = index === APRESENTACAO_SLIDES.length - 1;
  const pressedAt = useRef(0);
  // O tempo só começa a contar com a tela pronta: em internet lenta a barra
  // terminaria antes do carregamento e o carrossel ficaria parado.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- marca que o navegador assumiu a tela
    setReady(true);
  }, []);
  const slide = APRESENTACAO_SLIDES[index];

  const next = useCallback(() => setIndex((value) => Math.min(value + 1, APRESENTACAO_SLIDES.length - 1)), []);
  const previous = useCallback(() => setIndex((value) => Math.max(value - 1, 0)), []);

  // Trava a rolagem da página de trás enquanto a apresentação está aberta.
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, []);

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") next();
      if (event.key === "ArrowLeft") previous();
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [next, previous]);

  // A próxima foto já vem baixada, para a troca não piscar.
  useEffect(() => {
    const upcoming = APRESENTACAO_SLIDES[index + 1];
    if (upcoming) new window.Image().src = src(upcoming.photo);
  }, [index]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Conheça o Vôlei Por Amor" className={`apr fixed inset-0 z-[80] overflow-hidden bg-[#0b0320] text-white ${held ? "apr-held" : ""}`}>
      {APRESENTACAO_SLIDES.map((item, position) => {
        // Só as fotos vizinhas ficam montadas.
        if (Math.abs(position - index) > 1) return null;
        const active = position === index;
        return (
          <div key={position} aria-hidden className={`apr-layer absolute inset-0 ${active ? "apr-layer-on" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src(item.photo, true)} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover blur-2xl brightness-[0.45] saturate-150" />
            <div className="apr-frame absolute inset-x-0 top-[9svh] h-[58svh] lg:inset-0 lg:h-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src(item.photo)} alt="" className="apr-photo h-full w-full object-cover" style={{ "--de": item.pan[0], "--para": item.pan[1] } as CSSProperties} />
            </div>
          </div>
        );
      })}

      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(11,3,32,0.75)_0%,rgba(11,3,32,0)_16%,rgba(11,3,32,0)_46%,rgba(11,3,32,0.78)_68%,rgba(11,3,32,0.97)_100%)]" />

      {/* Toque: esquerda volta, direita avança; segurar pausa. */}
      <div className="absolute inset-0 grid select-none grid-cols-[1fr_2fr] [-webkit-touch-callout:none]" onPointerDown={(event) => { pressedAt.current = event.timeStamp; setHeld(true); }} onPointerUp={() => setHeld(false)} onPointerCancel={() => setHeld(false)} onPointerLeave={() => setHeld(false)}>
        {/* Quem segurou para pausar não pula de foto ao soltar. */}
        <button type="button" tabIndex={-1} aria-hidden onClick={(event) => { if (event.timeStamp - pressedAt.current < 350) previous(); }} />
        <button type="button" tabIndex={-1} aria-hidden onClick={(event) => { if (event.timeStamp - pressedAt.current < 350) next(); }} />
      </div>

      <div className="pointer-events-none relative mx-auto flex h-full w-full max-w-xl flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(0.9rem,env(safe-area-inset-top))]">
        <div className="flex gap-1.5">
          {APRESENTACAO_SLIDES.map((_, position) => (
            <span key={position} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
              <span
                key={position === index ? `ativo-${index}` : "parado"}
                className={`block h-full rounded-full bg-gradient-to-r from-[#ff7ae8] to-[#c084fc] ${position < index ? "w-full" : position > index || !ready ? "w-0" : "apr-progress"}`}
                style={position === index ? { animationDuration: `${SLIDE_MS}ms` } : undefined}
                // A barra cheia é o relógio: quando termina, passa para a próxima.
                onAnimationEnd={position === index && !last ? next : undefined}
              />
            </span>
          ))}
        </div>
        <div className="mt-2.5 flex items-center justify-between">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/vpa-nova-logo-v3.webp" alt="Vôlei Por Amor" className="h-10 w-auto drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]" />
          <div className="flex items-center gap-2">
            {held && <Pause aria-label="Pausado" className="h-4 w-4 text-white/80" />}
            <button type="button" onClick={onFinish} className="pointer-events-auto min-h-10 rounded-full border border-white/25 bg-black/35 px-4 text-xs font-bold text-white backdrop-blur">Pular</button>
          </div>
        </div>

        <div aria-live="polite" className="mt-auto">
          <div key={index} className="apr-caption">
            <p className="apr-kicker text-[12px] font-black uppercase tracking-[0.28em]">{slide.kicker}</p>
            <h2 className="apr-neon mt-2 text-balance text-[2.35rem] font-black uppercase leading-[1.02] tracking-tight sm:text-5xl">{slide.title}</h2>
            <p className="apr-text mt-3 text-balance text-[1.05rem] font-bold leading-snug sm:text-xl">{slide.text}</p>
          </div>

          <div className="mt-5 flex min-h-12 items-center gap-2">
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
