import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Votação da galera para o Destaque e palpite do time campeão. Todas as regras
 * (quem pode, prazo, contagem, moedas) ficam no banco:
 * supabase/migrations/20270101100000_votacao_destaque_e_palpite.sql.
 * Se a leitura falhar, o cartão só não aparece: nada aqui pode derrubar a tela.
 */

/** Quanto tempo a votação fica aberta depois de encerrar o racha (igual ao banco). */
export const MVP_POLL_HOURS = 24;
export const MVP_MAX_PICKS = 2;

export type MvpPollState = {
  open: boolean;
  closes_at: string;
  outcome: "decided" | "tie" | "few_votes" | "organizer" | null;
  can_vote: boolean;
  my_votes: string[];
  voters: number;
  /** Só a organização recebe a apuração. */
  tally: { profile_id: string; votes: number }[] | null;
};

export type GuessState = {
  open: boolean;
  closes_at: string | null;
  can_guess: boolean;
  my_team_id: string | null;
  reward: number;
  /** Palpites por time; vazio enquanto a pessoa ainda pode palpitar e não palpitou. */
  counts: Record<string, number> | null;
  champions: string[];
  winners: string[];
};

export async function getMvpPoll(supabase: SupabaseClient, eventId: string): Promise<MvpPollState | null> {
  const { data, error } = await supabase.rpc("mvp_poll_state", { p_event_id: eventId });
  return error ? null : (data as MvpPollState | null);
}

export async function getGuessState(supabase: SupabaseClient, eventId: string): Promise<GuessState | null> {
  const { data, error } = await supabase.rpc("champion_guess_state", { p_event_id: eventId });
  return error ? null : (data as GuessState | null);
}

const TZ = "America/Fortaleza";

/** "14:32", no horário de Fortaleza. */
export function hourLabel(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
}

/** "segunda às 12:40", no horário de Fortaleza. */
export function dayHourLabel(iso: string) {
  const day = new Date(iso).toLocaleDateString("pt-BR", { weekday: "long", timeZone: TZ }).replace("-feira", "");
  return `${day} às ${hourLabel(iso)}`;
}
