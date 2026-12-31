import "server-only";
import { after } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { getMercadoPagoOrder, isApprovedMercadoPagoOrder } from "@/lib/mercadoPago";
import { notifyPixSettled } from "@/lib/listNotifications";
import { settleApprovedCupOrder } from "@/lib/copaConfirm";
import { settleApprovedDonationOrder } from "@/lib/donations";
import { userError } from "@/lib/userError";

/**
 * Confere o pedido no Mercado Pago e, se já foi pago, conclui a reserva
 * (confirma a pessoa na lista). Serve ao webhook e à conferência feita pela
 * própria tela, então o pagamento não depende só do aviso do provedor.
 */
export async function settleMercadoPagoOrder(orderId: string): Promise<"paid" | "pending" | "unknown"> {
  const order = await getMercadoPagoOrder(orderId);
  if (!isApprovedMercadoPagoOrder(order)) return "pending";

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw userError("SUPABASE_SERVICE_ROLE_KEY ausente.");
  const supabase = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: intent, error: intentError } = await supabase
    .from("event_payment_intents")
    .select("id, status")
    .eq("provider", "mercado_pago")
    .eq("provider_order_id", orderId)
    .maybeSingle();
  if (intentError) return "unknown";
  // Não é cobrança de racha: pode ser a confirmação de presença da Copa VPA.
  if (!intent) {
    if ((await settleApprovedCupOrder(orderId)) !== "unknown") return "paid";
    // Nem racha nem Copa: pode ser uma doação da aba Apoiar.
    return (await settleApprovedDonationOrder(orderId)) === "unknown" ? "unknown" : "paid";
  }
  // Já processado (inclusive quem depois desistiu, pediu reembolso ou passou a
  // vaga): o Mercado Pago reenvia o aviso e não há nada a fazer.
  if (["paid", "credited", "cancelled_late", "refund_requested", "transferred"].includes(intent.status)) return "paid";

  const { error } = await supabase.rpc("complete_event_pix_payment", {
    p_intent_id: intent.id,
    p_provider_order_id: orderId,
  });
  if (error?.message.includes("reserva já expirou")) {
    const { error: creditError } = await supabase.rpc("credit_late_event_pix_payment", {
      p_intent_id: intent.id,
      p_provider_order_id: orderId,
    });
    if (creditError) throw new Error(creditError.message);
  } else if (error) {
    throw new Error(error.message);
  }
  await notifyPixSettled(supabase, intent.id);
  return "paid";
}

// Pix mais antigos que isto só entram na varredura (abaixo), que roda no máximo
// uma vez a cada 2 minutos por racha e pessoa em cada instância do servidor.
const RECENT_PIX_MS = 40 * 60 * 1000;
const OLD_PIX_SWEEP_EVERY_MS = 2 * 60 * 1000;
const lastOldPixSweep = new Map<string, number>();

/**
 * Confere os Pix ainda abertos de um racha (a cobrança dura 30 minutos no
 * Mercado Pago). Roda quando a tela do racha abre, então o pagamento é
 * reconhecido mesmo se o aviso (webhook) do Mercado Pago não chegar.
 *
 * Pix de mais de 40 minutos também são conferidos enquanto o racha está
 * aberto: quem pagou e saiu da tela, com o aviso do Mercado Pago perdido,
 * ficava sem baixa para sempre. Quem já está marcado como pago é pulado.
 * Nunca lança erro: uma falha aqui não pode quebrar a página.
 */
