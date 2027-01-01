import { cache } from "react";
/**
 * Moeda VPA. As regras que criam, gastam e devolvem moedas ficam no banco
 * (supabase/migrations/20261129230000_moeda_vpa.sql); aqui só se lê e se mostra.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export const COIN_PATH = "/perfil/moedas";

/** Abas da tela das moedas (?aba=missoes abre direto nas missões). */
export type CoinTab = "comprar" | "missoes" | "ganhar";

export type CoinSettings = {
  presence: number;
  champion: number;
  /** Ganhar o pré-torneio vale mais que os outros primeiros lugares. */
  pre_champion: number;
  special_champion: number;
  mvp: number;
  survey: number;
  free_racha_cost: number;
  boost_cost: number;
  boost_percent: number;
  boost_monthly_limit: number;
  missions_start: string;
  month_goal: number;
  month_reward: number;
  weekend_reward: number;
  /** Acertar o palpite do time campeão. */
  guess_reward: number;
  punctual_reward: number;
  /** Minutos depois do início do racha em que ainda conta como no horário. */
  punctual_grace_minutes: number;
  profile_reward: number;
  referral_reward: number;
  referral_goal: number;
  ach_gold: number;
  ach_platinum: number;
  ach_diamond: number;
  ach_ruby: number;
  ach_legend: number;
};

export type CoinEntry = {
  id: string;
  kind: "presence" | "champion" | "mvp" | "survey" | "copa_champion" | "adjust" | "free_racha" | "rank_boost" | "store_item" | "punctual" | "mission_month" | "mission_weekend" | "profile_complete" | "referral" | "achievement" | "satisfaction" | "guess";
  amount: number;
  event_id: string | null;
  note: string | null;
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
  /** Racha grátis perdido: não volta. */
  locked: boolean;
};

export const COIN_KIND_LABEL: Record<CoinEntry["kind"], string> = {
  presence: "Jogou o racha",
  champion: "Campeão do racha",
  mvp: "MVP do racha",
  guess: "Acertou o time campeão",
  survey: "Pesquisa dos times",
  satisfaction: "Pesquisa de satisfação",
  copa_champion: "Campeão da Copa VPA",
  adjust: "Ajuste da administração",
  free_racha: "Racha grátis",
  rank_boost: "Bônus no ranking",
  store_item: "Compra na Loja VPA",
  punctual: "Chegou no horário",
  mission_month: "Missão do mês",
  mission_weekend: "Fim de semana completo",
  profile_complete: "Perfil completo",
  referral: "Chamou uma pessoa nova",
  achievement: "Conquista nova",
};

export const COIN_ENTRY_COLUMNS = "id, kind, amount, event_id, note, created_at, voided_at, void_reason, locked";

/** Rachas grátis já resgatados e ainda não usados. */
export async function countHeldFreeRachas(supabase: SupabaseClient, profileId: string) {
  const { count, error } = await supabase
    .from("coin_entries")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .eq("kind", "free_racha")
    .eq("locked", false)
    .is("event_id", null)
    .is("voided_at", null);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Situação de um racha grátis no extrato: guardado, usado ou perdido. */
export function freeRachaState(entry: Pick<CoinEntry, "kind" | "event_id" | "voided_at" | "locked">) {
  if (entry.kind !== "free_racha" || entry.voided_at) return null;
  return entry.locked ? "perdido" : entry.event_id ? "usado" : "guardado";
}

/** Saldo atual; null se não der para ler (o cabeçalho simplesmente não mostra). */
export const getCoinBalance = cache(loadCoinBalance);

async function loadCoinBalance(supabase: SupabaseClient, profileId: string): Promise<number | null> {
  const { data, error } = await supabase.rpc("coin_balance", { p_profile_id: profileId });
  return error ? null : Number(data ?? 0);
}

export const getCoinSettings = cache(loadCoinSettings);

async function loadCoinSettings(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("coin_settings")
    .select("presence, champion, pre_champion, special_champion, mvp, survey, free_racha_cost, boost_cost, boost_percent, boost_monthly_limit, missions_start, month_goal, month_reward, weekend_reward, guess_reward, punctual_reward, punctual_grace_minutes, profile_reward, referral_reward, referral_goal, ach_gold, ach_platinum, ach_diamond, ach_ruby, ach_legend")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as CoinSettings;
}

/** Quem está com o bônus de ranking valendo agora → percentual. */
export async function getActiveBoosts(supabase: SupabaseClient) {
  const { data, error } = await supabase.rpc("active_rank_boosts");
  if (error) return new Map<string, number>();
  return new Map(((data ?? []) as { profile_id: string; percent: number }[]).map((row) => [row.profile_id, row.percent]));
}

/**
 * Índice com o bônus aplicado, só para MOSTRAR o ranking. Vaga de copa, seleção
 * do mês e sorteios continuam usando o índice sem bônus.
 */
export function boostedIndex(index: number, percent: number | undefined) {
  return percent ? Math.round(index * (1 + percent / 100) * 10) / 10 : index;
}
