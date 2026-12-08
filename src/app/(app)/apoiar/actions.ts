"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizer } from "@/lib/auth";
import { userError } from "@/lib/userError";
import { readEventFields } from "@/lib/eventFields";

export async function createDonationCampaign(formData: FormData) {
  const organizer = await requireOrganizer("admin");
  const fields = readEventFields(formData);

  const supabase = await createClient();
  const { error } = await supabase.from("donation_campaigns").insert({ ...fields, created_by: organizer.id });
  if (error) {
    console.error("[doacao-campanha] Falha ao criar", error.message);
    throw userError("Não foi possível criar o evento.");
  }
  revalidatePath("/apoiar");
  revalidatePath("/");
}

export async function updateDonationCampaign(formData: FormData) {
  await requireOrganizer("admin");
  const id = String(formData.get("campaignId") ?? "");
  if (!id) throw userError("Evento inválido.");
  const fields = readEventFields(formData);

  const supabase = await createClient();
  const { error } = await supabase
    .from("donation_campaigns")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) {
    console.error("[doacao-campanha] Falha ao editar", error.message);
    throw userError("Não foi possível salvar o evento.");
  }
  revalidatePath("/apoiar");
  revalidatePath("/");
}

export async function setDonationCampaignActive(formData: FormData) {
  await requireOrganizer("admin");
  const id = String(formData.get("campaignId") ?? "");
  const active = String(formData.get("active")) === "true";
  if (!id) throw userError("Campanha inválida.");
  const supabase = await createClient();
  const { error } = await supabase
    .from("donation_campaigns")
    .update({ active, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("is_general", false);
  if (error) {
    console.error("[doacao-campanha] Falha ao mudar status", error.message);
    throw userError("Não foi possível mudar a campanha.");
  }
  revalidatePath("/apoiar");
  revalidatePath("/");
  return active ? "Campanha reaberta!" : "Campanha encerrada.";
}
