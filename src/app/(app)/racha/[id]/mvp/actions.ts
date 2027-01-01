"use server";

import { userError } from "@/lib/userError";

import { revalidatePath } from "next/cache";
import { expireSharedRanking } from "@/lib/sharedRead";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizer } from "@/lib/auth";
import { sendPushToProfiles } from "@/lib/push";
import { getEventPlayers } from "@/lib/eventPlayers";

const SLOT_COLUMN = { "1": "mvp_profile_id", "2": "mvp_profile_id_2" } as const;

export async function setMvp(formData: FormData) {
  const organizer = await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const profileId = String(formData.get("profileId"));
  const slot = String(formData.get("slot") ?? "1") as "1" | "2";
  const column = SLOT_COLUMN[slot];

  const { data: event } = await supabase
    .from("events")
    .select("status, date, mvp_profile_id, mvp_profile_id_2")
    .eq("id", eventId)
    .maybeSingle();
  if (event?.status !== "finished") {
    throw userError("Só dá pra escolher o Jogador Destaque depois que o racha for finalizado.");
  }

  const otherSlotValue = slot === "1" ? event.mvp_profile_id_2 : event.mvp_profile_id;
  if (otherSlotValue === profileId) {
    throw userError("Essa pessoa já foi escolhida como o outro Jogador Destaque desse racha.");
  }

  const { data: attendanceRows } = await supabase
    .from("attendance")
    .select("profile_id, status")
    .eq("event_id", eventId);
  if (!(await getEventPlayers(supabase, eventId)).some((person) => person.profileId === profileId)) {
    throw userError("O Jogador Destaque precisa ser alguém que jogou esse racha.");
  }

  const { error } = await supabase.from("events").update({ [column]: profileId }).eq("id", eventId);
  if (error) throw userError(error.message);

  const { data: destaqueProfile } = await supabase.from("profiles").select("full_name").eq("id", profileId).maybeSingle();
  const dateLabel = new Date(`${event.date}T00:00:00`).toLocaleDateString("pt-BR");
  const confirmedIds = attendanceRows?.filter((a) => a.status === "confirmed").map((a) => a.profile_id) ?? [];
  await sendPushToProfiles(
    supabase,
    confirmedIds.filter((id) => id !== organizer.id),
    {
      title: "Jogador Destaque escolhido! 🏆",
      body: `${destaqueProfile?.full_name ?? "Alguém"} foi eleito Jogador Destaque do racha de ${dateLabel}!`,
      url: `/racha/${eventId}/mvp`,
    },
  );

  expireSharedRanking();
  revalidatePath(`/racha/${eventId}/mvp`);
  revalidatePath(`/racha/${eventId}/resumo`);
  revalidatePath("/ranking");
  revalidatePath("/historico");
}

export async function clearMvp(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const slot = String(formData.get("slot") ?? "1") as "1" | "2";
  const column = SLOT_COLUMN[slot];

  const { error } = await supabase.from("events").update({ [column]: null }).eq("id", eventId);
  if (error) throw userError(error.message);
  expireSharedRanking();
  revalidatePath(`/racha/${eventId}/mvp`);
  revalidatePath(`/racha/${eventId}/resumo`);
  revalidatePath("/ranking");
  revalidatePath("/historico");
}
