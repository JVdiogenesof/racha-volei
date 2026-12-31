import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getActiveCommunity } from "@/lib/community";
import { getMonthRecap, resolveRecapMonth } from "@/lib/monthRecap";
import { todayStringInFortaleza } from "@/lib/today";
import { monthRecapImage } from "@/lib/art/yearRecap";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Arte da retrospectiva do mês de quem está logado. */
export async function GET(request: Request) {
  const profile = await requireProfile();
  const { monthKey } = resolveRecapMonth(new URL(request.url).searchParams.get("m"), todayStringInFortaleza());
  const recap = await getMonthRecap(await createClient(), await getActiveCommunity(), profile.id, monthKey);
  if (!recap.rachas) return new Response("Você não jogou nesse mês.", { status: 404 });
  return monthRecapImage(recap, { name: profile.full_name, photo: profile.avatar_url }, request.url);
}
