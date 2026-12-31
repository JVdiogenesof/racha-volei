"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CHRISTMAS_CLOSED_EVENT } from "@/lib/christmas";
import { Share2, Sparkles, X } from "lucide-react";
import { markYearRecapSeen } from "@/app/(app)/retrospectiva/actions";
import { shareImageOrSave } from "@/lib/clientImageShare";
import { dayMonth, firstName, YEAR_RECAP_YEAR, type YearRecapData } from "@/lib/yearRecap";

/* Retrospectiva pessoal no estilo do vídeo: fundo escuro com luzes roxo/limão, granulado, toque para passar. */

const LIME = "#bef264";
const LILAC = "#b9a6ff";
const SLIDE_MS = 6500;

const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

const CSS = `
@keyframes yr-up { from { opacity: 0; transform: translateY(28px) } to { opacity: 1; transform: none } }
@keyframes yr-pop { 0% { opacity: 0; transform: scale(.6) } 70% { transform: scale(1.06) } 100% { opacity: 1; transform: scale(1) } }
@keyframes yr-float { 0%,100% { transform: translate(0,0) rotate(var(--r)) scale(1) } 50% { transform: translate(8px,-14px) rotate(calc(var(--r) + 5deg)) scale(1.05) } }
@keyframes yr-bar { from { transform: scaleX(0) } to { transform: scaleX(1) } }
@keyframes yr-twinkle { 0%,100% { opacity: .35; transform: scale(.8) rotate(0) } 50% { opacity: 1; transform: scale(1.1) rotate(20deg) } }
.yr-up { opacity: 0; animation: yr-up .7s cubic-bezier(.2,.8,.2,1) forwards }
.yr-pop { opacity: 0; animation: yr-pop .6s cubic-bezier(.2,.8,.2,1) forwards }
@media (prefers-reduced-motion: reduce) { .yr-up, .yr-pop { animation-duration: .01s } .yr-glow { animation: none !important } }
`;

// Mesmas luzes do vídeo (centro x/y e tamanho num quadro de 1080x1920, giro em graus).
const GLOWS: Record<string, [number, number, number, number, number][]> = {
  chamas: [[40, 1800, 360, 1000, -24], [330, 1790, 330, 960, -28], [600, 1800, 290, 860, -33], [840, 1790, 250, 760, -38], [1060, 1760, 220, 640, -44], [210, 40, 260, 700, 28]],
  cantos: [[80, 80, 420, 1100, 48], [330, -60, 300, 900, 56], [1010, 1860, 420, 1150, 46], [770, 1990, 300, 900, 56]],
  leque: [[150, 1000, 260, 1150, -62], [260, 660, 250, 1100, -38], [540, 480, 240, 760, 0], [820, 660, 250, 1100, 38], [930, 1000, 260, 1150, 62]],
  topo: [[-40, 150, 330, 900, 34], [300, -260, 300, 700, 24], [620, -290, 280, 680, 8], [1120, 180, 300, 860, -28], [1080, 1860, 260, 620, -40]],
};
const FIRE = "radial-gradient(closest-side, #7d9a2c 0%, #a9d94f 26%, #cfe6c0 42%, #b9a6ff 56%, #5a30d6 78%, rgba(90,48,214,0) 100%)";

function Backdrop({ kind }: { kind: keyof typeof GLOWS }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" style={{ background: "#17131f" }}>
      {GLOWS[kind]!.map(([x, y, w, h, r], i) => (
        <div
          key={`${kind}-${i}`}
          className="yr-glow absolute"
          style={{
            left: `${(x / 1080) * 100}%`,
            top: `${(y / 1920) * 100}%`,
            width: `${(w / 1920) * 100}vh`,
            height: `${(h / 1920) * 100}vh`,
            marginLeft: `-${(w / 3840) * 100}vh`,
            marginTop: `-${(h / 3840) * 100}vh`,
            background: FIRE,
            filter: "blur(5px)",
            ["--r" as string]: `${r}deg`,
            transform: `rotate(${r}deg)`,
            animation: `yr-float ${8 + i * 1.5}s ease-in-out ${i * -1.3}s infinite`,
          }}
        />
      ))}
      <div className="absolute inset-0" style={{ backgroundImage: GRAIN, opacity: 0.22, mixBlendMode: "overlay" }} />
    </div>
  );
}

