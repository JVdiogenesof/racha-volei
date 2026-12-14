"use server";

import { userError } from "@/lib/userError";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/auth";
import { SHIRT_MODELS, SHIRT_FITS, SHIRT_ORDERS_OPEN, SHIRT_BATCH, isValidShirtSize, type ShirtFit, type ShirtModel } from "@/lib/shirts";
import { getActiveCommunity } from "@/lib/community";

export type ShirtOrderState = { status: "idle" | "success" | "error"; message: string };

export async function saveShirtOrder(
  _previousState: ShirtOrderState,
  formData: FormData,
): Promise<ShirtOrderState> {
  if (!SHIRT_ORDERS_OPEN) return { status: "error", message: "Os pedidos de camisa estão encerrados no momento." };
  const profile = await requireMember();
  const supabase = await createClient();
  const community = await getActiveCommunity();
  const model = String(formData.get("model") ?? "") as ShirtModel;
  const shirtName = String(formData.get("shirtName") ?? "").trim();
  const shirtNumberText = String(formData.get("shirtNumber") ?? "").trim();
  const size = String(formData.get("size") ?? "").toUpperCase();
  const quantity = Number(formData.get("quantity"));
  const fit = String(formData.get("fit") ?? "");
  if (!(fit === "regular" || fit === "female")) return { status: "error", message: "Escolha a modelagem." };

  if (!(model in SHIRT_MODELS)) return { status: "error", message: "Escolha um modelo de camisa." };
  if (!shirtName || shirtName.length > 20) return { status: "error", message: "O nome deve ter entre 1 e 20 caracteres." };
  if (!/^\d{1,2}$/.test(shirtNumberText)) return { status: "error", message: "Escolha um número entre 0 e 99." };
  if (!isValidShirtSize(model, fit as ShirtFit, size)) return { status: "error", message: "Escolha um tamanho válido para este modelo." };
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) return { status: "error", message: "A quantidade deve ficar entre 1 e 20." };

  const { data: existing, error: lookupError } = await supabase
    .from("shirt_orders")
    .select("id, paid, half_paid, fulfillment_status")
    .eq("profile_id", profile.id)
    .eq("model", model)
    .eq("community", community)
    .eq("batch", SHIRT_BATCH)
    .maybeSingle();
  if (lookupError) return { status: "error", message: lookupError.message };
  if (existing && existing.fulfillment_status !== "awaiting_payment") return { status: "error", message: "Pedido enviado à loja ou entregue. Fale com um organizador para ajustar." };
  if (existing?.paid || existing?.half_paid) return { status: "error", message: "Este pedido já foi pago e não pode mais ser alterado." };

  const values = {
    fit,
    shirt_name: shirtName,
    shirt_number: Number(shirtNumberText),
    size,
    quantity,
    updated_at: new Date().toISOString(),
  };
  const result = existing
    ? await supabase.from("shirt_orders").update(values).eq("id", existing.id).eq("profile_id", profile.id).eq("community", community).eq("paid", false).eq("half_paid", false).eq("fulfillment_status", "awaiting_payment").select("id")
    : await supabase.from("shirt_orders").insert({ ...values, profile_id: profile.id, model, community, batch: SHIRT_BATCH }).select("id");

  if (result.error) return { status: "error", message: result.error.message };
  if (!result.data?.length) return { status: "error", message: "O pedido mudou. Atualize a página antes de tentar novamente." };
  revalidatePath("/camisas");
  revalidatePath("/admin/camisas");
  return {
    status: "success",
    message: existing ? `Pedido do modelo ${SHIRT_MODELS[model].label} atualizado!` : `Pedido do modelo ${SHIRT_MODELS[model].label} confirmado!`,
  };
}

export async function cancelShirtOrder(formData: FormData) {
  const profile = await requireMember();
  const supabase = await createClient();
  const community = await getActiveCommunity();
  const orderId = String(formData.get("orderId") ?? "");
  const { data, error } = await supabase
    .from("shirt_orders")
    .delete()
    .eq("id", orderId)
    .eq("profile_id", profile.id)
    .eq("community", community)
    .eq("paid", false).eq("half_paid", false).eq("fulfillment_status", "awaiting_payment").select("id");
  if (error) throw userError(error.message);
  if (!data?.length) throw userError("Este item não pode ser cancelado. Atualize a página.");
  revalidatePath("/camisas");
  revalidatePath("/admin/camisas");
}

export async function updateShirtFit(formData: FormData) {
  const profile = await requireMember();
  const community = await getActiveCommunity();
  const fit = String(formData.get("fit"));
  if (!Object.hasOwn(SHIRT_FITS, fit) || fit === "unspecified") throw userError("Escolha Feminina ou Tradicional.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("shirt_orders")
    .update({ fit, updated_at: new Date().toISOString() })
    .eq("id", String(formData.get("orderId"))).eq("profile_id", profile.id).eq("community", community)
    .eq("fulfillment_status", "awaiting_payment").select("id").maybeSingle();
  if (error) throw userError(error.message);
  if (!data) throw userError("Pedido enviado à loja, entregue ou não encontrado. Fale com um organizador.");
  revalidatePath("/camisas");
  revalidatePath("/admin/camisas");
}
