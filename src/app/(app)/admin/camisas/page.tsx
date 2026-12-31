import { createClient } from "@/lib/supabase/server";
import Link from "@/components/AppLink";
import { ArrowDownRight, ArrowLeft, ArrowLeftRight, ArrowUpRight, CalendarDays, CheckCircle2, ChevronDown, Clock, CircleDollarSign, FileText, Package, PackageCheck, Shirt, FileDown, Wallet, Ruler, User, Users, Search, X } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { FormField } from "@/components/FormField";
import { FormSelect } from "@/components/FormSelect";
import { ShirtProgressBadges } from "@/components/ShirtProgressBadges";
import { ShirtOrderStatusControl } from "@/components/ShirtOrderStatusControl";
import { shirtGroupMatchesView, type ShirtListView, type ShirtOrderStatus } from "@/lib/shirts";
import { requireOrganizer } from "@/lib/auth";
import { todayStringInFortaleza } from "@/lib/today";
import { SHIRT_MODELS, SHIRT_FITS, SHIRT_SIZES, SHIRT_PAYMENT_LABELS, SHIRT_PRICES, SHIRT_BATCH, shirtPayment, shirtOrderTotal, groupShirtOrders, formatShirtNumber, type ShirtFit, type ShirtModel } from "@/lib/shirts";
import { ShirtPaymentButton } from "@/components/ShirtPaymentButton";
import { ShirtOrderExports, type ExportShirtOrder } from "@/components/ShirtOrderExports";
import { DeleteShirtOrderButton } from "@/components/DeleteShirtOrderButton";
import { EditShirtOrderButton } from "@/components/EditShirtOrderButton";
import { ActionForm } from "@/components/ActionForm";
import { addManualShirtFinanceTransaction, deleteShirtOrder, setShirtOrderPaid, updateShirtOrder, setShirtOrderStatus, voidManualShirtFinanceTransaction } from "./actions";
import { COMMUNITY_INFO, getActiveCommunity } from "@/lib/community";
import { fetchAll } from "@/lib/fetchAll";
import { getContacts } from "@/lib/contacts";

type OrderRow = {
  fulfillment_status: ShirtOrderStatus;
  id: string; profile_id: string; community: string; model: ShirtModel; fit: ShirtFit;
  shirt_name: string; shirt_number: number; size: string; quantity: number; paid: boolean; half_paid: boolean; batch: number;
  profiles: { full_name: string; phone: string | null; avatar_url: string | null } | null;
};
type ShirtFinanceRow = { id: string; description: string; amount: string | number; transaction_date: string; profile_id: string | null; payment_stage: string; transaction_type: "income" | "expense"; voided_at: string | null; profiles: { full_name: string } | null };


