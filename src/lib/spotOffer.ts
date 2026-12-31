import type { SupabaseClient } from "@supabase/supabase-js";
import { sendPushToProfiles } from "@/lib/push";

/**
 * Chama a próxima pessoa da fila (se houver vaga) e avisa por notificação: sem
 * o aviso, a oferta de 1h vencia sem a pessoa ver. Devolve quem foi chamado.
 */
export async function offerNextSpot(supabase: SupabaseClient, eventId: string): Promise<string | null> {
  const { data: offeredProfileId, error } = await supabase.rpc("advance_spot_offer", { p_event_id: eventId });
  if (error) console.error("[fila] Não foi possível avançar a fila", error.message);
  if (!offeredProfileId) return null;
  const { data: event } = await supabase.from("events").select("date").eq("id", eventId).maybeSingle();
  const dateLabel = event ? new Date(`${event.date}T00:00:00`).toLocaleDateString("pt-BR") : "";
  await sendPushToProfiles(supabase, [offeredProfileId as string], {
    title: "Abriu uma vaga pra você!",
    body: `Alguém desistiu do racha de ${dateLabel}. Você tem 1h pra pagar e garantir a vaga.`,
    url: `/racha/${eventId}/confirmar`,
  });
  return offeredProfileId as string;
}
