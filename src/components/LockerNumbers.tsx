"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Download, Loader2, Share2, X } from "lucide-react";
import { useToast } from "./Toast";
import { saveImageBlob, shareImageOrSave } from "@/lib/clientImageShare";
import { actionErrorMessage } from "@/lib/userError";
import { anton } from "@/lib/displayFont";
import css from "./LockerRoom.module.css";

type Metric = { attendance: number | null; wins: number | null; mvp: number | null; performance: number | null };

export type LockerNumbersProps = {
  stats: Metric & { attendance: number; wins: number; mvp: number };
  /** Posição no ranking de cada número. */
  rankings: Metric;
  /** Desempenho recente em uma frase. */
  recordLine: string | null;
  shirt: { name: string; number: number; isSetter: boolean };
  className: string;
  style: CSSProperties;
  children: ReactNode;
};

const FILENAME = "meu-cartao-volei-por-amor.png";

async function fetchCardImage() {
  const response = await fetch("/perfil/cartao/imagem", { cache: "no-store" });
  if (!response.ok) throw new Error((await response.text()) || "Não foi possível gerar seu cartão.");
  return response.blob();
}

/** A camisa do armário: ao tocar, abre os números da pessoa e o cartão para compartilhar. */
export function LockerNumbers({ stats, rankings, recordLine, shirt, className, style, children }: LockerNumbersProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"share" | "save" | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const { showToast, showError } = useToast();

  // O menu do topo ("Meu cartão VPA") aponta para #cartao-vpa: já abre a camisa.
  useEffect(() => {
    const check = () => {
      if (window.location.hash === "#cartao-vpa") setOpen(true);
    };
    const timer = window.setTimeout(check, 0);
    window.addEventListener("hashchange", check);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", check);
    };
  }, []);

  function close() {
    setOpen(false);
    // Tira o # para o mesmo link poder abrir de novo.
    if (window.location.hash === "#cartao-vpa") window.history.replaceState(null, "", window.location.pathname);
    trigger.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sheet.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function run(action: "share" | "save") {
    setBusy(action);
    try {
      const blob = await fetchCardImage();
      if (action === "save") {
        saveImageBlob(blob, FILENAME);
        showToast("Seu cartão foi salvo no aparelho!");
      } else if ((await shareImageOrSave({ blob, filename: FILENAME, title: "Meu cartão Vôlei Por Amor", text: "Meu cartão no Vôlei Por Amor! 🏐💜" })) === "saved") {
        showToast("Cartão salvo no aparelho! Agora é só compartilhar.");
      }
    } catch (error) {
      showError(actionErrorMessage(error, "Não foi possível gerar seu cartão."));
    } finally {
      setBusy(null);
    }
  }

  const items = [
    { label: stats.attendance === 1 ? "presença" : "presenças", value: String(stats.attendance), rank: rankings.attendance },
    { label: stats.wins === 1 ? "vitória" : "vitórias", value: String(stats.wins), rank: rankings.wins },
    { label: stats.mvp === 1 ? "vez Destaque" : "vezes Destaque", value: String(stats.mvp), rank: rankings.mvp },
    { label: "de aproveitamento", value: stats.performance === null ? "—" : `${stats.performance}%`, rank: rankings.performance },
  ];
  const ink = shirt.isSetter ? "#1b0b47" : "#fff";

  return (
    <>
      <button ref={trigger} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={className} style={style}>
        {children}
      </button>
      {open && createPortal(
        <div className={css.overlay} role="presentation" onClick={close}>
          <div ref={sheet} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="meus-numeros" className={css.sheet} onClick={(event) => event.stopPropagation()}>
            <button type="button" onClick={close} aria-label="Fechar" className={css.close}><X className="h-5 w-5" /></button>
            <div className={css.shirtTop} style={{ background: shirt.isSetter ? "#5a30d6" : "#2b1275" }} aria-hidden>
              <svg viewBox="0 0 128 132" className={anton.className}>
                <path d="M42 0C50 16 78 16 86 0L122 20 110 52 96 45V132H32V45L18 52 6 20Z" fill={shirt.isSetter ? "#c6f432" : "#7d3be8"} />
                <path d="M42 0C50 16 78 16 86 0L79-3C72 8 56 8 49-3Z" fill={shirt.isSetter ? "#5a30d6" : "#c6f432"} />
                <text x="64" y="26" textAnchor="middle" fontSize="11" fill={ink} textLength={shirt.name.length > 8 ? 52 : undefined} lengthAdjust="spacingAndGlyphs">{shirt.name.toUpperCase()}</text>
                <text x="64" y="58" textAnchor="middle" fontSize="33" fill={ink}>{shirt.number}</text>
              </svg>
            </div>
            <div className={css.content}>
              <h2 id="meus-numeros" className={anton.className}>Meus números</h2>
              <p className={css.note}>O número da camisa é quantos rachas você já jogou.</p>
              <dl className={css.stats}>
                {items.map((item) => (
                  <div key={item.label}>
                    <dd className={`${css.value} ${anton.className}`}>{item.value}</dd>
                    <dt>{item.label}</dt>
                    <dd>{item.rank ? `${item.rank}º no ranking` : "Sem posição ainda"}</dd>
                  </div>
                ))}
              </dl>
              {recordLine && <p className={css.record}>{recordLine}</p>}
              <div className={css.actions}>
                <button type="button" onClick={() => run("share")} disabled={busy !== null} className={css.share}>
                  {busy === "share" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Share2 className="h-5 w-5" />} Compartilhar cartão
                </button>
                <button type="button" onClick={() => run("save")} disabled={busy !== null} aria-label="Salvar cartão na galeria" className={css.save}>
                  {busy === "save" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
