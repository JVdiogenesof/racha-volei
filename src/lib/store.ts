/**
 * Loja VPA. Preço, posse e compra ficam no banco
 * (supabase/migrations/20261201000000_loja_vpa.sql); aqui só se lê.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CosmeticKind } from "./cosmetics";

export const STORE_NAME = "Loja VPA";

// Por enquanto a loja está fechada: só JV e Vidal veem. Para abrir para todos,
// mudar aqui e a função public.store_open_for no banco.
const STORE_VIEWER_IDS = new Set([
  "ea6c4b3a-a774-4ccd-a705-c14220193812", // JV
  "8048d01b-6fca-4b92-afb4-22677d392d47", // Vidal
]);

export function canSeeStore(profile: { id: string }): boolean {
  return STORE_VIEWER_IDS.has(profile.id);
}

export type StoreItem = { id: string; kind: CosmeticKind; refId: string; name: string; price: number; owned: boolean };

/** Chaves "loja:<tipo>:<id>" dos itens que a pessoa já comprou. */
export async function getOwnedStoreUnlocks(supabase: SupabaseClient, profileId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("coin_entries")
    .select("item_id")
    .eq("profile_id", profileId)
    .eq("kind", "store_item")
    .is("voided_at", null);
  return error ? [] : (data ?? []).map((row) => `loja:${row.item_id as string}`);
}

/** Vitrine: o que está à venda, mais o que a pessoa já tem. */
export async function getStoreItems(supabase: SupabaseClient, profileId: string): Promise<StoreItem[]> {
  const [{ data, error }, owned] = await Promise.all([
    supabase.from("store_items").select("id, kind, ref_id, name, price, active").order("sort_order"),
    getOwnedStoreUnlocks(supabase, profileId),
  ]);
  if (error) throw new Error(error.message);
  const mine = new Set(owned);
  return (data ?? [])
    .filter((row) => row.active || mine.has(`loja:${row.id}`))
    .map((row) => ({ id: row.id, kind: row.kind as CosmeticKind, refId: row.ref_id, name: row.name, price: row.price, owned: mine.has(`loja:${row.id}`) }));
}
