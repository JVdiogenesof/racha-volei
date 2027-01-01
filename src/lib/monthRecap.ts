import type { SupabaseClient } from "@supabase/supabase-js";
import type { Community } from "@/lib/community";
import { statsFor, type SideStats } from "@/lib/comparePlayers";
import { getPlayedMatches } from "@/lib/playedMatches";

/** Retrospectiva pessoal de um mês já terminado, calculada na hora com os jogos do mês. */
type Mate = { name: string; games: number; wins: number };
export type MonthRecap = SideStats & {
  monthKey: string;
  totalRachas: number;
  losses: number;
  /** Com quem mais venceu no mesmo time. */
  partner: Mate | null;
  /** Quem mais enfrentou (`wins` = vezes em que a pessoa ganhou dele). */
  rival: Mate | null;
  coins: number;
};

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** Primeiro mês com jogos lançados no app. */
const FIRST_MONTH = "2026-09";

export function shiftMonth(monthKey: string, by: number) {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + by, 1)).toISOString().slice(0, 7);
}

export function monthName(monthKey: string) {
  return MONTHS[Number(monthKey.slice(5, 7)) - 1];
}

/** Mês pedido no endereço, se já terminou; senão, o último mês completo. `today` é a data de Fortaleza. */
export function resolveRecapMonth(requested: string | null | undefined, today: string) {
  const last = shiftMonth(today.slice(0, 7), -1);
  const valid = requested && /^\d{4}-(0[1-9]|1[0-2])$/.test(requested) && requested >= FIRST_MONTH && requested <= last;
  const monthKey = valid ? requested : last;
  return { monthKey, previous: monthKey > FIRST_MONTH ? shiftMonth(monthKey, -1) : null, next: monthKey < last ? shiftMonth(monthKey, 1) : null };
}

export async function getMonthRecap(supabase: SupabaseClient, community: Community, profileId: string, monthKey: string): Promise<MonthRecap> {
  const before = `${shiftMonth(monthKey, 1)}-01`;
  const [played, { data: coinRows }] = await Promise.all([
    getPlayedMatches(supabase, community, { from: `${monthKey}-01`, before }),
    // Só o que foi ganho; compras e ajustes negativos não entram.
    supabase.from("coin_entries").select("amount").eq("profile_id", profileId).gt("amount", 0).is("voided_at", null).gte("created_at", `${monthKey}-01T00:00:00-03:00`).lt("created_at", `${before}T00:00:00-03:00`),
  ]);
  const stats = statsFor(played, profileId);
  const mates = new Map<string, { games: number; wins: number }>();
  const rivals = new Map<string, { games: number; wins: number }>();
  const add = (map: typeof mates, id: string, won: boolean) => {
    const row = map.get(id) ?? { games: 0, wins: 0 };
    row.games += 1;
    if (won) row.wins += 1;
    map.set(id, row);
  };
  for (const { winners, losers } of played.matches) {
    const won = winners.includes(profileId);
    if (!won && !losers.includes(profileId)) continue;
    for (const id of new Set(won ? winners : losers)) if (id !== profileId) add(mates, id, won);
    for (const id of new Set(won ? losers : winners)) add(rivals, id, won);
  }
  const partner = [...mates].filter(([, row]) => row.wins > 0).sort((x, y) => y[1].wins - x[1].wins || x[1].games - y[1].games || x[0].localeCompare(y[0]))[0];
  const rival = [...rivals].sort((x, y) => y[1].games - x[1].games || x[1].wins - y[1].wins || x[0].localeCompare(y[0]))[0];
  const ids = [partner?.[0], rival?.[0]].filter((id): id is string => Boolean(id));
  const { data: people } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const mate = (entry: typeof partner | undefined): Mate | null => {
    const name = entry && (people ?? []).find((person) => person.id === entry[0])?.full_name;
    return entry && name ? { name, ...entry[1] } : null;
  };
  return {
    ...stats,
    monthKey,
    totalRachas: played.events.length,
    losses: stats.games - stats.wins,
    partner: mate(partner),
    rival: mate(rival),
    coins: (coinRows ?? []).reduce((sum, row) => sum + row.amount, 0),
  };
}
