import { SaveReceiptImageButton } from "./SaveReceiptImageButton";
import { VagaTicket, type VagaTicketData } from "./VagaTicket";
import { SOURCE_LABEL, dateTime, money, playRoleLabel } from "@/lib/receiptFormat";

/**
 * "Minha vaga": o ingresso de quem está confirmado e, embaixo, o comprovante,
 * pra tirar a dúvida "será que eu entrei?" sem precisar perguntar pra organização.
 */
export function PaymentReceiptCard({
  eventId,
  ticket,
  confirmedAt,
  payment,
  orderId,
  usesSetterSpot,
  isSetter,
}: {
  eventId: string;
  ticket: VagaTicketData;
  confirmedAt: string | null;
  payment: { paid: boolean; payment_source: string | null; paid_at: string | null; amount: number | null } | null;
  orderId: string | null;
  usesSetterSpot: boolean;
  isSetter: boolean;
}) {
  const source = payment?.payment_source ? SOURCE_LABEL[payment.payment_source] ?? payment.payment_source : null;

  const rows: [string, string][] = [
    ["Entrou como", playRoleLabel(usesSetterSpot, isSetter)],
    ["Confirmado em", dateTime(confirmedAt)],
  ];
  if (ticket.paid) {
    rows.push(["Forma", source ?? "—"]);
    if (payment?.payment_source !== "exempt" && payment?.payment_source !== "coin") rows.push(["Valor", money(payment?.amount)]);
    rows.push(["Pago em", dateTime(payment?.paid_at)]);
    if (orderId) rows.push(["Código", orderId]);
  } else {
    rows.push(["Pagamento", "Pendente"]);
  }

  return (
    <section id="minha-vaga" aria-label="Minha vaga" className="grid scroll-mt-24 gap-4 pb-1 pt-4">
      <VagaTicket ticket={ticket} />
      {ticket.paid && <div className="mx-auto w-full max-w-[330px]"><SaveReceiptImageButton eventId={eventId} story /></div>}

      <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035]">
        <h3 className="px-4 pt-3 text-sm font-bold text-white">Comprovante</h3>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-4 py-3 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-white/60">{label}</dt>
              <dd className="break-words text-right font-semibold text-white">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-2.5">
          <p className="text-xs text-white/60">Você aparece na aba &quot;Confirmados&quot; da lista.</p>
          <SaveReceiptImageButton eventId={eventId} />
        </div>
      </div>
    </section>
  );
}
