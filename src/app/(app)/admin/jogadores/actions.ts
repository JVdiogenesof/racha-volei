"use server";

import { userError } from "@/lib/userError";

import { revalidatePath } from "next/cache";
import { expireSharedRanking } from "@/lib/sharedRead";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizer } from "@/lib/auth";
import { SKILL_CATEGORIES } from "@/lib/scoring";
import { RATING_WEIGHTS_ID } from "@/lib/ratings";

export async function setOrganizerRatings(formData: FormData) {
  const organizer = await requireOrganizer("admin");
  const supabase = await createClient();
  const profileId = String(formData.get("profileId"));
  const eventId = String(formData.get("eventId") ?? "");

  const values = Object.fromEntries(
    SKILL_CATEGORIES.map((category) => [category, Number(formData.get(category) ?? 2.5)]),
  );
  if (Object.values(values).some((value) => !Number.isFinite(value) || value < 0 || value > 5)) {
    throw userError("As notas precisam estar entre 0 e 5.");
  }

  const rows = SKILL_CATEGORIES.map((category) => ({
    profile_id: profileId,
    category,
    value: values[category],
    rated_by: organizer.id,
    updated_at: new Date().toISOString(),
  }));

  const { error } = await supabase
    .from("organizer_ratings")
    .upsert(rows, { onConflict: "profile_id,category" });

  if (error) throw userError(error.message);
  revalidatePath("/admin/jogadores");
  if (eventId) {
    revalidatePath(`/racha/${eventId}/confirmar`);
    revalidatePath(`/racha/${eventId}/times`);
  }
}

export async function updatePlayerProfile(formData: FormData) {
  await requireOrganizer("admin");
  const supabase = await createClient();
  const profileId = String(formData.get("profileId"));
  const fullName = String(formData.get("fullName") ?? "").trim();
  const nicknameBadge = String(formData.get("nicknameBadge") ?? "").trim().slice(0, 40) || null;

  if (!fullName) throw userError("O nome não pode ficar em branco.");

  const { data: updated, error } = await supabase
    .from("profiles")
    .update({ full_name: fullName, nickname_badge: nicknameBadge })
    .eq("id", profileId)
    .eq("status", "approved")
    .select("id")
    .maybeSingle();
  if (error) throw userError(error.message);
  if (!updated) throw userError("Jogador não encontrado ou sem acesso completo.");

  revalidatePath("/admin/jogadores");
  revalidatePath("/admin/reserva");
  revalidatePath("/jogadores");
  revalidatePath("/ranking");
  revalidatePath("/racha");
  revalidatePath("/");
}

/** Troca a posição da pessoa entre levantador e atacante. */
export async function setPlayerPosition(formData: FormData) {
  await requireOrganizer("admin");
  const supabase = await createClient();
  const profileId = String(formData.get("profileId"));
  const position = String(formData.get("position"));
  if (position !== "setter" && position !== "attacker") throw userError("Posição inválida.");

  const { data: updated, error } = await supabase
    .from("profiles")
    .update({ is_setter: position === "setter" })
    .eq("id", profileId)
    .eq("status", "approved")
    .select("id")
    .maybeSingle();
  if (error) throw userError(error.message);
  if (!updated) throw userError("Jogador não encontrado ou sem acesso completo.");

  revalidatePath("/admin/jogadores");
  revalidatePath("/jogadores");
  revalidatePath("/perfil");
  revalidatePath("/racha");
  revalidatePath("/");
}

/** Quem indicou a pessoa: vale moedas para quem chamou (o banco confere e credita). */
export async function setInvitedBy(formData: FormData) {
  await requireOrganizer("admin");
  const supabase = await createClient();
  const profileId = String(formData.get("profileId"));
  const invitedBy = String(formData.get("invitedBy") ?? "") || null;
  const { error } = await supabase.from("profiles").update({ invited_by: invitedBy }).eq("id", profileId);
  if (error) throw userError(error.message);
  revalidatePath("/admin/jogadores");
}

export async function removeMember(formData: FormData) {
  const organizer = await requireOrganizer("admin");
  const supabase = await createClient();
  const profileId = String(formData.get("profileId"));

  if (profileId === organizer.id) {
    throw userError("Você não pode remover a si mesmo.");
  }

  const { data: target } = await supabase
    .from("profiles")
    .select("is_organizer")
    .eq("id", profileId)
    .maybeSingle();
  if (target?.is_organizer) {
    throw userError("Não dá pra remover outro organizador por aqui.");
  }

  const { error } = await supabase.from("profiles").update({ status: "removed" }).eq("id", profileId);
  if (error) throw userError(error.message);
  expireSharedRanking();
  revalidatePath("/admin/jogadores");
  revalidatePath("/jogadores");
  revalidatePath("/ranking");
}

export async function restoreMember(formData: FormData) {
  await requireOrganizer("admin");
  const supabase = await createClient();
  const profileId = String(formData.get("profileId"));

  // A contagem de faltas recomeça agora: sem isso, quem foi removido pela
  // regra voltaria com o streak ainda em 6+ e seria removido de novo assim
  // que o próximo racha fosse finalizado.
  const { data: restored, error } = await supabase
    .from("profiles")
    .update({
      status: "approved",
      absence_removed_at: null,
      absence_counts_from: new Date().toISOString(),
    })
    .eq("id", profileId)
    .in("status", ["removed", "suspended"])
    .select("id")
    .maybeSingle();

  if (error) throw userError(error.message);
  if (!restored) throw userError("Essa pessoa não está mais removida ou suspensa.");

  expireSharedRanking();
  revalidatePath("/admin/jogadores");
  revalidatePath("/jogadores");
  revalidatePath("/ranking");
  revalidatePath("/");
}

export async function setRatingWeights(formData: FormData) {
  await requireOrganizer("admin");
  const supabase = await createClient();

  const selfWeight = Number(formData.get("selfWeight") ?? 0.4);
  const organizerWeight = Number(formData.get("organizerWeight") ?? 0.6);

  const { error } = await supabase.from("rating_weights").upsert({
    id: RATING_WEIGHTS_ID,
    self_weight: selfWeight,
    organizer_weight: organizerWeight,
    updated_at: new Date().toISOString(),
  });

  if (error) throw userError(error.message);
  revalidatePath("/admin/jogadores");
}
