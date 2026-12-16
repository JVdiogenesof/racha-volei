import { Wallet } from "lucide-react";
import { ConfirmActionButton } from "./ConfirmActionButton";

/** Quadro do saldo dentro da lista do racha: entrar (ou pagar) usando o saldo. */
export function BalanceRachaPanel({
  eventId,
  balance,
  price,
  confirmed,
  action,
}: {
  eventId: string;
  balance: number;
  price: number;
  confirmed: boolean;
  action: (formData: FormData) => Promise<string | void>;
}) {
  const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return (
    <section aria-label="Seu saldo neste racha" className="rounded-2xl border border-emerald-300/35 bg-emerald-500/10 p-3">
      <p className="flex items-center gap-2 text-sm font-bold text-emerald-100">
        <Wallet className="h-4 w-4" /> Você tem {money(balance)} de saldo
      </p>
      <ConfirmActionButton
        action={action}
        fields={{ eventId }}
        confirmMessage={`Usar ${money(price)} do seu saldo ${confirmed ? "para pagar sua vaga" : "e entrar na lista"}?`}
        successMessage="Saldo usado! Sua vaga está paga."
        className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald-400 px-4 text-sm font-black text-emerald-950 disabled:opacity-60"
      >
        {confirmed ? "Pagar minha vaga com saldo" : "Entrar usando o saldo"} ({money(price)})
      </ConfirmActionButton>
    </section>
  );
}
