"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Check, ChevronDown, Clock3, Copy, ExternalLink, Loader2, Lock, RefreshCw, Wallet, X } from "lucide-react";

export type PixData = {
  qrCode: string;
  qrCodeBase64: string;
  ticketUrl: string;
  amount: number;
  reservationExpiresAt: string;
  serverNow: string;
  fellBackToRegular?: boolean;
};

export type PixPhase =
  | { kind: "idle" }
  | { kind: "generating"; slow: boolean }
  | { kind: "paying"; pix: PixData; clockOffset: number; totalSeconds: number }
  | { kind: "paid" }
  | { kind: "credited" }
  | { kind: "blocked"; message: string }
  | { kind: "failure"; message: string };

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatTimer(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Alguns navegadores embutidos bloqueiam a área de transferência moderna. */
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    field.setSelectionRange(0, text.length);
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    field.remove();
    return copied;
  }
}

function Step({ number, done, title, children }: { number: number; done?: boolean; title: string; children?: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-black transition-colors ${done ? "bg-emerald-700 text-[#1b0b47]" : "bg-[#1b0b47] text-[#ffd23f]"}`}>
        {done ? <Check className="h-4 w-4" strokeWidth={3.5} /> : number}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold leading-snug text-[#1b0b47]">{title}</p>
        {children}
      </div>
    </li>
  );
}

function PayingContent({
  phase,
  secondsLeft,
  eventLabel,
  guaranteedSpot,
  checkNotice,
  isChecking,
  onCheckNow,
  onRetry,
  onClose,
  copa,
}: {
  copa?: boolean;
  phase: Extract<PixPhase, { kind: "paying" }>;
  secondsLeft: number;
  eventLabel?: string;
  guaranteedSpot: boolean;
  checkNotice: string | null;
  isChecking: boolean;
  onCheckNow: () => void;
  onRetry: () => void;
  onClose: () => void;
}) {
  const { pix, totalSeconds } = phase;
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  async function handleCopy() {
    setCopyState((await copyText(pix.qrCode)) ? "copied" : "failed");
  }

  if (secondsLeft === 0) {
    return (
      <div className="px-5 pb-6 pt-1 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/55 text-[#1b0b47]">
          <Clock3 className="h-7 w-7" />
        </span>
        <h2 id="pix-sheet-title" className="mt-3 text-xl font-black text-[#1b0b47]">{guaranteedSpot ? "O prazo deste código terminou" : "O prazo da reserva terminou"}</h2>
        <p className="mt-2 text-sm leading-relaxed text-[#1b0b47]/75">
          {guaranteedSpot ? "Sua vaga garantida continua sua. Se ainda não pagou, é só gerar um novo código." : "A vaga voltou para a lista porque o pagamento não chegou a tempo."}
        </p>
        <div className="mt-4 rounded-2xl border border-[#1b0b47]/25 bg-white/55 p-3 text-left">
          <p className="text-sm font-bold text-[#1b0b47]">Já pagou? Não gere outro código.</p>
          <p className="mt-1 text-xs leading-relaxed text-[#1b0b47]">
            {guaranteedSpot ? "Continuamos conferindo por aqui e o pagamento aparece assim que for reconhecido." : "Continuamos conferindo por aqui. Se ainda houver vaga, você entra na lista. Se não houver, o valor vira saldo para outro racha."}
          </p>
          <button type="button" onClick={onCheckNow} disabled={isChecking} className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#1b0b47]/25 text-sm font-bold text-[#1b0b47] hover:bg-white/40 disabled:opacity-60">
            {isChecking ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Conferir meu pagamento
          </button>
          {checkNotice && <p role="status" className="mt-2 text-xs leading-relaxed text-[#1b0b47]">{checkNotice}</p>}
        </div>
        <button type="button" onClick={onRetry} className="mt-3 inline-flex min-h-12 w-full items-center justify-center mz-botao">
          {guaranteedSpot ? "Ainda não paguei: gerar novo código" : "Ainda não paguei: reservar de novo"}
        </button>
        <button type="button" onClick={onClose} className="mt-2 min-h-10 w-full text-sm font-semibold text-[#1b0b47]/75 hover:text-[#1b0b47]">Fechar</button>
      </div>
    );
  }

  const percent = Math.min(100, (secondsLeft / totalSeconds) * 100);
  const urgent = secondsLeft <= 60;
  const warning = secondsLeft <= 120;
  const copied = copyState === "copied";

  return (
    <div className="px-5 pb-6 pt-1">
      <p className="text-xs font-bold uppercase tracking-wide text-[#1b0b47]">{guaranteedSpot ? "Vaga garantida · falta o pagamento" : "Falta só o pagamento"}</p>
      <div className="mt-1 flex items-end justify-between gap-3">
        <h2 id="pix-sheet-title" className="mz-titulo text-6xl tabular-nums">{money.format(pix.amount)}</h2>
        {eventLabel && <p className="pb-1 text-right text-xs font-medium text-[#1b0b47]/75">{copa ? eventLabel : `Racha de ${eventLabel}`}</p>}
      </div>

      <div className={`mt-3 rounded-2xl p-3.5 text-white ${urgent ? "bg-[#a3122b]" : "bg-[#1b0b47]"}`}>
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/85">
            <Lock className="h-3.5 w-3.5" /> {guaranteedSpot ? "Este código vale por" : "Sua vaga está guardada por"}
          </span>
          <span className={`text-3xl font-black tabular-nums ${urgent ? "text-white" : warning ? "text-[#ffd23f]" : "text-[#c6f432]"}`} role="timer">{formatTimer(secondsLeft)}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15">
          <div className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${urgent ? "bg-red-400" : warning ? "bg-amber-400" : "bg-[#c6f432]"}`} style={{ width: `${percent}%` }} />
        </div>
      </div>

      {pix.fellBackToRegular && (
        <p className="mt-3 rounded-xl border border-[#1b0b47]/25 bg-white/55 px-3 py-2 text-xs leading-relaxed text-[#1b0b47]">
          As vagas de levantador já estavam cheias: essa reserva é como jogador comum (atacante).
        </p>
      )}

      <ol className="mt-4 space-y-3.5">
        <Step number={1} done={copied} title="Copie o código Pix">
          <button
            type="button"
            onClick={handleCopy}
            className={`mz-botao mt-2 inline-flex w-full items-center justify-center gap-2 transition ${copied ? "mz-botao-claro" : ""}`}
          >
            {copied ? <Check className="h-5 w-5" strokeWidth={3} /> : <Copy className="h-5 w-5" />}
            {copied ? "Código copiado! Copiar de novo" : "Copiar código Pix"}
          </button>
          {copyState === "failed" && (
            <div className="mt-2">
              <p className="text-xs font-semibold text-[#1b0b47]">Seu navegador não deixou copiar. Toque no código abaixo, selecione tudo e copie:</p>
              <textarea readOnly value={pix.qrCode} rows={3} onFocus={(event) => event.currentTarget.select()} className="mt-1 w-full resize-none rounded-xl bg-white/70 p-2 font-mono text-[11px] leading-snug text-[#1b0b47]/85" />
            </div>
          )}
        </Step>
        <Step number={2} title="Pague no app do seu banco">
          <p className="mt-0.5 text-xs leading-relaxed text-[#1b0b47]/75">Entre em Pix, escolha <strong className="text-[#1b0b47]/90">Pix Copia e Cola</strong>, cole o código e confirme.</p>
        </Step>
        <Step number={3} title="Volte aqui">
          <p className="mt-0.5 text-xs leading-relaxed text-[#1b0b47]/75">{copa ? "Sua presença na Copa é confirmada sozinha, em poucos segundos. Não precisa mandar comprovante." : "Seu nome entra na lista sozinho, em poucos segundos. Não precisa mandar comprovante."}</p>
        </Step>
      </ol>

      {isChecking ? (
        <div className="mt-4 rounded-2xl border border-[#1b0b47]/25 bg-white/55 p-4" aria-live="polite">
          <div className="flex items-center gap-3">
            <Loader2 className="h-7 w-7 shrink-0 animate-spin text-[#1b0b47]" />
            <div className="min-w-0">
              <p className="text-sm font-black text-[#1b0b47]">Conferindo seu pagamento...</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#1b0b47]/75">Estamos perguntando ao Mercado Pago. Não feche esta tela.</p>
            </div>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#1b0b47]/15">
            <div className="animate-pix-checking h-full w-1/3 rounded-full bg-emerald-400" />
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-[#1b0b47]/25 bg-white/45 p-3" aria-live="polite">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#1b0b47]/85">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70 motion-reduce:hidden" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </span>
            Aguardando seu pagamento...
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#1b0b47]/75">Conferimos sozinhos a cada poucos segundos. Assim que o Pix cair, aparece aqui.</p>
          <button type="button" onClick={onCheckNow} disabled={isChecking} className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#1b0b47]/25 text-sm font-bold text-[#1b0b47] hover:bg-white/40 disabled:opacity-60">
            <RefreshCw className="h-4 w-4" />
            Já paguei, conferir agora
          </button>
          {checkNotice && <p role="status" className="mt-2 text-xs leading-relaxed text-[#1b0b47]/75">{checkNotice}</p>}
        </div>
      )}

      <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-[#1b0b47]">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Pague só por este código. Pix para uma chave salva não é reconhecido e não garante {copa ? "sua presença" : "a vaga"}.
      </p>

      <details className="group mt-3 rounded-2xl border border-[#1b0b47]/25 bg-white/45">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-semibold text-[#1b0b47]/80">
          Vai pagar em outro aparelho? Ver QR Code
          <ChevronDown className="h-4 w-4 shrink-0 transition group-open:rotate-180" />
        </summary>
        <div className="px-3 pb-3 text-center">
          <div className="mx-auto w-fit rounded-2xl bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- imagem gerada pelo Mercado Pago, vem como base64 */}
            <img src={`data:image/png;base64,${pix.qrCodeBase64}`} alt="QR Code do Pix" width={200} height={200} className="h-48 w-48" />
          </div>
          <a href={pix.ticketUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-10 items-center justify-center gap-1.5 text-sm font-semibold text-[#1b0b47] hover:text-[#1b0b47]">
            Abrir a página do Mercado Pago <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </details>

      <button type="button" onClick={onClose} className="mt-3 min-h-10 w-full text-sm font-semibold text-[#1b0b47]/75 hover:text-[#1b0b47]">
        Fechar e pagar depois
        <span className="block text-[11px] font-normal text-[#1b0b47]/75">{guaranteedSpot ? "Sua vaga garantida continua sua" : "A vaga fica guardada até o tempo acabar"}</span>
      </button>
    </div>
  );
}

function MessageContent({
  icon,
  tone,
  title,
  text,
  hint,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
}: {
  icon: React.ReactNode;
  tone: "amber" | "orange" | "emerald";
  title: string;
  text: string;
  hint?: string;
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  const toneClass = { amber: "bg-white/55 text-[#1b0b47]", orange: "bg-white/55 text-[#1b0b47]", emerald: "bg-white/55 text-[#1b0b47]" }[tone];
  return (
    <div className="px-5 pb-6 pt-1 text-center">
      <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${toneClass}`}>{icon}</span>
      <h2 id="pix-sheet-title" className="mt-3 text-xl font-black text-[#1b0b47]">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-[#1b0b47]/75">{text}</p>
      {hint && <p className="mt-2 text-xs leading-relaxed text-[#1b0b47]/75">{hint}</p>}
      <button type="button" onClick={onPrimary} className="mt-4 inline-flex min-h-12 w-full items-center justify-center mz-botao">{primaryLabel}</button>
      {secondaryLabel && (
        <button type="button" onClick={onSecondary} className="mt-2 min-h-10 w-full text-sm font-semibold text-[#1b0b47]/75 hover:text-[#1b0b47]">{secondaryLabel}</button>
      )}
    </div>
  );
}

function PaidContent({ copa, onClose }: { copa: boolean; onClose: () => void }) {
  const [time] = useState(() => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Fortaleza" }));
  const items = [
    "Pix recebido pelo Mercado Pago",
    copa ? "Presença confirmada na Copa VPA" : "Seu nome entrou na lista",
    "Não precisa mandar comprovante",
  ];
  return (
    <div className="px-5 pb-6 pt-2 text-center" aria-live="assertive">
      <span className="relative mx-auto flex h-24 w-24 items-center justify-center">
        <span className="animate-pix-paid-ring absolute inset-0 rounded-full bg-emerald-400/30" />
        <span className="animate-pix-paid-pop relative flex h-24 w-24 items-center justify-center rounded-full bg-emerald-500 shadow-lg shadow-emerald-900/50">
          <svg viewBox="0 0 52 52" className="h-14 w-14" aria-hidden="true">
            <path className="animate-pix-paid-check" d="M14 27 l8 8 l16 -18" fill="none" stroke="white" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </span>
      <h2 id="pix-sheet-title" className="mt-4 text-2xl font-black text-[#1b0b47]">Pagamento reconhecido!</h2>
      <p className="mt-1 text-sm text-[#1b0b47]/75">Confirmado às {time}</p>
      <ul className="mx-auto mt-4 max-w-xs space-y-2 text-left">
        {items.map((item, index) => (
          <li key={item} className="animate-pix-paid-item flex items-center gap-2.5 text-sm font-semibold text-[#1b0b47]/90" style={{ animationDelay: `${0.45 + index * 0.15}s` }}>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/55 text-[#1b0b47]">
              <Check className="h-3.5 w-3.5" strokeWidth={3.5} />
            </span>
            {item}
          </li>
        ))}
      </ul>
      <button type="button" onClick={onClose} className="mt-5 inline-flex min-h-12 w-full items-center justify-center mz-botao">
        {copa ? "Fechar" : "Ver a lista"}
      </button>
    </div>
  );
}

/** Tela de pagamento: abre por cima de tudo e guia a pessoa do código até a confirmação. */
export function PixCheckoutSheet({
  phase,
  secondsLeft,
  eventLabel,
  guaranteedSpot = false,
  checkNotice,
  isChecking,
  onClose,
  onCheckNow,
  onRetry,
  copa = false,
}: {
  /** Cobrança da Copa VPA: ajusta os textos (não é uma vaga de racha). */
  copa?: boolean;
  phase: Exclude<PixPhase, { kind: "idle" }>;
  secondsLeft: number;
  eventLabel?: string;
  /** A vaga já é da pessoa (organização garantiu): o prazo vale só para o código. */
  guaranteedSpot?: boolean;
  checkNotice: string | null;
  isChecking: boolean;
  onClose: () => void;
  onCheckNow: () => void;
  onRetry: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const closable = phase.kind !== "generating";

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    if (!closable) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closable, onClose]);

  let content: React.ReactNode;
  if (phase.kind === "generating") {
    content = (
      <div className="px-5 pb-8 pt-3 text-center" aria-live="polite">
        <Loader2 className="mx-auto h-10 w-10 animate-spin text-[#1b0b47]" />
        <h2 id="pix-sheet-title" className="mt-4 text-xl font-black text-[#1b0b47]">{guaranteedSpot ? "Gerando seu Pix..." : "Guardando sua vaga..."}</h2>
        <p className="mt-2 text-sm leading-relaxed text-[#1b0b47]/75">{guaranteedSpot ? "Sua vaga já está garantida. Só falta o código para pagar." : "Estamos reservando a vaga e gerando o seu Pix."}</p>
        {phase.slow && (
          <p className="mt-3 rounded-xl bg-white/45 px-3 py-2 text-xs leading-relaxed text-[#1b0b47]/75">
            Tem bastante gente entrando agora. Não precisa tocar de novo: continuamos tentando sozinhos.
          </p>
        )}
      </div>
    );
  } else if (phase.kind === "paying") {
    content = (
      <PayingContent
        phase={phase}
        secondsLeft={secondsLeft}
        eventLabel={eventLabel}
        guaranteedSpot={guaranteedSpot}
        checkNotice={checkNotice}
        isChecking={isChecking}
        onCheckNow={onCheckNow}
        onRetry={onRetry}
        onClose={onClose}
        copa={copa}
      />
    );
  } else if (phase.kind === "paid") {
    content = <PaidContent copa={copa} onClose={onClose} />;
  } else if (phase.kind === "credited") {
    content = (
      <MessageContent
        icon={<Wallet className="h-7 w-7" />}
        tone="amber"
        title={copa ? "Pagamento fora do prazo" : "Seu Pix virou saldo"}
        text={copa ? "O pagamento chegou depois do prazo (ou sem vaga na Copa). A organização vai devolver o valor para você." : "O pagamento chegou depois do prazo e a vaga já tinha sido preenchida. O valor ficou como saldo para usar em outro racha."}
        primaryLabel="Entendi"
        onPrimary={onClose}
      />
    );
  } else if (phase.kind === "blocked") {
    const full = /vagas/i.test(phase.message);
    content = (
      <MessageContent
        icon={<AlertTriangle className="h-7 w-7" />}
        tone="orange"
        title={full ? "As vagas acabaram de ser ocupadas" : "Não deu para reservar sua vaga"}
        text={phase.message}
        hint={full
          ? "Não pague nada por fora. Quem não paga em 8 minutos libera a vaga: vale tentar de novo daqui a pouco."
          : "Não pague nada por fora: sem vaga reservada, o pagamento não garante lugar."}
        primaryLabel={full ? "Tentar de novo" : "Entendi"}
        onPrimary={full ? onRetry : onClose}
        secondaryLabel={full ? "Fechar" : undefined}
        onSecondary={full ? onClose : undefined}
      />
    );
  } else {
    content = (
      <MessageContent
        icon={<RefreshCw className="h-7 w-7" />}
        tone="amber"
        title="Não conseguimos gerar o Pix"
        text={phase.message}
        hint="Nada foi cobrado. Tente de novo em instantes e não pague por fora."
        primaryLabel="Tentar de novo"
        onPrimary={onRetry}
        secondaryLabel="Fechar"
        onSecondary={onClose}
      />
    );
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4" role="presentation">
      <section
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pix-sheet-title"
        className="animate-payment-sheet-in max-h-[94dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[2rem] bg-[#ffd23f] text-[#1b0b47] pb-[env(safe-area-inset-bottom)] shadow-2xl outline-none sm:rounded-[2rem]"
      >
        <div className="flex items-center justify-between px-5 pt-3">
          <span className="text-xs font-bold text-[#1b0b47]/75">Pagamento por Pix</span>
          {closable ? (
            <button type="button" onClick={onClose} aria-label="Fechar" className="-mr-2 flex h-10 w-10 items-center justify-center rounded-full text-[#1b0b47]/75 hover:bg-white/40 hover:text-[#1b0b47]">
              <X className="h-5 w-5" />
            </button>
          ) : (
            <span className="h-10" />
          )}
        </div>
        {content}
      </section>
    </div>,
    document.body,
  );
}
