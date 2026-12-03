import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Quantas vagas garantidas do Lote 2 cada racha já tem confirmadas. Só devolve
 * números (não mostra quem), então qualquer pessoa logada pode ler. Se a
 * consulta falhar, as telas caem no Lote 1 configurado, sem ajuste.
 */
export async function getLote2HeldByEvent(supabase: SupabaseClient, eventIds: string[]): Promise<Map<string, number>> {
  const held = new Map<string, number>();
  if (!eventIds.length) return held;
  const { data } = await supabase.rpc("event_lote2_held_counts", { p_event_ids: eventIds });
  for (const row of (data ?? []) as { event_id: string; held: number }[]) held.set(row.event_id, row.held);
  return held;
}
