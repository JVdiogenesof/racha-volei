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