function Star({ x, y, size, delay = 0 }: { x: string; y: string; size: number; delay?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 100 100" width={size} height={size} className="pointer-events-none absolute" style={{ left: x, top: y, animation: `yr-twinkle 2.6s ease-in-out ${delay}s infinite` }}>
      <defs>
        <linearGradient id="yr-star" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset=".5" stopColor={LILAC} />
          <stop offset=".65" stopColor={LIME} />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
      </defs>
      <path d="M50 0C53 36 64 47 100 50C64 53 53 64 50 100C47 64 36 53 0 50C36 47 47 36 50 0Z" fill="url(#yr-star)" />
    </svg>
  );
}

function Face({ src, name, size, ring = true }: { src: string | null; name: string; size: number; ring?: boolean }) {
  return (
    <div className="shrink-0 rounded-full" style={{ width: size, height: size, padding: ring ? 4 : 0, background: ring ? "linear-gradient(145deg,#fff,#8a8397 40%,#e8e4f2 60%,#6d6679)" : undefined }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full rounded-full object-cover" referrerPolicy="no-referrer" />
      ) : (
        <div className="flex h-full w-full items-center justify-center rounded-full bg-[#5a30d6] font-black text-white" style={{ fontSize: size * 0.42 }}>
          {name.trim()[0]?.toUpperCase()}
        </div>
      )}
    </div>
  );
}

const Up = ({ d = 0, className = "", children }: { d?: number; className?: string; children: ReactNode }) => (
  <div className={`yr-up ${className}`} style={{ animationDelay: `${d}s` }}>
    {children}
  </div>
);
const Big = ({ children, color = LIME, size = "text-[7.5rem]" }: { children: ReactNode; color?: string; size?: string }) => (
  <div className={`font-black leading-[0.9] tracking-[-0.05em] ${size}`} style={{ color }}>
    {children}
  </div>
);
const Title = ({ children, color = LILAC }: { children: ReactNode; color?: string }) => (
  <h2 className="text-[2.1rem] font-black leading-[1.02] tracking-[-0.03em]" style={{ color }}>
    {children}
  </h2>
);

type Slide = { key: string; bg: keyof typeof GLOWS; body: ReactNode };

