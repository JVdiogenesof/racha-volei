import "server-only";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { offerNextSpot } from "@/lib/spotOffer";

export const dynamic = "force-dynamic";

/**
 * Faz a fila de vagas andar mesmo se ninguém abrir o app depois da 1h de prazo,
 * e avisa quem foi chamado. Quem chama: o agendador do banco quando há oferta
 * vencida (das 8h às 21h, ver migração 20261231180000) e o cron diário da
 * Vercel (ver vercel.json) como reserva.
 */
export async function GET(request: Request) {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return new Response("Missing service key", { status: 500 });
  const supabase = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Aceita o segredo do cron da Vercel ou o token que só existe no Vault do banco.
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token) return new Response("Unauthorized", { status: 401 });
  if (token !== process.env.CRON_SECRET) {
    const { data: valid } = await supabase.rpc("check_notifications_cron_token", { p_token: token });
    if (valid !== true) return new Response("Unauthorized", { status: 401 });
  }

  const { data: events, error } = await supabase
    .from("events")
    .select("id")
    .in("status", ["open", "teams_generated"]);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  let offered = 0;
  for (const event of events ?? []) {
    if (await offerNextSpot(supabase, event.id)) offered += 1;
  }

  return Response.json({ processed: events?.length ?? 0, offered });
}
