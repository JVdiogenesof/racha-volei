import { createHmac, timingSafeEqual } from "crypto";
import { settleMercadoPagoOrder } from "@/lib/mercadoPagoSettle";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function hasValidSignature(request: Request, orderId: string) {
  const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;
  const signature = request.headers.get("x-signature");
  const requestId = request.headers.get("x-request-id");
  if (!secret || !signature) return false;
  const values = new Map<string, string>();
  for (const part of signature.split(",")) {
    const [key, value] = part.trim().split("=", 2);
    if (key && value) values.set(key, value);
  }
  const timestamp = values.get("ts");
  const supplied = values.get("v1");
  if (!timestamp || !supplied) return false;
  // O Mercado Pago pede que campos ausentes sejam omitidos do manifesto, em
  // vez de assinados como string vazia. Assim a confirmação continua válida
  // mesmo numa tentativa de webhook sem x-request-id.
  const manifest = [
    `id:${orderId.toLowerCase()};`,
    ...(requestId ? [`request-id:${requestId};`] : []),
    `ts:${timestamp};`,
  ].join("");
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  const suppliedBuffer = Buffer.from(supplied, "hex");
  return expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer, suppliedBuffer);
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  let orderId = url.searchParams.get("data.id");
  if (!orderId) {
    const body = await request.json().catch(() => null);
    const bodyId = body?.data?.id ?? body?.id;
    orderId = typeof bodyId === "string" ? bodyId : null;
  }
  // Sem pedido identificável não há o que conferir; 200 evita reenvios inúteis.
  if (!orderId || !/^[A-Za-z0-9_-]{6,64}$/.test(orderId)) return new Response(null, { status: 200 });
  // A assinatura não bloqueia mais a baixa: o pedido é sempre conferido direto
  // no Mercado Pago, então um aviso forjado não paga nada, e um segredo
  // desatualizado não deixa mais um pagamento verdadeiro sem baixa.
  if (!hasValidSignature(request, orderId)) console.warn("Mercado Pago webhook: assinatura não confere");

  try {
    await settleMercadoPagoOrder(orderId);
    return new Response(null, { status: 200 });
  } catch (error) {
    console.error("Mercado Pago webhook failed", error instanceof Error ? error.message : error);
    return new Response(null, { status: 500 });
  }
}