export async function reconcileEventPayments(eventId: string, profileId?: string): Promise<number> {
  try {
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceKey) return 0;
    const supabase = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    let query = supabase
      .from("event_payment_intents")
      .select("provider_order_id, profile_id, created_at")
      .eq("event_id", eventId)
      .eq("provider", "mercado_pago")
      .in("status", ["pending", "expired"])
      .not("provider_order_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(30);
    if (profileId) query = query.eq("profile_id", profileId);
    const { data } = await query;
    const rows = data ?? [];

    const recentSince = Date.now() - RECENT_PIX_MS;
    const recent = rows.filter((row) => new Date(row.created_at).getTime() >= recentSince);
    let old = rows.filter((row) => new Date(row.created_at).getTime() < recentSince);

    const sweepKey = `${eventId}:${profileId ?? "all"}`;
    const now = Date.now();
    if (old.length && now - (lastOldPixSweep.get(sweepKey) ?? 0) >= OLD_PIX_SWEEP_EVERY_MS) {
      lastOldPixSweep.set(sweepKey, now);
      const [{ data: event }, { data: paidRows }] = await Promise.all([
        supabase.from("events").select("status").eq("id", eventId).maybeSingle(),
        supabase.from("payments").select("profile_id").eq("event_id", eventId).eq("paid", true),
      ]);
      const alreadyPaid = new Set((paidRows ?? []).map((row) => row.profile_id));
      old = event?.status === "open" ? old.filter((row) => !alreadyPaid.has(row.profile_id)) : [];
    } else {
      old = [];
    }

    const results = await Promise.all(
      [...recent, ...old].map((row) =>
        row.provider_order_id
          ? settleMercadoPagoOrder(row.provider_order_id).catch((error) => {
              console.error("[pix-reconcile] Falha ao conferir pedido", error instanceof Error ? error.message : error);
              return "unknown" as const;
            })
          : Promise.resolve("unknown" as const),
      ),
    );
    return results.filter((result) => result === "paid").length;
  } catch (error) {
    console.error("[pix-reconcile] Falha", error instanceof Error ? error.message : error);
    return 0;
  }
}

/**
 * Para quem abre a tela: confere os Pix, mas não segura a página se o Mercado
 * Pago estiver lento (ele pode levar até 25s para responder). O que não
 * terminar a tempo continua depois da resposta.
 */
export async function reconcileWithinBudget(eventId: string, profileId?: string, budgetMs = 1500) {
  const work = reconcileEventPayments(eventId, profileId);
  after(() => work);
  await Promise.race([work, new Promise((resolve) => setTimeout(resolve, budgetMs))]);
}

// Varredura global (rotina agendada): todos os Pix de racha das últimas 6 horas
// que ainda não viraram pagamento. Não depende de ninguém abrir o app.
const SWEEP_WINDOW_MS = 6 * 60 * 60 * 1000;
let lastGlobalSweep = 0;

export async function reconcileRecentPixIntents(): Promise<{ checked: number; paid: number; skipped?: boolean }> {
  // Protege o Mercado Pago e o banco de chamadas repetidas em sequência.
  if (Date.now() - lastGlobalSweep < 15_000) return { checked: 0, paid: 0, skipped: true };
  lastGlobalSweep = Date.now();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return { checked: 0, paid: 0 };
  const supabase = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const since = new Date(Date.now() - SWEEP_WINDOW_MS).toISOString();
  const { data } = await supabase
    .from("event_payment_intents")
    .select("provider_order_id, profile_id, event_id")
    .eq("provider", "mercado_pago")
    .in("status", ["pending", "expired"])
    .not("provider_order_id", "is", null)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(60);
  const rows = data ?? [];
  if (!rows.length) return { checked: 0, paid: 0 };

  const eventIds = [...new Set(rows.map((row) => row.event_id))];
  const { data: paidRows } = await supabase
    .from("payments")
    .select("event_id, profile_id")
    .in("event_id", eventIds)
    .eq("paid", true);
  const alreadyPaid = new Set((paidRows ?? []).map((row) => `${row.event_id}:${row.profile_id}`));
  const todo = rows.filter((row) => !alreadyPaid.has(`${row.event_id}:${row.profile_id}`));

  let paid = 0;
  for (let i = 0; i < todo.length; i += 5) {
    const results = await Promise.all(
      todo.slice(i, i + 5).map((row) =>
        settleMercadoPagoOrder(row.provider_order_id as string).catch((error) => {
          console.error("[pix-sweep] Falha ao conferir pedido", error instanceof Error ? error.message : error);
          return "unknown" as const;
        }),
      ),
    );
    paid += results.filter((result) => result === "paid").length;
  }
  return { checked: todo.length, paid };
}
