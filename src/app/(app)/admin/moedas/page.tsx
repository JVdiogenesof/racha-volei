import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { organizerCan, requireOrganizer } from "@/lib/auth";
import { COIN_KIND_LABEL, getCoinSettings, type CoinEntry } from "@/lib/coins";
import { StorePricesForm } from "@/components/StorePricesForm";
import { canSeeStore } from "@/lib/store";
import { ActionForm } from "@/components/ActionForm";
import { Avatar } from "@/components/Avatar";
import { CoinImage } from "@/components/CoinsView";
import { adjustCoins, setStorePrices } from "./actions";

type Row = CoinEntry & { profile_id: string };

export default async function AdminMoedasPage() {
  const organizer = await requireOrganizer();
  if (!organizerCan(organizer, "admin")) redirect("/admin");
  const supabase = await createClient();

  const rows: Row[] = [];
  // O banco devolve no máximo 1000 linhas por consulta.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("coin_entries")
      .select("id, profile_id, kind, amount, event_id, note, created_at, voided_at, void_reason, locked")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + 999);
    if (error) return <p className="text-sm text-white/60">Não foi possível carregar as moedas.</p>;
    rows.push(...((data ?? []) as Row[]));
    if ((data?.length ?? 0) < 1000) break;
  }
  const [{ data: members }, settings, { data: storeRows }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, avatar_url").eq("status", "approved").order("full_name"),
    getCoinSettings(supabase),
    supabase.from("store_items").select("id, kind, name, price, active").order("sort_order"),
  ]);

  const balance = new Map<string, number>();
  for (const row of rows) if (!row.voided_at) balance.set(row.profile_id, (balance.get(row.profile_id) ?? 0) + row.amount);
  const person = new Map((members ?? []).map((row) => [row.id as string, row]));
  const ranked = (members ?? []).filter((row) => balance.get(row.id as string)).sort((a, b) => balance.get(b.id as string)! - balance.get(a.id as string)!);
  const total = [...balance.values()].reduce((sum, value) => sum + value, 0);
  const input = "min-h-11 w-full rounded-xl border border-white/15 bg-[#171122] px-3 text-sm text-white";

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-3">
        <CoinImage size={48} className="h-12 w-12" />
        <div>
          <h1 className="text-2xl font-black text-white">Moedas VPA</h1>
          <p className="text-sm text-white/60">{total} moedas na mão da galera</p>
        </div>
      </header>

      {canSeeStore(organizer) && <StorePricesForm freeRacha={settings.free_racha_cost} boost={settings.boost_cost} items={storeRows ?? []} action={setStorePrices} />}

      <section className="rounded-2xl border border-white/10 p-4">
        <h2 className="text-base font-bold text-white">Ajustar saldo</h2>
        <p className="mt-0.5 text-xs text-white/50">Use número negativo para tirar. O motivo aparece no extrato da pessoa.</p>
        <ActionForm action={adjustCoins} successMessage="Ajuste registrado." className="mt-3 grid gap-2 sm:grid-cols-2">
          <select name="profileId" required defaultValue="" aria-label="Pessoa" className={input}>
            <option value="" disabled>Escolher pessoa...</option>
            {(members ?? []).map((row) => <option key={row.id as string} value={row.id as string}>{String(row.full_name)}</option>)}
          </select>
          <input name="amount" type="number" required min={-1000} max={1000} placeholder="Quantidade (ex.: 20 ou -20)" aria-label="Quantidade" className={input} />
          <input name="reason" required minLength={3} maxLength={120} placeholder="Motivo" aria-label="Motivo" className={`${input} sm:col-span-2`} />
          <button type="submit" className="min-h-11 rounded-xl bg-brand-purple text-sm font-bold text-white sm:col-span-2">Registrar ajuste</button>
        </ActionForm>
      </section>

      <section className="space-y-1.5">
        <h2 className="text-base font-bold text-white">Saldos</h2>
        {ranked.length ? (
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {ranked.map((row) => (
              <li key={row.id as string} className="flex items-center gap-2.5 rounded-xl border border-white/10 px-2.5 py-1.5">
                <Avatar src={row.avatar_url as string | null} name={String(row.full_name)} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm text-white">{String(row.full_name)}</span>
                <span className="text-sm font-black tabular-nums text-amber-200">{balance.get(row.id as string)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-white/50">Ninguém tem moedas ainda.</p>}
      </section>

      <section className="space-y-1.5">
        <h2 className="text-base font-bold text-white">Últimos lançamentos</h2>
        <ul className="divide-y divide-white/5 rounded-2xl border border-white/10">
          {rows.slice(0, 40).map((row) => (
            <li key={row.id} className={`flex items-center gap-3 px-3 py-2 ${row.voided_at ? "opacity-50" : ""}`}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-white">{String(person.get(row.profile_id)?.full_name ?? "Jogador")}</span>
                <span className="block text-[11px] text-white/45">{COIN_KIND_LABEL[row.kind]}{row.voided_at ? ` · ${row.void_reason ?? "desfeito"}` : row.note ? ` · ${row.note}` : ""}</span>
              </span>
              <span className={`text-sm font-black tabular-nums ${row.amount > 0 ? "text-emerald-300" : "text-rose-300"}`}>{row.amount > 0 ? "+" : ""}{row.amount}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
