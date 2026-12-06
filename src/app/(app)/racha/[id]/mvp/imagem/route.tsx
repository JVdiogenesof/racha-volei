import { createClient } from "@/lib/supabase/server";
import { embedAvatarUrls } from "@/lib/serverImageData";
import { loadArtAssets, loadArtFonts } from "@/lib/art/kit";
import { renderDestaquesArt } from "@/lib/art/destaques";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Destaque = {
  profileId: string;
  fullName: string;
  avatarUrl: string | null;
};

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Não autorizado", { status: 401 });

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select(
      "date, time, location, status, community, mvp_profile_id, mvp_profile_id_2, mvp1:profiles!events_mvp_profile_id_profiles_id_fk(id, full_name, avatar_url), mvp2:profiles!events_mvp_profile_id_2_profiles_id_fk(id, full_name, avatar_url)",
    )
    .eq("id", id)
    .maybeSingle();
  if (eventError) return new Response(eventError.message, { status: 500 });
  if (!event) return new Response("Racha não encontrado", { status: 404 });
  if (event.status !== "finished") return new Response("O racha ainda não foi encerrado", { status: 409 });

  const profileRows = [event.mvp1, event.mvp2]
    .map((profile) => profile as unknown as { id: string; full_name: string; avatar_url: string | null } | null)
    .filter((profile): profile is NonNullable<typeof profile> => Boolean(profile));
  const uniqueProfiles = profileRows.filter((profile, index) => profileRows.findIndex((item) => item.id === profile.id) === index);
  const destaques = await embedAvatarUrls<Destaque>(
    uniqueProfiles.map((profile) => ({ profileId: profile.id, fullName: profile.full_name, avatarUrl: profile.avatar_url })),
  );
  if (!destaques.length) return new Response("Os Jogadores Destaque ainda não foram escolhidos", { status: 409 });

  const [assets, fonts] = await Promise.all([loadArtAssets(_request.url), loadArtFonts(_request.url)]);
  return renderDestaquesArt({
    destaques,
    event: { date: event.date, time: (event as { time?: string | null }).time ?? null, location: event.location ?? null },
    assets,
    fonts,
    filename: `destaques-racha-${event.date}.png`,
  });
}
