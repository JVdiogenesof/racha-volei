import Link from "@/components/AppLink";
import { Award, Medal, BarChart3, Bell, CalendarPlus, ChevronRight, Clock, MapPin, Phone, Shirt, Users, WalletCards, UserCog, Scale, Coins, Star, type LucideIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { organizerCan, requireOrganizer } from "@/lib/auth";
import { COMMUNITY_INFO, getActiveCommunity } from "@/lib/community";
import { todayStringInFortaleza } from "@/lib/today";
import { canSeeStore } from "@/lib/store";
import { FINANCE_TAB_ENABLED } from "@/lib/adminFeatures";

function formatDay(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
}

export default async function AdminPainelPage() {
  const organizer = await requireOrganizer();
  const isFull = organizerCan(organizer, "admin");
  const canArts = organizerCan(organizer, "arts");
  const supabase = await createClient();
  const community = await getActiveCommunity();
  const today = todayStringInFortaleza();

  const empty = Promise.resolve({ count: 0, data: [] as { id: string; title: string; due_date: string | null }[] });
  const [{ data: nextEvents }, reserve, neverContacted, shirts, reminders] = await Promise.all([
    supabase
      .from("events")
      .select("id, date, time, location, num_teams, team_size, max_players, status, is_pre_torneio, registration_opens_at")
      .eq("community", community)
      .gte("date", today)
      .in("status", ["open", "teams_generated"])
      .order("date", { ascending: true })
      .limit(1),
    isFull ? supabase.from("reserve_list").select("id", { count: "exact", head: true }).contains("communities", [community]) : empty,
    isFull ? supabase.from("reserve_list").select("id", { count: "exact", head: true }).contains("communities", [community]).eq("contacted", false) : empty,
    isFull ? supabase.from("shirt_orders").select("id", { count: "exact", head: true }).eq("community", community).eq("paid", false) : empty,
    isFull && FINANCE_TAB_ENABLED ? supabase.from("finance_reminders").select("id, title, due_date").eq("community", community).eq("completed", false).order("due_date", { ascending: true, nullsFirst: false }).limit(3) : empty,
  ]);

  const next = nextEvents?.[0] ?? null;
  let confirmed = 0;
  if (next) {
    const { count } = await supabase.from("attendance").select("id", { count: "exact", head: true }).eq("event_id", next.id).eq("status", "confirmed");
    confirmed = count ?? 0;
  }
  const capacity = next ? next.max_players ?? next.num_teams * next.team_size : 0;
  const fill = capacity > 0 ? Math.min(100, Math.round((confirmed / capacity) * 100)) : 0;
  const opensLater = next?.registration_opens_at && new Date(next.registration_opens_at) > new Date();

  const pending: { href: string; icon: LucideIcon; title: string; detail: string; tone: string }[] = [];
  if ((neverContacted.count ?? 0) > 0) pending.push({ href: "/admin/reserva", icon: Phone, title: `${neverContacted.count} ${neverContacted.count === 1 ? "cadastro nunca chamado" : "cadastros nunca chamados"}`, detail: "Chame antes do próximo racha", tone: "text-emerald-300" });
  if ((shirts.count ?? 0) > 0) pending.push({ href: "/admin/camisas", icon: Shirt, title: `${shirts.count} ${shirts.count === 1 ? "pedido de camisa" : "pedidos de camisa"} sem pagamento completo`, detail: "Veja pendentes e parciais", tone: "text-amber-300" });
  for (const reminder of reminders.data ?? []) {
    pending.push({ href: "/admin/financas", icon: Bell, title: reminder.title, detail: reminder.due_date ? `Prazo ${formatDay(reminder.due_date)}` : "Agenda financeira", tone: "text-amber-300" });
  }

  const allShortcuts: { href: string; icon: LucideIcon; title: string; detail: string; area: "lists" | "arts" | "admin" }[] = [
    { href: "/racha", icon: CalendarPlus, title: "Criar racha", detail: "Agora na aba Rachas", area: "lists" },
    { href: "/admin/ranking", icon: Award, title: "Ajustar ranking", detail: "Corrigir presença e vitórias", area: "admin" },
    { href: "/admin/financas", icon: WalletCards, title: "Finanças", detail: "Caixa e saldos", area: "admin" },
    { href: "/admin/jogadores", icon: UserCog, title: "Pessoas", detail: "Notas, presenças e faltas", area: "admin" },
    { href: "/admin/medalhas", icon: Medal, title: "Medalhas", detail: "Entregar troféus de torneios e eventos", area: "admin" },
    { href: "/admin/moedas", icon: Coins, title: canSeeStore(organizer) ? "Moedas e Loja" : "Moedas VPA", detail: canSeeStore(organizer) ? "Preços, saldos e ajustes" : "Saldos e ajustes", area: "admin" },
    { href: "/admin/pesquisa", icon: Scale, title: "Pesquisa dos times", detail: "Quem já respondeu", area: "admin" },
    { href: "/admin/avaliacao", icon: Star, title: "Pesquisa de satisfação", detail: "Notas e comentários", area: "admin" },
    { href: "/admin/resumo", icon: BarChart3, title: "Resumo mensal", detail: "Artes prontas pra postar", area: "arts" },
  ];
  const shortcuts = allShortcuts.filter((item) => (item.href !== "/admin/financas" || FINANCE_TAB_ENABLED) && (item.area === "lists" || (item.area === "arts" ? canArts : isFull)));

  return (
    <div className="space-y-4">
      <header>
        <p className="inline-block rounded-md bg-[#c6f432] px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.12em] text-[#1b0b47]">Administração · {COMMUNITY_INFO[community].shortLabel}</p>
        <h1 className="mz-titulo mt-1 text-4xl text-white">Painel</h1>
      </header>

      <section className="mz-bloco mz-lima grid gap-2.5 p-4">
        {next ? (
          <>
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black uppercase">
              <span className="rounded-md bg-[#1b0b47] px-2 py-1 text-[#c6f432]">Próximo racha</span>
              {next.is_pre_torneio && <span className="rounded-md bg-[#ffd23f] px-2 py-1">Pré-torneio</span>}
              {opensLater && <span className="ml-auto rounded-md border-2 border-[#1b0b47] px-2 py-0.5">Inscrição ainda não abriu</span>}
            </div>
            <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <strong className="mz-titulo text-3xl">{formatDay(next.date)}{next.time ? ` · ${next.time.slice(0, 5)}` : ""}</strong>
              {next.location && <span className="inline-flex items-center gap-1 text-xs font-bold"><MapPin className="h-3.5 w-3.5" />{next.location}</span>}
            </p>
            <div>
              <div className="mb-1.5 flex items-end justify-between text-xs font-black"><span>Lista confirmada</span><strong className="font-anton text-2xl font-normal leading-none">{confirmed}{capacity ? ` / ${capacity}` : ""}</strong></div>
              <div className="h-2.5 overflow-hidden rounded-full bg-[#1b0b47]/20"><div className="h-full rounded-full bg-[#1b0b47]" style={{ width: `${fill}%` }} /></div>
            </div>
            <div className="flex gap-2">
              <Link href={`/racha/${next.id}`} className="mz-botao flex-1 text-sm"><Users className="h-4 w-4" />Gerenciar lista</Link>
              <Link href="/racha" className="mz-botao mz-botao-claro text-sm">Rachas</Link>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#1b0b47] text-[#c6f432]"><Clock className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1"><p className="font-black">Nenhum racha agendado</p><p className="text-xs font-bold">Crie o próximo racha pra abrir a lista.</p></div>
            <Link href="/racha" className="mz-botao shrink-0 text-sm">Criar</Link>
          </div>
        )}
      </section>

      {isFull && <section className="grid grid-cols-3 gap-1.5">
        <Tile label="Na reserva" value={reserve.count ?? 0} href="/admin/reserva" color="mz-azul" />
        <Tile label="Nunca chamados" value={neverContacted.count ?? 0} href="/admin/reserva" color="mz-coral" />
        <Tile label="Camisas a receber" value={shirts.count ?? 0} href="/admin/camisas" color="mz-amarelo" />
      </section>}

      {isFull && <section className="space-y-1.5">
        <h2 className="mz-titulo pt-1 text-2xl text-white">Pendências</h2>
        {pending.length ? pending.map((item, index) => (
          <Link key={`${item.href}-${index}`} href={item.href} className="flex min-w-0 items-center gap-3 rounded-2xl bg-[#1b0b47] px-3 py-2.5 transition hover:brightness-125">
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/10 ${item.tone}`}><item.icon className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1"><strong className="block truncate text-[13px] text-white">{item.title}</strong><span className="block truncate text-[11px] text-white/50">{item.detail}</span></span>
            <ChevronRight className="h-4 w-4 shrink-0 text-white/30" />
          </Link>
        )) : <p className="rounded-2xl bg-[#1b0b47] px-3 py-4 text-center text-sm font-bold text-white/80">Tudo em dia por aqui.</p>}
      </section>}

      <section className="space-y-1.5">
        <h2 className="mz-titulo pt-1 text-2xl text-white">Atalhos</h2>
        <div className="grid grid-cols-2 gap-2">
          {shortcuts.map((item, index) => (
            <Link key={item.href} href={item.href} className={`mz-bloco ${SHORTCUT_COLORS[index % SHORTCUT_COLORS.length]} grid min-w-0 content-start gap-2 p-3 active:scale-[0.99]`}>
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#1b0b47] text-white"><item.icon className="h-5 w-5" /></span>
              <span><strong className="block text-sm font-black">{item.title}</strong><span className="block text-[11px] font-bold leading-snug opacity-80">{item.detail}</span></span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

const SHORTCUT_COLORS = ["mz-amarelo", "mz-azul", "mz-coral", "mz-roxo", "mz-laranja", "mz-lima"];

function Tile({ label, value, href, color }: { label: string; value: number; href: string; color: string }) {
  return (
    <Link href={href} className={`mz-bloco ${color} min-w-0 px-1.5 py-2.5 text-center active:scale-[0.99]`}>
      <strong className="block font-anton text-3xl font-normal leading-none tabular-nums">{value}</strong>
      <span className="mt-1 block text-[9px] font-black uppercase leading-tight tracking-wide">{label}</span>
    </Link>
  );
}
