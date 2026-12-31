import { RotateCcw } from "lucide-react";
import Link from "@/components/AppLink";
import { ConfirmActionButton } from "@/components/ConfirmActionButton";
import { completePixRefund } from "@/app/(app)/racha/[id]/confirmar/actions";

export type PendingRefund = {
  id: string;
  amount: string | number;
  event_id: string;
  cancelled_at: string | null;
  profiles: { full_name: string } | null;
  events: { date: string } | null;
};

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Fortaleza" });

/** Todos os pedidos de reembolso em aberto, de qualquer racha, do mais antigo para o mais novo. */
export function PendingRefunds({ refunds }: { refunds: PendingRefund[] }) {
  if (!refunds.length) return null;
  const total = refunds.reduce((sum, refund) => sum + Number(refund.amount), 0);

  return (
    <section className="rounded-2xl border border-amber-300/30 bg-amber-500/10 p-4">
      <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-amber-200"><RotateCcw className="h-4 w-4" /> Reembolsos pendentes</p>
      <p className="mt-1 text-2xl font-black text-white">{money(total)}</p>
      <p className="text-sm text-white/70">{refunds.length === 1 ? "1 pedido" : `${refunds.length} pedidos`}. Devolva o Pix por fora e depois marque como devolvido.</p>
      <ul className="mt-3 space-y-2">
        {refunds.map((refund) => {
          const name = refund.profiles?.full_name ?? "Jogador";
          return (
            <li key={refund.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/15 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-white">{name} · {money(Number(refund.amount))}</p>
                <Link href={`/racha/${refund.event_id}/confirmar`} className="text-xs text-white/55 underline underline-offset-2">
                  Racha de {refund.events ? day(refund.events.date) : "?"}{refund.cancelled_at ? ` · pedido em ${day(refund.cancelled_at)}` : ""}
                </Link>
              </div>
              <ConfirmActionButton
                action={completePixRefund}
                fields={{ intentId: refund.id, eventId: refund.event_id }}
                confirmMessage={`Já devolveu ${money(Number(refund.amount))} para ${name}? Isso registra a saída no caixa.`}
                successMessage="Reembolso marcado como devolvido."
                className="inline-flex min-h-9 items-center justify-center rounded-lg border border-amber-200/30 bg-amber-300/15 px-3 text-xs font-bold text-amber-100 hover:bg-amber-300/25"
              >
                Já devolvi
              </ConfirmActionButton>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
