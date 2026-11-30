"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { userError } from "@/lib/userError";

/** As funções do banco devolvem o motivo em português quando recusam. */
async function run(fn: string, args: Record<string, string>, success: string) {
  await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) throw userError(error.message);
  revalidatePath("/", "layout");
  return success;
}

export async function buyFreeRacha() {
  return run("buy_free_racha", {}, "Racha grátis resgatado! Use quando a lista abrir.");
}

export async function returnFreeRacha() {
  return run("return_free_racha", {}, "Racha grátis desfeito: moedas devolvidas.");
}

export async function redeemFreeRacha(formData: FormData) {
  return run("redeem_free_racha", { p_event_id: String(formData.get("eventId")) }, "Racha grátis resgatado! Você está confirmado(a).");
}

export async function buyStoreItem(formData: FormData) {
  return run("buy_store_item", { p_item_id: String(formData.get("itemId")) }, "Comprado! O item é seu: é só usar no seu visual.");
}

export async function activateBoost() {
  return run("activate_rank_boost", {}, "Bônus ativado! Ele vale se você jogar esse racha.");
}

export async function cancelBoost(formData: FormData) {
  return run("cancel_rank_boost", { p_event_id: String(formData.get("eventId")) }, "Bônus cancelado e moedas devolvidas.");
}
