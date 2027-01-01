"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { userError } from "@/lib/userError";

/** Voto da galera para o Destaque. O banco confere quem pode votar e o prazo. */
export async function castMvpVotes(formData: FormData) {
  await requireProfile();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const picks = formData.getAll("candidateId").map(String).filter(Boolean);
  const { error } = await supabase.rpc("cast_mvp_votes", { p_event_id: eventId, p_candidates: picks });
  if (error) throw userError(error.message);
  revalidatePath(`/racha/${eventId}/resumo`);
}

/** Palpite do time campeão. O banco confere a presença, o time e o prazo. */
export async function saveChampionGuess(formData: FormData) {
  await requireProfile();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const { error } = await supabase.rpc("save_champion_guess", { p_event_id: eventId, p_team_id: String(formData.get("teamId")) });
  if (error) throw userError(error.message);
  revalidatePath(`/racha/${eventId}/times`);
}