function buildSlides(d: YearRecapData, share: ReactNode): Slide[] {
  const name = firstName(d.nome);
  const slides: Slide[] = [];
  slides.push({
    key: "abre",
    bg: "chamas",
    body: (
      <div className="flex h-full flex-col items-center justify-center text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-vpa-v3.webp" alt="Vôlei Por Amor" className="yr-pop h-32 w-auto drop-shadow-[0_10px_30px_rgba(124,58,237,.6)]" />
        <Up d={0.35} className="mt-8">
          <Title>Sua retrospectiva</Title>
        </Up>
        <Up d={0.5}>
          <Big size="text-[6.5rem]">{YEAR_RECAP_YEAR}</Big>
        </Up>
        <Up d={0.8} className="mt-6 text-xl font-bold text-white">
          {name}, bora ver o seu ano no VPA?
        </Up>
        <Star x="12%" y="22%" size={44} />
        <Star x="80%" y="30%" size={30} delay={0.8} />
        <Star x="78%" y="66%" size={52} delay={0.4} />
      </div>
    ),
  });
  slides.push({
    key: "rachas",
    bg: "cantos",
    body: (
      <div className="flex h-full flex-col justify-center">
        <Up><Title>Você jogou</Title></Up>
        <Up d={0.2}><Big size="text-[10rem]">{d.rachas}</Big></Up>
        <Up d={0.35}><div className="text-3xl font-black text-white">dos {d.totalRachas} rachas do ano</div></Up>
        {d.estreia && (
          <Up d={0.7} className="mt-8 text-lg font-bold text-white/85">
            {d.estreia === "2026-09-13" ? "Desde o primeiro racha no app, em 13 de setembro." : `Sua estreia foi em ${dayMonth(d.estreia)}.`}
          </Up>
        )}
      </div>
    ),
  });
  slides.push({
    key: "jogos",
    bg: "topo",
    body: (
      <div className="flex h-full flex-col justify-center">
        <Up><Title>Foram</Title></Up>
        <Up d={0.2}><Big size="text-[9rem]">{d.jogos}</Big></Up>
        <Up d={0.35}><div className="text-3xl font-black text-white">jogos em quadra</div></Up>
        <div className="mt-10 grid grid-cols-2 gap-3">
          <Up d={0.6} className="rounded-3xl bg-black/45 p-4">
            <div className="text-xs font-black uppercase tracking-wider text-white/70">Vitórias</div>
            <div className="text-5xl font-black" style={{ color: LILAC }}>{d.vitorias}</div>
          </Up>
          {d.aproveitamento != null && (
            <Up d={0.75} className="rounded-3xl bg-black/45 p-4">
              <div className="text-xs font-black uppercase tracking-wider text-white/70">Aproveitamento</div>
              <div className="whitespace-nowrap text-4xl font-black" style={{ color: LILAC }}>{String(d.aproveitamento).replace(".", ",")}%</div>
            </Up>
          )}
        </div>
      </div>
    ),
  });
  if (d.parceiro) {
    const p = d.parceiro;
    slides.push({
      key: "parceiro",
      bg: "cantos",
      body: (
        <div className="flex h-full flex-col items-center justify-center text-center">
          <Up><Title>Seu parceiro de quadra</Title></Up>
          <div className="yr-pop mt-8" style={{ animationDelay: ".25s" }}><Face src={p.foto} name={p.nome} size={200} /></div>
          <Up d={0.5} className="mt-5"><Big size="text-5xl" color="#fff">{p.nome}</Big></Up>
          <Up d={0.7} className="mt-3 text-xl font-bold text-white/85">{p.jogos} jogos no mesmo time<br />{p.vitorias} vitórias juntos</Up>
          {d.duplaVitorias && (
            <Up d={1.1} className="mt-8 flex items-center gap-3 rounded-3xl bg-black/50 px-4 py-3 text-left">
              <Face src={d.duplaVitorias.foto} name={d.duplaVitorias.nome} size={56} ring={false} />
              <div>
                <div className="text-xs font-black uppercase tracking-wider" style={{ color: LIME }}>Com quem mais venceu</div>
                <div className="text-lg font-black text-white">{d.duplaVitorias.nome} · {d.duplaVitorias.vitorias} vitórias</div>
              </div>
            </Up>
          )}
        </div>
      ),
    });
  }
  if (d.rival) {
    const r = d.rival;
    const verdict = r.minhas > r.dele ? "Você levou a melhor." : r.minhas < r.dele ? `${firstName(r.nome)} levou a melhor. Ano que vem tem revanche.` : "Empate. Ano que vem decide.";
    slides.push({
      key: "rival",
      bg: "cantos",
      body: (
        <div className="flex h-full flex-col justify-center text-center">
          <Up><Title>Seu maior rival</Title></Up>
          <Up d={0.15} className="mt-2 text-lg font-bold text-white/85">{r.jogos} jogos frente a frente</Up>
          <div className="mt-8 flex items-start justify-center gap-4">
            {[{ n: name, f: d.foto, v: r.minhas, c: LILAC }, { n: firstName(r.nome), f: r.foto, v: r.dele, c: LIME }].map((x, i) => (
              <div key={i} className="yr-pop flex w-36 flex-col items-center" style={{ animationDelay: `${0.3 + i * 0.2}s` }}>
                <Face src={x.f} name={x.n} size={130} />
                <div className="mt-3 w-full truncate text-xl font-black text-white">{x.n}</div>
                <Big size="text-[5.5rem]" color={x.c}>{x.v}</Big>
                <div className="text-sm font-bold text-white/70">vitórias</div>
              </div>
            ))}
          </div>
          <Up d={1} className="mt-8 text-xl font-black text-white">{verdict}</Up>
        </div>
      ),
    });
  }
  if (d.ranking) {
    const rk = d.ranking;
    slides.push({
      key: "ranking",
      bg: "topo",
      body: (
        <div className="flex h-full flex-col justify-center">
          <Up><Title>Sua caminhada no ranking</Title></Up>
          <div className="mt-8 space-y-3">
            <Up d={0.3} className="flex items-baseline justify-between rounded-3xl bg-black/45 px-5 py-4">
              <span className="text-lg font-bold text-white/85">Primeira posição</span>
              <span className="text-5xl font-black text-white">{rk.primeira}º</span>
            </Up>
            <Up d={0.55} className="flex items-baseline justify-between rounded-3xl bg-black/45 px-5 py-4">
              <span className="text-lg font-bold text-white/85">Melhor posição</span>
              <span className="text-6xl font-black" style={{ color: LIME }}>{rk.melhor}º</span>
            </Up>
            {rk.agora != null && (
              <Up d={0.8} className="flex items-baseline justify-between rounded-3xl bg-black/45 px-5 py-4">
                <span className="text-lg font-bold text-white/85">Hoje</span>
                <span className="text-5xl font-black" style={{ color: LILAC }}>{rk.agora}º</span>
              </Up>
            )}
          </div>
          {d.indiceAno && (
            <Up d={1.1} className="mt-6 text-lg font-bold text-white/85">
              No Índice do ano inteiro, você fechou em <b className="text-white">{d.indiceAno.posicao}º</b> de {d.indiceAno.total}, com {String(d.indiceAno.valor).replace(".", ",")}.
            </Up>
          )}
        </div>
      ),
    });
  }
  const feitos = [
    d.finais ? { n: d.finais, t: d.finais === 1 ? "final vencida" : "finais vencidas" } : null,
    d.destaques ? { n: d.destaques, t: d.destaques === 1 ? "vez destaque do racha" : "vezes destaque do racha" } : null,
    d.levantou ? { n: d.levantou, t: d.levantou === 1 ? "racha como levantador" : "rachas como levantador" } : null,
  ].filter(Boolean) as { n: number; t: string }[];
  if (feitos.length) {
    slides.push({
      key: "feitos",
      bg: "chamas",
      body: (
        <div className="flex h-full flex-col justify-center">
          <Up><Title>E ainda teve</Title></Up>
          <div className="mt-8 space-y-4">
            {feitos.map((f, i) => (
              <Up key={f.t} d={0.3 + i * 0.25} className="flex items-center gap-4">
                <Big size="text-[5.5rem]" color={i % 2 ? LILAC : LIME}>{f.n}</Big>
                <span className="text-2xl font-black leading-tight text-white">{f.t}</span>
              </Up>
            ))}
          </div>
        </div>
      ),
    });
  }
  if (d.numero1) {
    slides.push({
      key: "numero1",
      bg: "chamas",
      body: (
        <div className="flex h-full flex-col items-center justify-center text-center">
          <Up><Title>Seu destaque no grupo</Title></Up>
          <div className="yr-pop mt-6" style={{ animationDelay: ".3s" }}>
            <Big size="text-[9rem]">Nº {d.numero1.posicao}</Big>
          </div>
          <Up d={0.7} className="mt-2 text-3xl font-black text-white">do VPA {d.numero1.categoria}</Up>
          <Up d={1} className="mt-6 text-lg font-bold text-white/80">Entre {d.grupo.atletas} atletas que jogaram em {YEAR_RECAP_YEAR}.</Up>
          <Star x="10%" y="20%" size={40} />
          <Star x="82%" y="72%" size={48} delay={0.6} />
        </div>
      ),
    });
  }
  if (d.premios.length) {
    slides.push({
      key: "premios",
      bg: "cantos",
      body: (
        <div className="flex h-full flex-col justify-center">
          <Up><Title color={LIME}>Seus prêmios do ano</Title></Up>
          <div className="mt-8 space-y-3">
            {d.premios.map((p, i) => (
              <Up key={p} d={0.3 + i * 0.2} className="flex items-center gap-3 rounded-3xl bg-black/50 px-4 py-4">
                <Sparkles className="h-7 w-7 shrink-0" style={{ color: LIME }} />
                <span className="text-xl font-black text-white">{p}</span>
              </Up>
            ))}
          </div>
          <Star x="84%" y="14%" size={44} />
        </div>
      ),
    });
  }
  slides.push({
    key: "resumo",
    bg: "topo",
    body: (
      <div className="flex h-full flex-col justify-center">
        <div className="yr-pop relative mx-auto w-full max-w-[22rem]" style={{ animationDelay: ".1s" }}>
          <div className="absolute -right-3 top-0 flex h-full w-12 justify-center rounded-3xl pt-5" style={{ background: `linear-gradient(180deg,#8f6bff,${LILAC} 55%,${LIME})` }}>
            <span className="whitespace-nowrap text-sm font-black italic text-[#0d0a13]" style={{ writingMode: "vertical-rl" }}>RETROSPECTIVA {YEAR_RECAP_YEAR}</span>
          </div>
          <div className="relative mr-6 overflow-hidden bg-[#0d0a13] p-5 pr-6" style={{ borderRadius: "5.5rem 1.25rem 1.25rem 1.25rem", border: "1px solid rgba(185,166,255,.35)" }}>
            <div className="flex justify-center"><Face src={d.foto} name={d.nome} size={170} /></div>
            <div className="mt-4 text-[2.4rem] font-black uppercase leading-[0.95] tracking-[-0.03em]" style={{ color: LILAC }}>{d.nome}</div>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#b9a6ff]/40 pt-3">
              {[["Rachas", d.rachas], ["Jogos", d.jogos], ["Vitórias", d.vitorias]].map(([l, v]) => (
                <div key={l as string}>
                  <div className="text-[0.65rem] font-black uppercase text-white">{l}</div>
                  <div className="text-3xl font-black" style={{ color: LIME }}>{v}</div>
                </div>
              ))}
            </div>
            {(d.parceiro || d.rival) && (
              <div className="mt-3 space-y-1 text-sm font-bold text-white/85">
                {d.parceiro && <div>Parceiro: <b className="text-white">{d.parceiro.nome}</b></div>}
                {d.rival && <div>Rival: <b className="text-white">{d.rival.nome}</b></div>}
              </div>
            )}
          </div>
        </div>
        <Up d={0.6} className="mt-8">{share}</Up>
      </div>
    ),
  });
  return slides;
}

