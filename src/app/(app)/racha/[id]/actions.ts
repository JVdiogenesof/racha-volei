"use server";

import { userError } from "@/lib/userError";

import { revalidatePath } from "next/cache";
import { expireSharedRanking } from "@/lib/sharedRead";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizer } from "@/lib/auth";
import { sendPushToProfiles } from "@/lib/push";
import { getMvpPoll } from "@/lib/rachaPlay";
import { applyAttendancePolicy } from "@/lib/attendancePolicy";
import type { Community } from "@/lib/community";
import { COPA_PATH, settleCupAfterEventFinished } from "@/lib/copaVpa";

export async function startEvent(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));

  const { data: event } = await supabase
    .from("events")
    .select("official_list_open, status")
    .eq("id", eventId)
    .maybeSingle();
  if (!event?.official_list_open) {
    throw userError("Abra a lista oficial antes de iniciar o evento.");
  }
  if (event.status !== "open" && event.status !== "teams_generated") {
    throw userError("Esse racha não pode mais ser iniciado.");
  }

  const { error } = await supabase
    .from("events")
    .update({ status: "in_progress" })
    .eq("id", eventId)
    .in("status", ["open", "teams_generated"]);
  if (error) throw userError(error.message);

  revalidatePath(`/racha/${eventId}`);
  revalidatePath("/racha");
}

export async function finishEvent(formData: FormData) {
  const organizer = await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));

  const { data: finishedEvent, error } = await supabase
    .from("events")
    .update({ status: "finished" })
    .eq("id", eventId)
    .neq("status", "finished")
    .neq("status", "cancelled")
    .select("id, community")
    .maybeSingle();
  if (error) throw userError(error.message);
  if (!finishedEvent) throw userError("Esse racha já foi finalizado ou cancelado.");

  await applyAttendancePolicy(supabase, finishedEvent.community as Community);

  // Última classificatória da copa: com o racha encerrado o Índice está final e as vagas do ranking saem.
  try {
    await settleCupAfterEventFinished(supabase, eventId, organizer.id);
  } catch (error) {
    console.error("[copa] Não foi possível distribuir as vagas do ranking ao encerrar o racha", error);
  }

  const { data: organizers } = await supabase
    .from("profiles")
    .select("id")
    .eq("is_organizer", true)
    .neq("id", organizer.id);
  await sendPushToProfiles(
    supabase,
    (organizers ?? []).map((p) => p.id),
    { title: "Racha finalizado!", body: "A galera tem 24h para votar no Destaque. Acompanhe a votação ou escolha você.", url: `/racha/${eventId}/mvp` },
  );
  const [{ data: players }, poll] = await Promise.all([
    supabase.from("attendance").select("profile_id").eq("event_id", eventId).eq("status", "confirmed"),
    getMvpPoll(supabase, eventId),
  ]);
  if (poll?.open) {
    const organizerIds = new Set((organizers ?? []).map((p) => p.id));
    await sendPushToProfiles(
      supabase,
      (players ?? []).map((row) => row.profile_id).filter((playerId) => !organizerIds.has(playerId)),
      { title: "Quem foi o Destaque do racha? 🏆", body: "Vote em até 2 jogadores. A votação fica aberta por 24h.", url: `/racha/${eventId}/resumo` },
    );
  }

  expireSharedRanking();
  revalidatePath(`/racha/${eventId}`);
  revalidatePath(`/racha/${eventId}/mvp`);
  revalidatePath("/racha");
  revalidatePath("/admin/jogadores");
  revalidatePath(COPA_PATH);
}

