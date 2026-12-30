import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sharedRead } from "@/lib/sharedRead";

/**
 * Leituras do racha que são iguais para todos os membros, reaproveitadas por
 * poucos segundos na memória do servidor. Na abertura da lista, 80 pessoas
 * abrindo a mesma tela viram uma leitura no banco em vez de 80.
 *
 * - Só para quem é membro aprovado: visitante e convidado enxergam menos coisas
 *   (regras do banco) e não podem receber nem preencher a cópia dos membros.
 * - A organização sempre lê na hora (`share` falso).
 * - Nada daqui é de uma pessoa só: a situação de quem está vendo é lida à parte.
 */
const LIST_TTL_MS = 3_000;
export const SLOW_TTL_MS = 30_000;

export type Viewer = { status: string; is_organizer: boolean };

export const canShare = (viewer: Viewer) => viewer.status === "approved" && !viewer.is_organizer;

type Result = { error: unknown };

/** Leitura com erro serve só para esta tela: nunca fica guardada. */
export function shareResult<T extends Result>(share: boolean, key: string, load: () => PromiseLike<T>, ttlMs = LIST_TTL_MS): Promise<T> {
  const run = async () => await load();
  return share ? sharedRead(key, ttlMs, run, { complete: (result) => !result.error }) : run();
}

export const EVENT_LIST_COLUMNS =
  "profile_id, status, confirmed_at, uses_newcomer_spot, uses_setter_spot, profiles(full_name, avatar_url, avatar_frame, is_setter, status)";

/**
 * Lista do racha. A linha da própria pessoa vem sempre direto do banco: quem
 * acabou de pagar tem que se ver na lista, mesmo que a cópia tenha 3 segundos.
 */
export async function readEventList(supabase: SupabaseClient, share: boolean, eventId: string, profileId: string) {
  const readAll = () =>
    supabase.from("attendance").select(EVENT_LIST_COLUMNS).eq("event_id", eventId).order("confirmed_at", { ascending: true });
  if (!share) return readAll();
  const [list, mine] = await Promise.all([
    shareResult(true, `lista:${eventId}`, readAll),
    supabase.from("attendance").select(EVENT_LIST_COLUMNS).eq("event_id", eventId).eq("profile_id", profileId).maybeSingle(),
  ]);
  if (list.error || mine.error) return { data: null, error: list.error ?? mine.error };
  const others = (list.data ?? []).filter((row) => row.profile_id !== profileId);
  const data = mine.data ? [...others, mine.data] : others;
  // Mesma ordem do banco: quem entrou primeiro, e sem horário por último.
  const when = (row: { confirmed_at: string | null }) => row.confirmed_at ?? "9";
  data.sort((a, b) => (when(a) < when(b) ? -1 : when(a) > when(b) ? 1 : 0));
  return { data, error: null };
}
