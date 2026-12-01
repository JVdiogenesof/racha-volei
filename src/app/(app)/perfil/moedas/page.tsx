import { createClient } from "@/lib/supabase/server";
import { organizerCan, requireProfile } from "@/lib/auth";
import { COIN_ENTRY_COLUMNS, countHeldFreeRachas, getActiveBoosts, getCoinBalance, getCoinSettings, type CoinEntry } from "@/lib/coins";
import { todayStringInFortaleza } from "@/lib/today";
import { CoinsView, type CoinRacha } from "@/components/CoinsView";
import { getMissionStatus } from "@/lib/missions";
import { canSeeStore, getStoreItems } from "@/lib/store";
import { activateBoost, buyFreeRacha, buyStoreItem, cancelBoost, redeemFreeRacha, returnFreeRacha } from "./actions";

const dayLabel = (date: string) =>
  new Date(`${date}T12:00:00-03:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "America/Fortaleza" }).replace(".", "");

/** Moedas VPA: saldo, recompensas e extrato; para quem vê a loja, também os itens de visual. */
export default async function MoedasPage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const { aba } = await searchParams;
  const tab = aba === "missoes" || aba === "ganhar" ? aba : "comprar";
  const profile = await requireProfile();
  if (profile.status !== "approved") {
    return <p className="rounded-2xl border border-white/10 p-6 text-center text-sm text-white/60">As Moedas VPA são para membros aprovados.</p>;
  }
  const supabase = await createClient();
  const storeVisible = canSeeStore(profile);

  const [settings, balance, boosts, { data: entryRows }, { data: openEvents }, { data: nextRows }, held, storeItems] = await Promise.all([
    getCoinSettings(supabase),
    getCoinBalance(supabase, profile.id),
    getActiveBoosts(supabase),
    supabase.from("coin_entries").select(COIN_ENTRY_COLUMNS).eq("profile_id", profile.id).order("created_at", { ascending: false }).limit(60),
    supabase
      .from("events")
      .select("id, date, time, official_list_open, registration_opens_at")
      .eq("community", "court")
      .in("status", ["open", "teams_generated"])
      .eq("pix_payment_enabled", true)
      .gt("price_per_player", 0)
      .gte("date", todayStringInFortaleza())
      .order("date")
      .limit(6),
    supabase.rpc("coin_next_ranking_event"),
    countHeldFreeRachas(supabase, profile.id),
    storeVisible ? getStoreItems(supabase, profile.id) : Promise.resolve([]),
  ]);

  const entries = (entryRows ?? []) as CoinEntry[];
  // Inscrição já aberta (o banco confere de novo no resgate).
  const now = new Date().toISOString();
  const events = (openEvents ?? []).filter((event) => event.official_list_open || (event.registration_opens_at && new Date(event.registration_opens_at).toISOString() <= now));
  const eventIds = events.map((event) => event.id as string);
  const next = (Array.isArray(nextRows) ? nextRows[0] : nextRows) as { id: string | null; date: string; special_rank_bonus: boolean } | null | undefined;

  const [{ data: payments }, { data: attendance }, { data: boostRows }, { data: entryEvents }] = await Promise.all([
    eventIds.length ? supabase.from("payments").select("event_id, paid, payment_source").eq("profile_id", profile.id).in("event_id", eventIds) : Promise.resolve({ data: [] as { event_id: string; paid: boolean; payment_source: string }[] }),
    eventIds.length ? supabase.from("attendance").select("event_id, status").eq("profile_id", profile.id).in("event_id", eventIds) : Promise.resolve({ data: [] as { event_id: string; status: string }[] }),
    supabase.from("coin_entries").select("event_id, events(date)").eq("profile_id", profile.id).eq("kind", "rank_boost").is("voided_at", null),
    entries.some((entry) => entry.event_id)
      ? supabase.from("events").select("id, date").in("id", [...new Set(entries.map((entry) => entry.event_id).filter((id): id is string => Boolean(id)))])
      : Promise.resolve({ data: [] as { id: string; date: string }[] }),
  ]);

  const rachas: CoinRacha[] = events.map((event) => {
    const payment = (payments ?? []).find((row) => row.event_id === event.id);
    const confirmed = (attendance ?? []).some((row) => row.event_id === event.id && row.status === "confirmed");
    const paid = Boolean(payment?.paid) && confirmed;
    return {
      id: event.id as string,
      label: `${dayLabel(event.date as string)}${event.time ? ` · ${String(event.time).slice(0, 5)}` : ""}`,
      state: paid ? (payment!.payment_source === "coin" ? "resgatado" : "pago") : "disponivel",
    };
  });

  const month = next?.id ? next.date.slice(0, 7) : null;
  const usedThisMonth = month
    ? ((boostRows ?? []) as unknown as { events: { date: string } | null }[]).filter((row) => row.events?.date.startsWith(month)).length
    : 0;
  const dateById = new Map((entryEvents ?? []).map((row) => [row.id as string, row.date as string]));

  const missions = await getMissionStatus(supabase, profile, settings);

  return (
    <CoinsView
      tab={tab}
      missions={missions}
      pricesHref={storeVisible && profile.is_organizer && organizerCan(profile, "admin") ? "/admin/moedas" : null}
      store={storeVisible ? { items: storeItems, fullName: profile.full_name, avatarUrl: profile.avatar_url, buyAction: buyStoreItem } : null}
      balance={balance ?? 0}
      settings={settings}
      rachas={rachas}
      held={held}
      buyAction={buyFreeRacha}
      returnAction={returnFreeRacha}
      boost={{
        next: next?.id ? { id: next.id, label: dayLabel(next.date), special: next.special_rank_bonus } : null,
        activeOnNext: Boolean(next?.id && (boostRows ?? []).some((row) => row.event_id === next.id)),
        usedThisMonth,
        inEffect: boosts.has(profile.id),
      }}
      entries={entries.map((entry) => ({
        ...entry,
        eventLabel: entry.event_id && dateById.has(entry.event_id) ? dayLabel(dateById.get(entry.event_id)!) : null,
      }))}
      redeemAction={redeemFreeRacha}
      activateAction={activateBoost}
      cancelBoostAction={cancelBoost}
    />
  );
}
