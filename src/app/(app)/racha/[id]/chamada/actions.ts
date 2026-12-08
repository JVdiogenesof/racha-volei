"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizer } from "@/lib/auth";
import { userError } from "@/lib/userError";

/** Horário de chegada de quem foi marcado; `late` é calculado pelo banco (15 min de tolerância). */
export type Arrival = { at: string | null; late: boolean };

/** Marca ou desmarca quem chegou. O banco guarda a hora, decide se está atrasado e credita ou desfaz as moedas. */
export async function setPunctual(eventId: string, profileIds: string[], arrived: boolean): Promise<Record<string, Arrival>> {
  const organizer = await requireOrganizer("lists");
  const supabase = await createClient();
  // Ninguém marca a si mesmo.
  const ids = [...new Set(profileIds)].filter((id) => id !== organizer.id).slice(0, 100);
  if (!ids.length) throw userError("Outro organizador precisa marcar você.");
  if (!arrived) {
    const { error } = await supabase.from("event_punctual").delete().eq("event_id", eventId).in("profile_id", ids);
    if (error) throw userError(error.message);
    revalidatePath(`/racha/${eventId}/chamada`);
    return {};
  }
  const { error } = await supabase.from("event_punctual").upsert(ids.map((profile_id) => ({ event_id: eventId, profile_id, marked_by: organizer.id })), { onConflict: "event_id,profile_id", ignoreDuplicates: true });
  if (error) throw userError(error.message);
  const { data } = await supabase.from("event_punctual").select("profile_id, arrived_at, late").eq("event_id", eventId).in("profile_id", ids);
  revalidatePath(`/racha/${eventId}/chamada`);
  return Object.fromEntries((data ?? []).map((row) => [row.profile_id as string, { at: row.arrived_at as string | null, late: Boolean(row.late) }]));
}

/** Ajusta a hora de chegada (HH:MM, horário de Fortaleza, no dia do racha) quando a marcação foi feita depois. */
export async function setArrivalTime(eventId: string, profileId: string, time: string): Promise<Arrival> {
  await requireOrganizer("lists");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw userError("Informe um horário válido.");
  const supabase = await createClient();
  const { data: event } = await supabase.from("events").select("date").eq("id", eventId).maybeSingle();
  if (!event) throw userError("Racha não encontrado.");
  const arrivedAt = new Date(`${event.date}T${time}:00-03:00`).toISOString();
  const { data, error } = await supabase.from("event_punctual").update({ arrived_at: arrivedAt }).eq("event_id", eventId).eq("profile_id", profileId).select("arrived_at, late").maybeSingle();
  if (error) throw userError(error.message);
  if (!data) throw userError("Marque a pessoa antes de ajustar o horário.");
  revalidatePath(`/racha/${eventId}/chamada`);
  return { at: data.arrived_at as string | null, late: Boolean(data.late) };
}
