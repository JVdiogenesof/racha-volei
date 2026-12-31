"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { anton } from "@/lib/displayFont";
import { SaveReceiptImageButton } from "./SaveReceiptImageButton";
import { VagaTicket, type VagaTicketData } from "./VagaTicket";
import css from "./VagaTicket.module.css";

/** Quanto tempo a confirmação fica sozinha antes de o ingresso sair. */
const CONFIRM_MS = 1600;
const SEEN_KEY = "vpa-pix-confirmed-seen";

/**
 * Depois do pagamento: primeiro "Pagamento confirmado", depois o ingresso da
 * vaga saindo. Cobre tanto quem fica na tela vendo o Pix confirmar sozinho
 * quanto quem paga no banco e só volta depois: nos dois casos a página
 * server-side manda um `dedupeKey` (o `paid_at` do pagamento) só quando ele é
 * recente.
 *
 * O `key={dedupeKey}` no filho monta uma instância nova a cada pagamento novo.
 * O registro no sessionStorage evita repetir a comemoração se a tela recarregar.
 */
export function PaymentConfirmedBanner({ dedupeKey, eventId, ticket }: { dedupeKey: string | null; eventId: string; ticket: VagaTicketData | null }) {
  if (!dedupeKey) return null;
  return <PaymentConfirmedBannerContent key={dedupeKey} dedupeKey={dedupeKey} eventId={eventId} ticket={ticket} />;
}

function PaymentConfirmedBannerContent({ dedupeKey, eventId, ticket }: { dedupeKey: string; eventId: string; ticket: VagaTicketData | null }) {
  const [step, setStep] = useState<"hidden" | "confirmed" | "ticket">("hidden");
  const panel = useRef<HTMLDivElement>(null);
  const visible = step !== "hidden";

  useEffect(() => {
    let ticketTimer: number | undefined;
    const showTimer = window.setTimeout(() => {
      try {
        if (window.sessionStorage.getItem(SEEN_KEY) === dedupeKey) return;
        window.sessionStorage.setItem(SEEN_KEY, dedupeKey);
      } catch {
        // Sem acesso ao armazenamento: só não evita a repetição.
      }
      setStep("confirmed");
      ticketTimer = window.setTimeout(() => setStep("ticket"), CONFIRM_MS);
    }, 0);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(ticketTimer);
    };
  }, [dedupeKey]);

  useEffect(() => {
    if (!visible) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setStep("hidden");
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [visible]);

  if (!visible) return null;
  const printed = step === "ticket" && ticket !== null;

  return createPortal(
    <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="pagamento-confirmado" className={`${css.overlay} outline-none`}>
      <div className={css.stage}>
        <div className={`${css.done} ${printed ? css.printed : ""}`}>
          <span className={css.check} aria-hidden>
            <svg viewBox="0 0 52 52" width="60" height="60" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"><path d="M14 27l8 8 16-18" /></svg>
          </span>
          <h2 id="pagamento-confirmado" className={anton.className}>Pagamento confirmado!</h2>
          <p>{printed ? "Sua vaga está aqui. Bom racha!" : "Seu nome já está na lista."}</p>
        </div>
        {printed && (
          <div className={css.printer}>
            <div className={css.slot} aria-hidden />
            <div className={css.paper}><VagaTicket ticket={ticket} /></div>
          </div>
        )}
        {step === "ticket" && (
          <div className={css.actions}>
            {ticket && <SaveReceiptImageButton eventId={eventId} story />}
            <button type="button" onClick={() => setStep("hidden")} className={css.list}>Ver a lista</button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
