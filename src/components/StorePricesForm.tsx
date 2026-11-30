import { ActionForm } from "./ActionForm";

type Item = { id: string; kind: string; name: string; price: number; active: boolean };

const GROUPS = [["frame", "Molduras"], ["banner", "Banners"], ["effect", "Efeitos"]] as const;
const input = "h-11 w-24 shrink-0 rounded-xl border border-white/15 bg-[#171122] px-3 text-right text-sm font-black tabular-nums text-amber-200";

/** Preços da Loja VPA, digitados à mão pela administração. */
export function StorePricesForm({
  freeRacha,
  boost,
  items,
  action,
}: {
  freeRacha: number;
  boost: number;
  items: Item[];
  action: (formData: FormData) => Promise<string | void>;
}) {
  return (
    <section className="rounded-2xl border border-purple-300/30 bg-purple-500/[0.06] p-4">
      <h2 className="text-base font-bold text-white">Preços da Loja VPA</h2>
      <p className="mt-0.5 text-xs leading-relaxed text-white/55">
        Digite o valor em moedas e toque em Salvar. Quem já comprou não muda, e devoluções voltam com o valor que a pessoa pagou.
      </p>
      <ActionForm action={action} successMessage="Preços atualizados." className="mt-3 space-y-4">
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-[11px] font-black uppercase tracking-[0.12em] text-white/50">Vantagens</legend>
          {([["freeRacha", "Racha grátis", freeRacha], ["boost", "Bônus no ranking", boost]] as const).map(([name, label, value]) => (
            <label key={name} className="flex items-center gap-3">
              <span className="min-w-0 flex-1 text-sm font-semibold text-white">{label}</span>
              <input name={name} type="number" inputMode="numeric" required min={1} max={10000} step={1} defaultValue={value} className={input} />
            </label>
          ))}
        </fieldset>

        {GROUPS.map(([kind, title]) => (
          <fieldset key={kind} className="space-y-2">
            <legend className="mb-1.5 text-[11px] font-black uppercase tracking-[0.12em] text-white/50">{title}</legend>
            {items.filter((item) => item.kind === kind).map((item) => (
              <div key={item.id} className="flex items-center gap-3">
                <input type="hidden" name="itemId" value={item.id} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-tight text-white">{item.name}</span>
                  <label className="mt-1 inline-flex min-h-6 items-center gap-1.5 text-[11px] text-white/60">
                    <input type="checkbox" name={`active:${item.id}`} defaultChecked={item.active} className="h-4 w-4" /> À venda
                  </label>
                </span>
                <input name={`price:${item.id}`} type="number" inputMode="numeric" required min={1} max={10000} step={1} defaultValue={item.price} aria-label={`Preço de ${item.name}`} className={input} />
              </div>
            ))}
          </fieldset>
        ))}

        <button type="submit" className="min-h-11 w-full rounded-xl bg-brand-purple text-sm font-bold text-white hover:bg-brand-purple-dark">Salvar preços</button>
      </ActionForm>
    </section>
  );
}
