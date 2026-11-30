import Link from "next/link";
import { CalendarCheck, ChevronDown, Crown, Gift, GlassWater, HardHat, Medal, Scale, Shirt, Star, TrendingUp, type LucideIcon } from "lucide-react";
import { COIN_KIND_LABEL, freeRachaState, type CoinEntry, type CoinSettings } from "@/lib/coins";
import { ConfirmActionButton } from "./ConfirmActionButton";
import { StoreShelf } from "./StoreShelf";
import type { StoreItem } from "@/lib/store";

export type CoinRacha = {
  id: string;
  label: string;
  /** Já resgatado com moedas, ou já pago de outro jeito. */
  state: "disponivel" | "resgatado" | "pago";
};

export type CoinBoost = {
  next: { id: string; label: string; special: boolean } | null;
  activeOnNext: boolean;
  usedThisMonth: number;
  /** Bônus valendo agora no ranking. */
  inEffect: boolean;
};

type Action = (formData: FormData) => Promise<string | void>;

const coins = (value: number) => `${value} moeda${Math.abs(value) === 1 ? "" : "s"}`;
const button = "inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-black disabled:opacity-60";

export function CoinImage({ size, className = "" }: { size: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={size <= 48 ? "/moeda-vpa-icone.png" : "/moeda-vpa.png"} alt="" width={size} height={size} className={className} />;
}

export function CoinsView({
  pricesHref = null,
  store,
  balance,
  settings,
  rachas,
  held,
  boost,
  entries,
  buyAction,
  returnAction,
  redeemAction,
  activateAction,
  cancelBoostAction,
}: {
  /** Só para a administração: atalho para mudar os preços. */
  pricesHref?: string | null;
  store: { items: StoreItem[]; fullName: string; avatarUrl: string | null; buyAction: Action };
  balance: number;
  settings: CoinSettings;
  rachas: CoinRacha[];
  /** Rachas grátis resgatados e ainda não usados. */
  held: number;
  boost: CoinBoost;
  entries: (CoinEntry & { eventLabel: string | null })[];
  buyAction: Action;
  returnAction: Action;
  redeemAction: Action;
  activateAction: Action;
  cancelBoostAction: Action;
}) {
  const missingRacha = Math.max(0, settings.free_racha_cost - balance);
  const missingBoost = Math.max(0, settings.boost_cost - balance);
  const monthFull = boost.usedThisMonth >= settings.boost_monthly_limit;
  const earn: [LucideIcon, string, number][] = [
    [CalendarCheck, "Jogar um racha", settings.presence],
    [Crown, "Ser campeão de um racha com torneio", settings.champion],
    [Star, "Ser MVP do racha", settings.mvp],
    [Scale, "Responder a pesquisa dos times (uma vez)", settings.survey],
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <section className="liga-card flex items-center gap-3 overflow-hidden rounded-3xl bg-gradient-to-br from-[#4b1d9e] via-[#2a0f6b] to-[#12062f] p-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-black uppercase leading-none tracking-tight text-white [text-shadow:0_0_14px_rgb(216_180_254/0.9)]">Loja VPA</h1>
          <p className="mt-3 text-[11px] font-black uppercase tracking-[0.2em] text-amber-200">Seu saldo</p>
          <p className="text-4xl font-black leading-none tabular-nums text-white">{balance}</p>
          <p className="mt-0.5 text-xs font-semibold text-white/65">Moedas VPA</p>
        </div>
        <CoinImage size={112} className="h-24 w-24 shrink-0 drop-shadow-[0_8px_24px_rgba(246,211,106,0.35)] sm:h-28 sm:w-28" />
      </section>

      {pricesHref && (
        <Link href={pricesHref} className="flex min-h-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-sm font-bold text-white/85 hover:bg-white/10">
          Ajustar preços (administração)
        </Link>
      )}

      <section className="space-y-2.5">
        <div>
          <h2 className="text-base font-bold text-white">Visual exclusivo</h2>
          <p className="text-xs text-white/50">Só tem na loja. Comprou, é seu para sempre.</p>
        </div>
        <StoreShelf items={store.items} balance={balance} fullName={store.fullName} avatarUrl={store.avatarUrl} buyAction={store.buyAction} />
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-bold text-white">Vantagens</h2>

        <article className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-200"><Gift className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <h3 className="font-black text-white">Racha grátis</h3>
              <p className="text-xs leading-relaxed text-white/55">
                Não garante vaga: vale a mesma lista, lote e fila de sempre. Saindo no prazo, o racha grátis volta a ficar guardado; faltando, perde. Quem usa não ganha as moedas de presença desse racha.
              </p>
            </div>
            <span className="shrink-0 text-sm font-black text-amber-200">{settings.free_racha_cost}</span>
          </div>
          {held > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-400/10 px-3 py-2.5">
              <p className="min-w-0 flex-1 basis-44 text-sm font-black text-emerald-100">
                {held} racha{held > 1 ? "s" : ""} grátis guardado{held > 1 ? "s" : ""}
                <span className="block text-xs font-semibold text-emerald-100/70">Quando a lista abrir, use na tela do racha.</span>
              </p>
              <ConfirmActionButton action={returnAction} fields={{}} confirmMessage={`Desfazer um racha grátis guardado e receber ${settings.free_racha_cost} moedas de volta?`} successMessage="Moedas devolvidas." className="inline-flex min-h-9 items-center rounded-lg border border-white/15 px-2.5 text-xs font-bold text-white/75">
                Desfazer
              </ConfirmActionButton>
            </div>
          )}
          {missingRacha === 0 ? (
            <ConfirmActionButton action={buyAction} fields={{}} confirmMessage={`Usar ${settings.free_racha_cost} moedas para resgatar um racha grátis? Ele fica guardado até você usar.`} successMessage="Racha grátis resgatado!" className={`${button} mt-3 w-full bg-emerald-400 text-emerald-950`}>
              Resgatar racha grátis ({settings.free_racha_cost} moedas)
            </ConfirmActionButton>
          ) : (
            held === 0 && <p className="mt-3 rounded-lg bg-white/5 px-3 py-2 text-xs font-semibold text-white/65">Faltam {coins(missingRacha)} para resgatar.</p>
          )}
          {rachas.length ? (
            <ul className="mt-3 space-y-2">
              {rachas.map((racha) => (
                <li key={racha.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 px-3 py-2">
                  <Link href={`/racha/${racha.id}/confirmar`} className="min-w-0 flex-1 text-sm font-bold text-white hover:underline">{racha.label}</Link>
                  {racha.state === "disponivel" ? (
                    held > 0 && (
                      <ConfirmActionButton action={redeemAction} fields={{ eventId: racha.id }} confirmMessage={`Usar seu racha grátis e confirmar sua vaga no racha de ${racha.label}?`} successMessage="Racha grátis usado!" className={`${button} bg-emerald-400 text-emerald-950`}>
                        Usar agora
                      </ConfirmActionButton>
                    )
                  ) : (
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200">{racha.state === "resgatado" ? "Entrou com racha grátis" : "Já está pago"}</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-white/45">Nenhuma lista aberta agora. Quando abrir, a opção aparece na tela do racha.</p>
          )}
        </article>

        <article className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-fuchsia-400/15 text-fuchsia-200"><TrendingUp className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <h3 className="font-black text-white">Bônus de +{settings.boost_percent}% no ranking</h3>
              <p className="text-xs leading-relaxed text-white/55">
                Ative antes do racha; só vale se você jogar (senão as moedas voltam) e dura até o racha seguinte. Máximo de {settings.boost_monthly_limit} por mês. Não vale em racha especial. Não conta para vaga de Copa nem para a Seleção do Mês.
              </p>
            </div>
            <span className="shrink-0 text-sm font-black text-amber-200">{settings.boost_cost}</span>
          </div>
          {boost.inEffect && <p className="mt-3 rounded-lg bg-fuchsia-500/15 px-3 py-2 text-xs font-bold text-fuchsia-100">Seu bônus está valendo no ranking agora.</p>}
          {boost.next ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 px-3 py-2">
              <p className="min-w-0 flex-1 text-sm font-bold text-white">Próximo: {boost.next.label}</p>
              {boost.activeOnNext ? (
                <>
                  <span className="rounded-full bg-fuchsia-500/20 px-2.5 py-1 text-[11px] font-bold text-fuchsia-100">Ativado</span>
                  <ConfirmActionButton action={cancelBoostAction} fields={{ eventId: boost.next.id }} confirmMessage="Cancelar o bônus e receber as moedas de volta?" successMessage="Bônus cancelado." className={`${button} border border-white/15 text-white/75`}>
                    Cancelar
                  </ConfirmActionButton>
                </>
              ) : boost.next.special ? (
                <p className="w-full text-xs font-semibold text-fuchsia-100">Racha especial: o bônus das moedas não vale nele, porque o 1º e o 2º já ganham +5%.</p>
              ) : monthFull ? (
                <span className="text-xs font-semibold text-white/55">Limite do mês usado</span>
              ) : missingBoost > 0 ? (
                <span className="text-xs font-semibold text-white/55">Faltam {coins(missingBoost)}</span>
              ) : (
                <ConfirmActionButton action={activateAction} fields={{}} confirmMessage={`Usar ${settings.boost_cost} moedas e ativar o bônus para o racha de ${boost.next.label}?`} successMessage="Bônus ativado!" className={`${button} bg-fuchsia-400 text-fuchsia-950`}>
                  Ativar
                </ConfirmActionButton>
              )}
            </div>
          ) : (
            <p className="mt-3 text-xs text-white/45">Quando o próximo racha do ranking for criado, o bônus pode ser ativado aqui.</p>
          )}
        </article>
      </section>

      <section className="rounded-2xl border border-dashed border-purple-300/35 bg-purple-500/[0.07] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-white">Produtos da marca</h2>
          <span className="liga-neon rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">Em breve</span>
        </div>
        <ul className="mt-3 grid grid-cols-3 gap-2">
          {([[GlassWater, "Garrafas"], [Shirt, "Camisas"], [HardHat, "Bonés"]] as const).map(([Icon, label]) => (
            <li key={label} className="rounded-xl bg-black/25 px-2 py-3 text-center">
              <Icon className="mx-auto h-6 w-6 text-purple-200/80" strokeWidth={1.75} />
              <p className="mt-1 text-[11px] font-bold text-white/70">{label}</p>
            </li>
          ))}
        </ul>
      </section>

      <details className="group rounded-2xl border border-white/10 p-4">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-base font-bold text-white"><Medal className="h-4 w-4 text-amber-300" /> <span className="flex-1">Como ganhar moedas</span> <ChevronDown className="h-4 w-4 text-white/40 transition-transform group-open:rotate-180" /></summary>
        <ul className="mt-2.5 divide-y divide-white/5">
          {earn.map(([Icon, label, value]) => (
            <li key={label} className="flex items-center gap-2.5 py-2">
              <Icon className="h-4 w-4 shrink-0 text-purple-300" />
              <span className="min-w-0 flex-1 text-sm text-white/80">{label}</span>
              <span className="text-sm font-black tabular-nums text-amber-200">+{value}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] leading-relaxed text-white/45">
          As moedas entram sozinhas quando o racha é encerrado. Não podem ser compradas, transferidas ou trocadas por dinheiro.
        </p>
      </details>

      <section>
        <h2 className="text-base font-bold text-white">Extrato</h2>
        {entries.length ? (
          <ul className="mt-2 divide-y divide-white/5 rounded-2xl border border-white/10">
            {entries.map((entry) => (
              <li key={entry.id} className={`flex items-center gap-3 px-3 py-2.5 ${entry.voided_at ? "opacity-55" : ""}`}>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm font-semibold text-white ${entry.voided_at ? "line-through" : ""}`}>
                    {COIN_KIND_LABEL[entry.kind]}{freeRachaState(entry) ? ` (${freeRachaState(entry)})` : ""}{entry.eventLabel ? ` · ${entry.eventLabel}` : ""}
                  </span>
                  <span className="block text-[11px] text-white/45">
                    {new Date(entry.created_at).toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza" })}
                    {entry.voided_at ? ` · ${entry.void_reason ?? "Desfeito"}` : entry.note ? ` · ${entry.note}` : ""}
                  </span>
                </span>
                <span className={`shrink-0 text-sm font-black tabular-nums ${entry.voided_at ? "text-white/45 line-through" : entry.amount > 0 ? "text-emerald-300" : "text-rose-300"}`}>
                  {entry.amount > 0 ? "+" : ""}{entry.amount}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 rounded-2xl border border-white/10 p-4 text-sm text-white/55">Suas moedas vão aparecer aqui depois do próximo racha.</p>
        )}
      </section>
    </div>
  );
}
