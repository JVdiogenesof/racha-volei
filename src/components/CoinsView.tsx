import Link from "@/components/AppLink";
import { CalendarCheck, ChevronDown, ChevronRight, Crown, Gift, ReceiptText, Scale, Sparkles, Star, Target, TrendingUp, Trophy, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { CoinsTabs } from "./CoinsTabs";
import { COIN_KIND_LABEL, freeRachaState, type CoinEntry, type CoinSettings, type CoinTab } from "@/lib/coins";
import { ConfirmActionButton } from "./ConfirmActionButton";
import { StoreShelf } from "./StoreShelf";
import type { StoreItem } from "@/lib/store";
import { MissionList } from "./Missions";
import type { MissionStatus } from "@/lib/missions";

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
  return <img src={size <= 48 ? "/moeda-vpa-icone-v3.webp" : "/moeda-vpa-v3.webp"} alt="" width={size} height={size} className={className} />;
}

export function CoinsView({
  pricesHref = null,
  tab = "comprar",
  store,
  balance,
  settings,
  missions,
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
  /** Só para quem vê a loja e é da administração: atalho para mudar os preços. */
  pricesHref?: string | null;
  /** Aba que abre primeiro. */
  tab?: CoinTab;
  /** null enquanto a loja está fechada para a pessoa: a tela fica só das moedas. */
  store: { items: StoreItem[]; fullName: string; avatarUrl: string | null; buyAction: Action } | null;
  balance: number;
  settings: CoinSettings;
  missions: MissionStatus;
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
    [CalendarCheck, "Participar de qualquer racha", settings.presence],
    [Star, "Ser MVP do racha", settings.mvp],
    [Crown, "Ficar em 1º na Liga VPA", settings.champion],
    [Sparkles, "Ficar em 1º num racha especial", settings.special_champion],
    [Trophy, "Ganhar o pré-torneio", settings.pre_champion],
    [Sparkles, "Acertar o palpite do time campeão", settings.guess_reward],
    [Scale, "Responder pesquisa do site (uma vez cada)", settings.survey],
  ];

  const comprar = (
    <>
      <div className="space-y-3 pc:grid pc:grid-cols-2 pc:items-start pc:gap-3 pc:space-y-0">
      <Perk icon={Gift} tone="bg-emerald-400/15 text-emerald-200" title="Racha grátis" summary="Entra num racha sem pagar" price={settings.free_racha_cost}
        rules="Não garante vaga: vale a mesma lista, lote e fila de sempre. Saindo no prazo, o racha grátis volta a ficar guardado; faltando, perde. Quem usa não ganha as moedas de presença desse racha.">
        {held > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-400/10 px-3 py-2">
            <p className="min-w-0 flex-1 basis-44 text-sm font-black text-emerald-100">
              {held} racha{held > 1 ? "s" : ""} grátis guardado{held > 1 ? "s" : ""}
              <span className="block text-[11px] font-semibold text-emerald-100/70">Quando a lista abrir, use na tela do racha.</span>
            </p>
            <ConfirmActionButton action={returnAction} fields={{}} confirmMessage={`Desfazer um racha grátis guardado e receber ${settings.free_racha_cost} moedas de volta?`} successMessage="Moedas devolvidas." className="inline-flex min-h-9 items-center rounded-lg border border-white/15 px-2.5 text-xs font-bold text-white/75">
                Desfazer
              </ConfirmActionButton>
          </div>
        )}
        {missingRacha === 0 ? (
          <ConfirmActionButton action={buyAction} fields={{}} confirmMessage={`Usar ${settings.free_racha_cost} moedas para resgatar um racha grátis? Ele fica guardado até você usar.`} successMessage="Racha grátis resgatado!" className={`${button} mt-2.5 w-full bg-emerald-400 text-emerald-950`}>
              Resgatar racha grátis ({settings.free_racha_cost} moedas)
            </ConfirmActionButton>
        ) : (
          held === 0 && <Progress balance={balance} price={settings.free_racha_cost} missing={missingRacha} />
        )}
        {held > 0 && !rachas.length && <p className="mt-2 text-[11px] text-white/45">Nenhuma lista aberta agora.</p>}
        {rachas.length > 0 && (held > 0 || rachas.some((racha) => racha.state !== "disponivel")) && (
          <ul className="mt-2.5 space-y-1.5">
            {rachas.map((racha) => (
              <li key={racha.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 px-3 py-1.5">
                <Link href={`/racha/${racha.id}/confirmar`} className="min-w-0 flex-1 py-1.5 text-sm font-bold text-white hover:underline">{racha.label}</Link>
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
        )}
      </Perk>

      <Perk icon={TrendingUp} tone="bg-fuchsia-400/15 text-fuchsia-200" title={`+${settings.boost_percent}% no ranking`} summary="Dura até o racha seguinte" price={settings.boost_cost}
        rules={`Ative antes do racha; só vale se você jogar (senão as moedas voltam) e dura até o racha seguinte. Máximo de ${settings.boost_monthly_limit} por mês. Não vale em racha especial. Não conta para vaga de Copa nem para a Seleção do Mês.`}>
        {boost.inEffect && <p className="mt-2.5 rounded-lg bg-fuchsia-500/15 px-3 py-2 text-xs font-bold text-fuchsia-100">Seu bônus está valendo no ranking agora.</p>}
        {boost.next && boost.activeOnNext ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 text-sm font-bold text-white">Ativado para {boost.next.label}</p>
            <ConfirmActionButton action={cancelBoostAction} fields={{ eventId: boost.next.id }} confirmMessage="Cancelar o bônus e receber as moedas de volta?" successMessage="Bônus cancelado." className={`${button} border border-white/15 text-white/75`}>
                    Cancelar
                  </ConfirmActionButton>
          </div>
        ) : boost.next?.special ? (
          <p className="mt-2.5 text-xs font-semibold text-fuchsia-100">O próximo racha é especial: o bônus não vale nele, porque o 1º e o 2º já ganham +5%.</p>
        ) : boost.next && monthFull ? (
          <p className="mt-2.5 text-xs font-semibold text-white/55">Você já usou o limite deste mês.</p>
        ) : missingBoost > 0 ? (
          <Progress balance={balance} price={settings.boost_cost} missing={missingBoost} />
        ) : boost.next ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 text-sm font-bold text-white">Próximo: {boost.next.label}</p>
            <ConfirmActionButton action={activateAction} fields={{}} confirmMessage={`Usar ${settings.boost_cost} moedas e ativar o bônus para o racha de ${boost.next.label}?`} successMessage="Bônus ativado!" className={`${button} bg-fuchsia-400 text-fuchsia-950`}>
                  Ativar
                </ConfirmActionButton>
          </div>
        ) : (
          <p className="mt-2.5 text-xs text-white/45">Dá para ativar quando o próximo racha do ranking for criado.</p>
        )}
      </Perk>
      </div>

      {store && (
        <section className="space-y-2.5 pt-1">
          <div className="px-0.5">
            <h2 className="text-[11px] font-black uppercase tracking-[0.12em] text-white/45">Visual exclusivo</h2>
            <p className="text-xs text-white/50">Só tem na loja. Comprou, é seu para sempre.</p>
          </div>
          <StoreShelf items={store.items} balance={balance} fullName={store.fullName} avatarUrl={store.avatarUrl} buyAction={store.buyAction} />
        </section>
      )}

      {pricesHref && (
        <Link href={pricesHref} className="flex min-h-11 items-center justify-center rounded-xl border border-white/15 text-xs font-bold text-white/70 hover:bg-white/10">
          Ajustar preços (administração)
        </Link>
      )}
    </>
  );

  const ganhar = (
    <>
      <section>
        <h2 className="mb-1.5 px-0.5 text-[11px] font-black uppercase tracking-[0.12em] text-white/45">Jogando</h2>
        <ul className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
          {earn.map(([Icon, label, value]) => (
            <li key={label} className="flex min-h-11 items-center gap-2.5 px-3 py-2">
              <Icon className="h-4 w-4 shrink-0 text-purple-300" aria-hidden />
              <span className="min-w-0 flex-1 text-[13px] text-white/85">{label}</span>
              <span className="text-sm font-black tabular-nums text-amber-200">+{value}</span>
            </li>
          ))}
        </ul>
      </section>
      <Link href="?aba=missoes" scroll={false} className="flex min-h-14 items-center gap-3 rounded-2xl border border-amber-300/30 bg-amber-300/10 px-3 py-2">
        <Target className="h-5 w-5 shrink-0 text-amber-200" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-black text-white">Quer ganhar mais?</span>
          <span className="block text-[11px] text-white/60">Veja as missões</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-white/40" aria-hidden />
      </Link>
      <p className="px-0.5 text-[11px] leading-relaxed text-white/45">
        O prêmio de 1º lugar é um só por racha, mesmo que ele seja da Liga e especial. As moedas do racha entram sozinhas quando ele é encerrado. Não podem ser compradas, transferidas ou trocadas por dinheiro.
      </p>
    </>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-3 pc:max-w-5xl">
      <section className="liga-card flex items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-br from-[#4b1d9e] via-[#2a0f6b] to-[#12062f] px-4 py-3">
        <CoinImage size={64} className="h-14 w-14 shrink-0 drop-shadow-[0_6px_18px_rgba(246,211,106,0.35)]" />
        <h1 className="min-w-0 flex-1 text-xl font-black uppercase leading-tight tracking-tight text-white [text-shadow:0_0_14px_rgb(216_180_254/0.9)]">{store ? "Loja VPA" : "Moedas VPA"}</h1>
        <p className="shrink-0 text-right">
          <span className="block text-[10px] font-black uppercase tracking-[0.18em] text-amber-200">Saldo</span>
          <span className="block text-3xl font-black leading-none tabular-nums text-white">{balance}</span>
        </p>
      </section>

      <CoinsTabs key={tab} initial={tab} panels={{ comprar, missoes: <MissionList status={missions} settings={settings} />, ganhar }} />

      <details className="group rounded-2xl border border-white/10">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 text-sm font-bold text-white/80 [&::-webkit-details-marker]:hidden">
          <ReceiptText className="h-4 w-4 text-purple-200" aria-hidden />
          <span className="flex-1">Extrato</span>
          <span className="text-xs font-semibold text-white/40">{entries.length ? `${entries.length} lançamento${entries.length > 1 ? "s" : ""}` : "vazio"}</span>
          <ChevronDown className="h-4 w-4 text-white/35 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="border-t border-white/10">
          {entries.length ? (
          <ul className="divide-y divide-white/5">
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
          <p className="p-3 text-sm text-white/55">Suas moedas vão aparecer aqui depois do próximo racha.</p>
        )}
        </div>
      </details>
    </div>
  );
}

/** Uma recompensa: preço à vista, regras recolhidas e a ação embaixo. */
function Perk({ icon: Icon, tone, title, summary, price, rules, children }: { icon: LucideIcon; tone: string; title: string; summary: string; price: number; rules: string; children: ReactNode }) {
  return (
    <article className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
      <div className="flex items-center gap-2.5">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon className="h-5 w-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-black text-white">{title}</h3>
          <p className="truncate text-[11px] text-white/55">{summary}</p>
        </div>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-black/30 py-1 pl-1 pr-2.5 text-sm font-black tabular-nums text-amber-200">
          <CoinImage size={20} className="h-5 w-5" /> {price}
        </span>
      </div>
      {children}
      <details className="group mt-1">
        <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1 text-[11px] font-bold text-white/45 [&::-webkit-details-marker]:hidden">
          Ver regras <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <p className="text-xs leading-relaxed text-white/60">{rules}</p>
      </details>
    </article>
  );
}

/** Quanto falta para poder resgatar. */
function Progress({ balance, price, missing }: { balance: number; price: number; missing: number }) {
  return (
    <div className="mt-2.5">
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
        <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-200" style={{ width: `${Math.min(100, Math.max(0, (balance / price) * 100))}%` }} />
      </div>
      <p className="mt-1 text-[11px] font-semibold text-white/55">Faltam {coins(missing)}</p>
    </div>
  );
}