const LIST_VIEWS = {
  pending: { label: "Pendentes", description: "Sem pagamento registrado", icon: Clock },
  partial: { label: "Parciais", description: "Metade paga ou pagamento misto", icon: CircleDollarSign },
  paid: { label: "Pagos", description: "Todas as peças quitadas", icon: CheckCircle2 },
  ordered: { label: "Na loja", description: "Pedidos enviados à loja", icon: Package },
  delivered: { label: "Entregues", description: "Com peças já entregues", icon: PackageCheck },
  all: { label: "Todos", description: "Todos os pedidos", icon: Users },
} as const;
const TOOLS = {
  exports: { label: "Exportar", description: "Artes e listas por modelo", icon: FileDown },
  finance: { label: "Caixa", description: "Valores e extrato", icon: Wallet },
  production: { label: "Produção", description: "Quantidades por tamanho", icon: Ruler },
} as const;
type View = ShirtListView | keyof typeof TOOLS | "home";
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default async function AdminCamisasPage({ searchParams }: { searchParams: Promise<{ view?: string; status?: string; q?: string; lote?: string }> }) {
  const params = await searchParams;
  const legacy = params.status === "ordered" || params.status === "delivered" ? params.status : params.status === "awaiting_payment" ? "all" : "home";
  const requested = params.view ?? legacy;
  const view: View = Object.hasOwn(LIST_VIEWS, requested) || Object.hasOwn(TOOLS, requested) ? requested as View : "home";
  const listView = Object.hasOwn(LIST_VIEWS, view) ? view as ShirtListView : null;
  await requireOrganizer("admin");
  const requestedBatch = Number(params.lote);
  const batch = Number.isInteger(requestedBatch) && requestedBatch >= 1 && requestedBatch <= SHIRT_BATCH ? requestedBatch : SHIRT_BATCH;
  const batchQuery = batch === SHIRT_BATCH ? "" : `lote=${batch}`;
  const adminHref = (query = "") => {
    const full = [query, batchQuery].filter(Boolean).join("&");
    return full ? `/admin/camisas?${full}` : "/admin/camisas";
  };
  const community = await getActiveCommunity();
  const supabase = await createClient();
  const [ordersResult, financeResult] = await Promise.all([
    supabase.from("shirt_orders")
      .select("id, profile_id, community, model, fit, shirt_name, shirt_number, size, quantity, paid, half_paid, fulfillment_status, batch, profiles!shirt_orders_profile_id_fkey(full_name, avatar_url)")
      .eq("community", community).order("created_at"),
    view === "finance" ? fetchAll((from, to) => supabase.from("shirt_finance_transactions")
      .select("id, description, amount, transaction_date, profile_id, payment_stage, transaction_type, voided_at, profiles!shirt_finance_transactions_profile_id_fkey(full_name)")
      .eq("community", community).order("transaction_date", { ascending: false }).order("created_at", { ascending: false }).order("id").range(from, to))
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (ordersResult.error) throw new Error(ordersResult.error.message);
  if (financeResult.error) throw new Error(financeResult.error.message);
  // O caixa é um só; as listas, a produção e as artes são por lote.
  const orderRows = (ordersResult.data ?? []) as unknown as OrderRow[];
  const contacts = await getContacts(supabase, orderRows.map((order) => order.profile_id));
  const allOrders = orderRows.map((order) => ({ ...order, profiles: order.profiles && { ...order.profiles, phone: contacts.get(order.profile_id)?.phone ?? null } }));
  const orders = allOrders.filter((order) => order.batch === batch);
  const shirtTransactions = (financeResult.data ?? []) as unknown as ShirtFinanceRow[];
  const groups = groupShirtOrders(orders);
  const totalOrdered = allOrders.reduce((sum, order) => sum + shirtOrderTotal(order), 0);
  const activeShirtTransactions = shirtTransactions.filter((transaction) => !transaction.voided_at);
  const totalReceived = activeShirtTransactions.filter((transaction) => transaction.transaction_type === "income").reduce((sum, transaction) => sum + Number(transaction.amount), 0);
  const totalSpent = activeShirtTransactions.filter((transaction) => transaction.transaction_type === "expense").reduce((sum, transaction) => sum + Number(transaction.amount), 0);
  const shirtCashTotal = totalReceived - totalSpent;
  const shirtProfiles = [...new Map(allOrders.map((order) => [order.profile_id, order.profiles])).entries()]
    .map(([id, profile]) => ({ id, fullName: profile?.full_name ?? "Sem nome" })).sort((first, second) => first.fullName.localeCompare(second.fullName, "pt-BR"));
  const today = todayStringInFortaleza();
  const query = (params.q ?? "").trim().toLocaleLowerCase("pt-BR");
  const paymentPriority = { paid: 0, half: 1, mixed: 1, pending: 2 } as const;
  const selected = listView ? groups.filter((g) => shirtGroupMatchesView(g, listView) &&
    (!query || g.items.some((o) => (o.profiles?.full_name ?? "").toLocaleLowerCase("pt-BR").includes(query) || o.shirt_name.toLocaleLowerCase("pt-BR").includes(query))))
    .sort((first, second) => paymentPriority[first.payment] - paymentPriority[second.payment]) : [];
  const exportOrders: ExportShirtOrder[] = view === "exports" ? orders.map((o) => ({
    fullName: o.profiles?.full_name ?? "Sem nome", phone: o.profiles?.phone ?? "",
    model: o.model, fit: o.fit, shirtName: o.shirt_name, shirtNumber: o.shirt_number,
    size: o.size, quantity: o.quantity, paid: o.paid, half_paid: o.half_paid,
    fulfillment_status: o.fulfillment_status,
  })) : [];
  const title = listView ? LIST_VIEWS[listView].label : view === "home" ? "Camisas" : TOOLS[view as keyof typeof TOOLS].label;
  return <div className="space-y-4">
    <header>
      {view !== "home" && <Link href={adminHref()} className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm text-purple-200"><ArrowLeft className="h-4 w-4" />Voltar às camisas</Link>}
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-500/15 text-purple-200"><Shirt className="h-5 w-5" /></span>
        <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-widest text-purple-300">Camisas VPA · {COMMUNITY_INFO[community].shortLabel}</p>
          <h1 className="text-2xl font-black">{title}</h1></div>
      </div>
      <p className="mt-2 text-xs text-white/50">{view === "home" ? `${groups.length} pessoas · ${orders.reduce((sum, o) => sum + o.quantity, 0)} peças. Escolha o que deseja consultar.` : listView ? LIST_VIEWS[listView].description + ". Toque na pessoa para ver e gerenciar o pedido." : TOOLS[view as keyof typeof TOOLS].description}</p>
    </header>

    {view !== "finance" && <nav aria-label="Lote das camisas" className="flex gap-2">
      {Array.from({ length: SHIRT_BATCH }, (_, index) => SHIRT_BATCH - index).map((number) => {
        const query = [view === "home" ? "" : `view=${view}`, number === SHIRT_BATCH ? "" : `lote=${number}`].filter(Boolean).join("&");
        return <Link key={number} href={query ? `/admin/camisas?${query}` : "/admin/camisas"} aria-current={number === batch ? "page" : undefined} className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm font-bold ${number === batch ? "bg-purple-500 text-white" : "bg-white/5 text-white/65 hover:bg-white/10"}`}>
          Lote {number}{number === SHIRT_BATCH ? " (atual)" : ""}
        </Link>;
      })}
    </nav>}

    {view === "home" && <nav aria-label="Áreas das camisas" className="grid grid-cols-3 gap-2 sm:gap-3">
      {(Object.entries(LIST_VIEWS) as [ShirtListView, typeof LIST_VIEWS[ShirtListView]][]).map(([key, config]) => {
        const Icon = config.icon;
        const count = groups.filter((g) => shirtGroupMatchesView(g, key)).length;
        const green = key === "paid" || key === "delivered";
        return <Link key={key} href={adminHref(`view=${key}`)} className={`flex min-h-28 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition hover:bg-white/10 ${green ? "border-emerald-300/20 bg-emerald-500/[0.08] text-emerald-200" : "border-white/10 bg-white/[0.035] text-purple-200"}`}>
          <Icon className="h-6 w-6" /><span className="text-xl font-black">{count}</span><span className="text-xs font-semibold">{config.label}</span>
        </Link>;
      })}
      {Object.entries(TOOLS).map(([key, config]) => <Link key={key} href={adminHref(`view=${key}`)} className="flex min-h-24 min-w-0 flex-col items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.035] p-2 text-center text-purple-200 hover:bg-white/10"><config.icon className="h-6 w-6" /><span className="text-xs font-semibold">{config.label}</span></Link>)}
    </nav>}

    {view === "finance" && <section className="space-y-4">
    <div className="flex items-center justify-between gap-3"><div><h2 className="font-black text-white">Caixa das camisas</h2><p className="mt-1 text-xs text-white/45">Valores exclusivos desta coleção.</p></div><span className="rounded-full bg-purple-400/10 px-3 py-1.5 text-[10px] font-black uppercase text-purple-200">Caixa separado</span></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[["Valor dos pedidos", totalOrdered.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })],
        ["Já recebido", totalReceived.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })],
        ["No caixa agora", shirtCashTotal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })],
        ["Falta receber", (totalOrdered - totalReceived).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })]].map(([label, value]) =>
        <div key={label} className="min-w-0 rounded-xl border border-white/10 bg-white/5 p-3"><p className="truncate text-xl font-black sm:text-2xl">{value}</p><p className="text-xs text-white/55">{label}</p></div>)}
    </div>
    <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5"><div className="flex items-center gap-2"><CircleDollarSign className="h-5 w-5 text-purple-300" /><div><h3 className="font-black text-white">Nova movimentação manual</h3><p className="text-xs text-white/45">Registre uma entrada, como a parte paga pelo Vidal, ou uma saída deste caixa.</p></div></div>
      <ActionForm action={addManualShirtFinanceTransaction} successMessage="Movimentação das camisas registrada!" resetOnSuccess className="mt-4 grid gap-3 sm:grid-cols-2">
        <FormSelect label="Tipo" icon={ArrowLeftRight} name="transactionType"><option value="income">Entrada</option><option value="expense">Saída</option></FormSelect>
        <FormSelect label="Pessoa" icon={User} optional name="profileId" defaultValue=""><option value="">Sem pessoa vinculada</option>{shirtProfiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.fullName}</option>)}</FormSelect>
        <FormField label="Valor" icon={CircleDollarSign} name="amount" inputMode="decimal" required placeholder="0,00" />
        <FormField label="Data" icon={CalendarDays} type="date" name="transactionDate" defaultValue={today} required />
        <div className="sm:col-span-2"><FormField label="Descrição" icon={FileText} name="description" maxLength={160} required placeholder="Ex.: Vidal pagou parte das camisas" /></div>
        <button type="submit" className="min-h-11 rounded-xl bg-purple-500 px-4 text-sm font-black text-white transition hover:bg-purple-400 sm:col-span-2">Registrar movimentação</button>
      </ActionForm>
    </div>
    <details className="rounded-2xl border border-purple-300/15 bg-purple-500/[0.04] p-4">
      <summary className="cursor-pointer font-bold text-purple-100">Extrato exclusivo das camisas ({activeShirtTransactions.length})</summary>
      <div className="mt-3 divide-y divide-white/10">{shirtTransactions.length ? shirtTransactions.slice(0, 80).map((transaction) => <div key={transaction.id} className={`flex items-center gap-3 py-3 ${transaction.voided_at ? "opacity-40" : ""}`}><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${transaction.transaction_type === "income" ? "bg-emerald-400/10 text-emerald-300" : "bg-red-400/10 text-red-300"}`}>{transaction.transaction_type === "income" ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-white">{transaction.profiles?.full_name ?? "Caixa das camisas"}</p><p className="mt-0.5 text-xs text-white/45">{transaction.description} · {new Date(`${transaction.transaction_date}T12:00:00`).toLocaleDateString("pt-BR")}{transaction.payment_stage === "manual" ? " · Manual" : ""}{transaction.voided_at ? " · Estornado" : ""}</p></div><strong className={`shrink-0 ${transaction.transaction_type === "income" ? "text-emerald-300" : "text-red-300"}`}>{transaction.transaction_type === "income" ? "+" : "−"}{Number(transaction.amount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong>{!transaction.voided_at && transaction.payment_stage === "manual" && <ActionForm action={voidManualShirtFinanceTransaction} successMessage="Movimentação estornada."><input type="hidden" name="transactionId" value={transaction.id} /><button type="submit" title="Estornar movimentação" className="grid h-8 w-8 place-items-center rounded-full text-white/30 hover:bg-red-400/10 hover:text-red-300"><X className="h-3.5 w-3.5" /></button></ActionForm>}</div>) : <p className="py-4 text-center text-sm text-white/40">Nenhuma movimentação de camisa registrada.</p>}</div>
    </details>

    </section>}
    {view === "production" && <section>
    <details open className="rounded-2xl border border-white/10 p-4">
      <summary className="cursor-pointer font-bold">Resumo para produção</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{(["tank", "sleeve"] as ShirtModel[]).flatMap((model) =>
        (Object.keys(SHIRT_FITS) as ShirtFit[]).map((fit) => {
          const items = orders.filter((o) => o.model === model && o.fit === fit);
          if (!items.length) return null;
          return <div key={model + fit} className="rounded-xl bg-white/5 p-3"><p className="font-bold">{SHIRT_MODELS[model].label} · {SHIRT_FITS[fit]}</p>
            <div className="mt-2 flex flex-wrap gap-3">{SHIRT_SIZES.map((size) => <span key={size} className="text-sm text-white/65">{size}: {items.filter((o) => o.size === size).reduce((n, o) => n + o.quantity, 0)}</span>)}</div></div>;
        }))}</div>
    </details>

    </section>}
    {view === "exports" && <ShirtOrderExports orders={exportOrders} community={community} batch={batch} />}
    {listView && <section className="space-y-3">
      <form action="/admin/camisas" className="flex gap-2">
        <input type="hidden" name="view" value={listView} />
        <input type="hidden" name="lote" value={batch} />
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Buscar pessoa ou nome na camisa</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
          <input type="search" name="q" defaultValue={params.q ?? ""} placeholder="Buscar pessoa..." className="field pl-9" />
        </label>
        <button type="submit" aria-label="Buscar pedido" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 transition hover:bg-white/10"><Search className="h-4 w-4" /></button>
      </form>
      <p className="text-xs text-white/45">{selected.length} {selected.length === 1 ? "pessoa" : "pessoas"} · Peças da mesma pessoa ficam juntas.</p>
      <div className="grid items-start gap-2 lg:grid-cols-2">{selected.map((group) => {
          const person = group.items[0].profiles;
          const groupTotal = group.items.reduce((sum, order) => sum + shirtOrderTotal(order), 0);
          const groupReceived = group.items.reduce((sum, order) => sum + (order.paid ? shirtOrderTotal(order) : order.half_paid ? shirtOrderTotal(order) / 2 : 0), 0);

          const allDelivered = group.items.every((o) => o.fulfillment_status === "delivered");
          return <details key={group.profileId} className={`group min-w-0 self-start overflow-hidden rounded-2xl border ${group.payment === "paid" || allDelivered ? "border-emerald-300/25 bg-emerald-500/[0.06]" : "border-white/10 bg-white/[0.035]"}`}>
            <summary className="flex cursor-pointer list-none items-center gap-3 p-3 [&::-webkit-details-marker]:hidden">
              <Avatar src={person?.avatar_url} name={person?.full_name ?? "Atleta"} />
              <div className="min-w-0 flex-1">
                <h3 className="break-words text-sm font-bold text-white">{person?.full_name ?? "Sem nome"}</h3>
                <p className="mb-2 mt-0.5 text-xs text-white/45">{group.items.reduce((n, o) => n + o.quantity, 0)} peças · {money(groupTotal)}</p>
                <ShirtProgressBadges items={group.items} />
              </div>
              <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-white/45 transition group-open:rotate-180" />
            </summary>
            <div className="border-t border-white/10 px-3 pb-3">

            <p className="mt-1 text-xs text-white/45">{person?.phone ?? "Telefone não informado"} · {group.items.reduce((n, o) => n + o.quantity, 0)} peças</p>
            <ul className="my-3 divide-y divide-white/10">{group.items.map((order) => <li key={order.id} className="space-y-2 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-purple-200">{SHIRT_MODELS[order.model].label} · {SHIRT_FITS[order.fit]}</p>
                <p className="mt-1 break-words">{order.shirt_name.toUpperCase()} · Nº {formatShirtNumber(order.shirt_number)} · {order.size} · Qtd. {order.quantity}</p>
                <p className="mt-1 text-xs text-white/55">{SHIRT_PAYMENT_LABELS[shirtPayment(order)]} · {order.quantity} × {SHIRT_PRICES[order.model].toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} = {shirtOrderTotal(order).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
                <div className="mt-2"><ShirtProgressBadges items={[order]} /></div>
                <ShirtOrderStatusControl orderId={order.id} status={order.fulfillment_status} hasPayment={order.paid || order.half_paid} label={`${person?.full_name ?? "Atleta"} · ${SHIRT_MODELS[order.model].label}`} action={setShirtOrderStatus} />
              </div>
              <div className="flex items-center justify-end gap-2">
                <EditShirtOrderButton fullName={person?.full_name ?? "Atleta"} order={{ id: order.id, model: order.model, fit: order.fit, shirtName: order.shirt_name, shirtNumber: order.shirt_number, size: order.size, quantity: order.quantity }} action={updateShirtOrder} />
                <DeleteShirtOrderButton orderId={order.id} fullName={person?.full_name ?? "Atleta"} model={SHIRT_MODELS[order.model].label} action={deleteShirtOrder} />
              </div>
            </li>)}</ul>
            <div className="mb-3 grid grid-cols-3 gap-2 rounded-xl bg-black/15 p-3 text-center"><div><p className="text-[9px] font-bold uppercase text-white/35">Total</p><p className="mt-1 text-sm font-black text-white">{groupTotal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p></div><div><p className="text-[9px] font-bold uppercase text-white/35">Recebido</p><p className="mt-1 text-sm font-black text-emerald-300">{groupReceived.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p></div><div><p className="text-[9px] font-bold uppercase text-white/35">Falta</p><p className="mt-1 text-sm font-black text-amber-200">{(groupTotal - groupReceived).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p></div></div>
            <ShirtPaymentButton profileId={group.profileId} orderIds={group.items.map((o) => o.id)} fullName={person?.full_name ?? "Atleta"} payment={group.payment} action={setShirtOrderPaid} />
            </div>
          </details>;

      })}</div>
      {!selected.length && <p className="rounded-2xl border border-dashed border-white/15 p-6 text-center text-sm text-white/50">Nenhum pedido nesta lista{query ? " com esse nome" : ""}.</p>}
    </section>}
  </div>;
}