function Player({ data, onClose }: { data: YearRecapData; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [sharing, setSharing] = useState(false);
  const holdTimer = useRef<number | null>(null);
  const held = useRef(false);

  const share = useCallback(async () => {
    setSharing(true);
    try {
      const response = await fetch("/retrospectiva/imagem", { cache: "no-store" });
      if (!response.ok) throw new Error("imagem");
      await shareImageOrSave({ blob: await response.blob(), filename: `retrospectiva-vpa-${YEAR_RECAP_YEAR}.png`, title: `Minha Retrospectiva VPA ${YEAR_RECAP_YEAR}`, text: `Minha Retrospectiva VPA ${YEAR_RECAP_YEAR}` });
    } catch {
      alert("Não deu para gerar a imagem agora. Tente de novo em instantes.");
    } finally {
      setSharing(false);
    }
  }, []);

  const shareButton = (
    <div className="flex flex-col gap-2" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={share} disabled={sharing} className="flex items-center justify-center gap-2 rounded-2xl px-5 py-4 text-lg font-black text-[#0d0a13] disabled:opacity-60" style={{ background: LIME }}>
        <Share2 className="h-5 w-5" /> {sharing ? "Gerando a imagem…" : "Compartilhar nos stories"}
      </button>
      <button type="button" onClick={onClose} className="rounded-2xl bg-white/10 px-5 py-3 text-base font-black text-white">
        Fechar
      </button>
    </div>
  );
  const slides = useMemo(() => buildSlides(data, shareButton), [data, sharing]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = index === slides.length - 1;

  useEffect(() => {
    if (paused || last) return;
    const t = window.setTimeout(() => setIndex((i) => Math.min(i + 1, slides.length - 1)), SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [index, paused, last, slides.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setIndex((i) => Math.min(i + 1, slides.length - 1));
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, slides.length]);

  const slide = slides[index]!;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Sua Retrospectiva VPA ${YEAR_RECAP_YEAR}`}
      className="fixed inset-0 z-[90] select-none overflow-hidden text-white"
      style={{ fontFamily: "var(--font-sans, Inter), system-ui, sans-serif" }}
      onPointerDown={() => {
        held.current = false;
        holdTimer.current = window.setTimeout(() => { held.current = true; setPaused(true); }, 220);
      }}
      onPointerUp={(e) => {
        if (holdTimer.current) window.clearTimeout(holdTimer.current);
        setPaused(false);
        if (held.current) return;
        const back = e.clientX < window.innerWidth * 0.3;
        setIndex((i) => (back ? Math.max(i - 1, 0) : Math.min(i + 1, slides.length - 1)));
      }}
      onPointerCancel={() => setPaused(false)}
    >
      <style>{CSS}</style>
      <Backdrop kind={slide.bg} />
      <div className="absolute inset-x-0 top-0 z-10 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex gap-1">
          {slides.map((s, i) => (
            <div key={s.key} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
              {i < index && <div className="h-full w-full bg-white" />}
              {i === index && (
                <div
                  key={`${s.key}-${index}`}
                  className="h-full w-full origin-left bg-white"
                  style={{ animation: last ? undefined : `yr-bar ${SLIDE_MS}ms linear forwards`, animationPlayState: paused ? "paused" : "running", transform: last ? "none" : undefined }}
                />
              )}
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-[0.2em] text-white/80">Retrospectiva VPA {YEAR_RECAP_YEAR}</span>
          <button
            type="button"
            aria-label="Fechar"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={onClose}
            className="rounded-full bg-black/40 p-2"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
      <div key={slide.key} className="relative mx-auto h-full max-w-md px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-24">
        {slide.body}
      </div>
    </div>
  );
}

/** Card no Início que abre a retrospectiva (e abre sozinho na primeira vez). */
export function YearRecapLauncher({ data, autoOpen }: { data: YearRecapData; autoOpen: boolean }) {
  const [open, setOpen] = useState(false);
  const marked = useRef(false);

  const show = useCallback(() => {
    setOpen(true);
    if (!marked.current) {
      marked.current = true;
      void markYearRecapSeen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!autoOpen) return;
    // Se a mensagem de Natal estiver aberta, a retrospectiva abre logo depois que ela fechar.
    const onChristmasClosed = () => window.setTimeout(show, 300);
    const timer = window.setTimeout(() => {
      if (window.vpaNatalAberto) window.addEventListener(CHRISTMAS_CLOSED_EVENT, onChristmasClosed, { once: true });
      else show();
    }, 400);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(CHRISTMAS_CLOSED_EVENT, onChristmasClosed);
    };
  }, [autoOpen, show]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="relative block w-full overflow-hidden rounded-2xl p-4 text-left text-white shadow-lg"
        style={{ background: "linear-gradient(120deg,#17131f 0%,#3b1f8f 55%,#5a30d6 100%)" }}
      >
        <div aria-hidden className="absolute -right-8 -top-10 h-32 w-32 rounded-full" style={{ background: FIRE, filter: "blur(10px)", opacity: 0.9 }} />
        <div className="relative flex items-center gap-3">
          <Sparkles className="h-8 w-8 shrink-0" style={{ color: LIME }} />
          <div className="min-w-0">
            <div className="text-xs font-black uppercase tracking-[0.18em]" style={{ color: LIME }}>Retrospectiva {YEAR_RECAP_YEAR}</div>
            <div className="text-lg font-black leading-tight">Veja como foi o seu ano no VPA</div>
          </div>
        </div>
      </button>
      {open && createPortal(<Player data={data} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}
