import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getActiveCommunity } from "@/lib/community";
import { RECORD_TEXT, hallDate, hallName, hallNews, holderNames, myHall, sharedHall } from "@/lib/hallOfFame";
import { imageUrlToDataUrl } from "@/lib/serverImageData";
import { renderHallArt, type HallArt } from "@/lib/art/hall";
import { teamIconFor } from "@/lib/teamLogos";
import { todayStringInFortaleza } from "@/lib/today";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Arte de story de um recorde (?recorde=) ou dos recordes de quem está logado (?meus=1). */
export async function GET(request: Request) {
  const profile = await requireProfile();
  if (profile.status !== "approved") return new Response("Não autorizado", { status: 403 });
  const supabase = await createClient();
  const hall = await sharedHall(supabase, await getActiveCommunity());
  const params = new URL(request.url).searchParams;

  let art: (Omit<HallArt, "pictures"> & { people: string[]; teams: string[] }) | null = null;
  if (params.get("meus")) {
    const { owned } = myHall(hall, profile.id);
    if (owned.length) art = { title: owned.length > 1 ? "Meus recordes" : "Meu recorde", name: hallName(hall, profile.id), marks: owned.slice(0, 3).map((record) => ({ value: String(record.value), unit: RECORD_TEXT[record.id].unit })), people: [profile.id], teams: [] };
  } else {
    const id = params.get("recorde");
    const personal = hall.personal.find((record) => record.id === id);
    const team = hall.team.find((record) => record.id === id);
    const news = hallNews(hall, todayStringInFortaleza()).find((item) => item.id === id);
    if (personal) {
      // Na semana em que o recorde cai ou é igualado, a arte é de quem acabou de chegar lá.
      const holders = news?.holders ?? personal.holders;
      art = {
        title: news ? (news.how === "igualou" ? "Recorde igualado" : "Novo recorde") : "Hall da fama",
        name: holderNames(hall, holders),
        marks: [{ value: String(personal.value), unit: RECORD_TEXT[personal.id].unit }],
        people: holders.flat().slice(0, 2),
        teams: [],
      };
    } else if (team) {
      const [top] = team.sets;
      const wide = team.id === "maior-diferenca";
      art = {
        title: news ? "Novo recorde" : "Hall da fama",
        name: wide ? top.teams[0] : top.teams.join(" x "),
        marks: [wide ? { value: String(top.score[0] - top.score[1]), unit: `pontos de diferença, ${top.score.join(" x ")}` } : { value: top.score.join(" x "), unit: `O set mais longo, em ${hallDate(top.date)}` }],
        people: [],
        teams: wide ? [top.teams[0]] : top.teams,
      };
    }
  }
  if (!art) return new Response("Recorde não encontrado", { status: 404 });

  const { people, teams, ...rest } = art;
  const pictures = await Promise.all([
    ...people.map(async (id) => ({ kind: "person" as const, name: hallName(hall, id), image: await imageUrlToDataUrl(hall.people.get(id)?.photo) })),
    ...teams.map(async (name) => {
      const icon = teamIconFor(name);
      return { kind: "team" as const, name, image: icon ? await imageUrlToDataUrl(new URL(icon, request.url).toString()) : null };
    }),
  ]);
  return renderHallArt({ ...rest, pictures }, request.url);
}
