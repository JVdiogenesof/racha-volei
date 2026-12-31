import { ChevronDown, Wallet } from "lucide-react";
import { requireOrganizer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/fetchAll";
import { Avatar } from "@/components/Avatar";
import { ConfirmActionButton } from "@/components/ConfirmActionButton";
import { PlayerBalanceForm } from "@/components/PlayerBalanceForm";
import { addPlayerBalance, deletePlayerBalance } from "../financas/actions";
import { PendingRefunds, type PendingRefund } from "@/components/PendingRefunds";

type Entry = { id: string; profile_id: string; entry_type: string; amount: number; description: string; created_at: string; reversed_at: string | null };

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Fortaleza" });

export default async function SaldosPage() {
  await requireOrganizer("admin");
  const supabase = await createClient();
  const [{ data: entries }, { data: profiles }, { data: refunds, error: refundsError }] = await Promise.all([
    fetchAll<Entry>((from, to) => supabase.from("player_balance_entries").select("id, profile_id, entry_type, amount, description, created_at, reversed_at").eq("community", "court").order("created_at", { ascending: false }).order("id").range(from, to)),
    supabase.from("profiles").select("id, full_name, avatar_url, status").contains("communities", ["court"]).order("full_name"),
    supabase.from("event_payment_intents").select("id, amount, event_id, cancelled_at, profiles!event_payment_intents_profile_id_fkey(full_name), events(date)").eq("status", "refund_requested").order("cancelled_at", { ascending: true }),
  ]);
  if (refundsError) throw new Error(refundsError.message);

  const byPerson = new Map<string, { balance: number; history: Entry[] }>();
  for (const entry of entries ?? []) {
    if (entry.reversed_at) continue;
    const person = byPerson.get(entry.profile_id) ?? { balance: 0, history: [] };
    person.balance += entry.entry_type === "credit" ? Number(entry.amount) : -Number(entry.amount);
    person.history.push(entry);
    byPerson.set(entry.profile_id, person);
  }
  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const rows = [...byPerson.entries()]
    .filter(([, person]) => person.balance > 0.009)
    .map(([id, person]) => ({ id, ...person, profile: profileById.get(id) }))
    .sort((a, b) => b.balance - a.balance || (a.profile?.full_name ?? "").localeCompare(b.profile?.full_name ?? ""));
  const total = rows.reduce((sum, row) => sum + row.balance, 0);
  const players = (profiles ?? []).filter((profile) => profile.status === "approved").map((profile) => ({ id: profile.id, fullName: profile.full_name }));

  return (
    <div className="space-y-4">
      <PendingRefunds refunds={(refunds ?? []) as unknown as PendingRefund[]} />

      <section className="rounded-2xl border border-emerald-300/25 bg-emerald-500/10 p-4">
        <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-emerald-200"><Wallet className="h-4 w-4" /> Saldos guardados</p>
        <p className="mt-1 text-3xl font-black text-white">{money(total)}</p>
        <p className="text-sm text-white/70">{rows.length === 1 ? "1 pessoa com saldo" : `${rows.length} pessoas com saldo`}. Quem tem saldo vê o botão “Usar saldo” na lista do racha.</p>
      </section>

      {rows.length === 0 && <p className="rounded-xl border border-white/10 bg-white/5 px-4 py-4 text-sm text-white/70">Ninguém tem saldo no momento.</p>}

      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.id} className="rounded-2xl border border-white/10 bg-white/[0.04]">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 p-3 [&::-webkit-details-marker]:hidden">
                <Avatar src={row.profile?.avatar_url ?? null} name={row.profile?.full_name ?? "Jogador"} />
                <span className="min-w-0 flex-1 truncate font-bold text-white">{row.profile?.full_name ?? "Jogador"}</span>
                <span className="font-black tabular-nums text-emerald-300">{money(row.balance)}</span>
                <ChevronDown className="h-4 w-4 text-white/45 transition group-open:rotate-180" />
              </summary>
              <div className="space-y-2 border-t border-white/10 p-3">
                <ul className="space-y-1 text-sm">
                  {row.history.map((entry) => (
                    <li key={entry.id} className="flex items-baseline gap-2">
                      <span className="w-11 shrink-0 tabular-nums text-white/50">{day(entry.created_at)}</span>
                      <span className="min-w-0 flex-1 text-white/80">{entry.description}</span>
                      <span className={`tabular-nums font-bold ${entry.entry_type === "credit" ? "text-emerald-300" : "text-amber-200"}`}>{entry.entry_type === "credit" ? "+" : "−"} {money(Number(entry.amount))}</span>
                    </li>
                  ))}
                </ul>
                <ConfirmActionButton
                  action={deletePlayerBalance}
                  fields={{ profileId: row.id, community: "court" }}
                  confirmMessage={`Zerar o saldo de ${row.profile?.full_name ?? "jogador"} (${money(row.balance)})? Use quando o dinheiro já foi devolvido ou o lançamento estava errado.`}
                  successMessage="Saldo zerado."
                  className="inline-flex min-h-10 items-center rounded-xl border border-red-300/25 bg-red-400/10 px-3 text-sm font-semibold text-red-100 hover:bg-red-400/20"
                >
                  Zerar saldo
                </ConfirmActionButton>
              </div>
            </details>
          </li>
        ))}
      </ul>

      <details className="rounded-2xl border border-white/10 bg-white/[0.04]">
        <summary className="flex min-h-12 cursor-pointer list-none items-center px-4 text-sm font-black text-white [&::-webkit-details-marker]:hidden">+ Dar saldo para alguém</summary>
        <div className="px-3.5 pb-3.5"><PlayerBalanceForm action={addPlayerBalance} players={players} /></div>
      </details>
    </div>
  );
}
