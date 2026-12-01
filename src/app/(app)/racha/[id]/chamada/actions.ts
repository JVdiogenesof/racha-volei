"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizer } from "@/lib/auth";
import { userError } from "@/lib/userError";

/** Marca ou desmarca quem chegou no horário. O banco credita ou desfaz as moedas. */
export async function setPunctual(eventId: string, profileIds: string[], arrived: boolean) {
  const organizer = await requireOrganizer("lists");
  const supabase = await createClient();
  // Ninguém marca a si mesmo.
  const ids = [...new Set(profileIds)].filter((id) => id !== organizer.id).slice(0, 100);
  if (!ids.length) throw userError("Outro organizador precisa marcar você.");
  const { error } = arrived
    ? await supabase.from("event_punctual").upsert(ids.map((profile_id) => ({ event_id: eventId, profile_id, marked_by: organizer.id })), { onConflict: "event_id,profile_id", ignoreDuplicates: true })
    : await supabase.from("event_punctual").delete().eq("event_id", eventId).in("profile_id", ids);
  if (error) throw userError(error.message);
  revalidatePath(`/racha/${eventId}/chamada`);
}
