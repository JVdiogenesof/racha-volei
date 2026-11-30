"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizer } from "@/lib/auth";
import { userError } from "@/lib/userError";

export async function adjustCoins(formData: FormData) {
  await requireOrganizer("admin");
  const profileId = String(formData.get("profileId") ?? "");
  const amount = Number(formData.get("amount"));
  const reason = String(formData.get("reason") ?? "");
  if (!profileId) throw userError("Escolha a pessoa.");
  if (!Number.isInteger(amount)) throw userError("Informe um número inteiro de moedas.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_coins", { p_profile_id: profileId, p_amount: amount, p_reason: reason });
  if (error) throw userError(error.message);
  revalidatePath("/", "layout");
  return "Ajuste registrado.";
}

export async function setStorePrices(formData: FormData) {
  await requireOrganizer("admin");
  const price = (name: string) => {
    const value = Number(formData.get(name));
    if (!Number.isInteger(value) || value < 1 || value > 10000) throw userError("Cada preço precisa ser um número inteiro entre 1 e 10000.");
    return value;
  };
  const items = formData.getAll("itemId").map(String).map((id) => ({ id, price: price(`price:${id}`), active: formData.get(`active:${id}`) === "on" }));
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_store_prices", { p_free_racha: price("freeRacha"), p_boost: price("boost"), p_items: items });
  if (error) throw userError(error.message);
  revalidatePath("/", "layout");
  return "Preços atualizados.";
}
