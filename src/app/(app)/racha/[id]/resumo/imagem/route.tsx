import { createClient } from "@/lib/supabase/server";
import { getEventHighlights } from "@/lib/eventHighlights";
import { loadArtAssets, loadArtFonts } from "@/lib/art/kit";
import { renderSummaryArt } from "@/lib/art/summary";

export const dynamic = "force-dynamic";
// Calcula os destaques e desenha as fotos: leva alguns segundos.
export const maxDuration = 60;

/**
 * Arte de resumo do racha: os mais vitoriosos e, só quando os dados sustentam,
 * maior lavada, jogo mais apertado, melhor saldo de pontos, estreantes, aniversariantes e
 * quem mais subiu no Índice. Blocos sem dado ficam de fora.
 */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Não autorizado", { status: 401 });

  const { data: event } = await supabase.from("events").select("status").eq("id", id).maybeSingle();
  if (!event) return new Response("Racha não encontrado", { status: 404 });
  if (event.status !== "finished") return new Response("O racha ainda não foi encerrado", { status: 409 });

  const data = await getEventHighlights(supabase, id);
  if (!data) return new Response("Racha não encontrado", { status: 404 });
  if (!data.totalGames) return new Response("Ainda não há jogos lançados neste racha", { status: 409 });

  const [assets, fonts] = await Promise.all([loadArtAssets(request.url), loadArtFonts(request.url)]);
  return renderSummaryArt({ data, assets, fonts, filename: `resumo-racha-${data.event.date}.png` });
}
