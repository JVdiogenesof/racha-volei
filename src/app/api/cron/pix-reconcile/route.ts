import "server-only";
import { reconcileRecentPixIntents } from "@/lib/mercadoPagoSettle";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Rede de segurança do Pix: confere no Mercado Pago os Pix recentes que ainda
 * não viraram pagamento. Chamado pelo agendador do banco a cada 2 minutos, e só
 * quando existe Pix aberto. Nada é gravado aqui além da baixa em si; quem
 * chama não consegue pagar nada, porque cada pedido é conferido no Mercado Pago.
 */
export async function GET() {
  try {
    return Response.json(await reconcileRecentPixIntents());
  } catch (error) {
    console.error("[pix-sweep] Falha", error instanceof Error ? error.message : error);
    return Response.json({ error: "falha" }, { status: 500 });
  }
}
