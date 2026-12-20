import { createClient } from "@/lib/supabase/server";
import { canSeeYearRecap, getYearRecap } from "@/lib/yearRecap";
import { todayStringInFortaleza } from "@/lib/today";
import { yearRecapImage } from "@/lib/art/yearRecap";

export const dynamic = "force-dynamic";

/** Arte da retrospectiva de quem está logado, para compartilhar nos stories. */
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Não autorizado", { status: 401 });
  if (!canSeeYearRecap(user.id, todayStringInFortaleza())) return new Response("Não encontrado", { status: 404 });
  const recap = await getYearRecap(supabase, user.id);
  if (!recap) return new Response("Não encontrado", { status: 404 });
  return yearRecapImage(recap.data, request.url);
}
