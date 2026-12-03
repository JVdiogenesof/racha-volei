import { withConfirmedSetterSpots } from "@/lib/eventSetters";
import { createClient } from "@/lib/supabase/server";
import { embedAvatarUrls } from "@/lib/serverImageData";
import { getRankingCounts } from "@/lib/rankings";
import { getAchievementTracks, getVpaLevel, playStatsFor } from "@/lib/achievements";
import { badgeStatsFrom, getBadgeCatalog } from "@/lib/profileCosmetics";
import { isBannerId } from "@/lib/cosmetics";
import { badgeGlyph, badgeTone } from "@/components/AchievementEmblem";
import { loadArtAssets, loadArtFonts } from "@/lib/art/kit";
import { renderConfirmedArt, type ConfirmedArtPlayer } from "@/lib/art/confirmedList";
import type { Community } from "@/lib/community";

export const dynamic = "force-dynamic";
// Desenhar 20 a 40 cartões leva uns 8 a 12 segundos: sem isso a Vercel cortaria em 10 s.
export const maxDuration = 60;

type ProfileRow = {
  full_name: string;
  avatar_url: string | null;
  is_setter: boolean;
  profile_banner: string | null;
  featured_badges: string[] | null;
};

/**
 * Arte da lista de confirmados: uma imagem só (1080x1920) com todos em cartões
 * compactos (foto, nome, Nível VPA, medalhas e banner do perfil). Gerada na hora, a cada
 * toque no botão; nada fica guardado.
 */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Não autorizado", { status: 401 });

  const [{ data: event, error: eventError }, { data: attendanceRows, error: attendanceError }, { data: setterOverrideRows, error: setterOverrideError }] = await Promise.all([
    supabase.from("events").select("date, time, location, official_list_open, status, community").eq("id", id).maybeSingle(),
    supabase
      .from("attendance")
      .select("profile_id, confirmed_at, profiles(full_name, avatar_url, is_setter, profile_banner, featured_badges)")
      .eq("event_id", id)
      .eq("status", "confirmed")
      .order("confirmed_at", { ascending: true }),
    supabase.from("event_setter_overrides").select("profile_id, is_setter").eq("event_id", id),
  ]);

  if (eventError || attendanceError || setterOverrideError) return new Response("Não foi possível carregar a lista", { status: 500 });
  if (!event) return new Response("Racha não encontrado", { status: 404 });
  if (!event.official_list_open) return new Response("A lista ainda não foi publicada", { status: 409 });
  if (event.status === "cancelled") return new Response("O racha foi cancelado", { status: 409 });

  const rows = (attendanceRows ?? []).map((row) => ({ id: row.profile_id as string, profile: row.profiles as unknown as ProfileRow | null }));
  const ids = rows.map((row) => row.id);
  const setterOverrides = await withConfirmedSetterSpots(supabase, id, new Map((setterOverrideRows ?? []).map((row) => [row.profile_id, row.is_setter])));

  // Nível VPA: mesmas contas do cartão do jogador, uma vez para todo mundo.
  const [counts, catalog, earnedRows, withPhotos] = await Promise.all([
    getRankingCounts(supabase, (event.community ?? "court") as Community),
    getBadgeCatalog(supabase),
    ids.length ? supabase.from("profile_badges").select("profile_id, badge_id").in("profile_id", ids).order("awarded_at", { ascending: false }) : Promise.resolve({ data: [] as { profile_id: string; badge_id: string }[] }),
    embedAvatarUrls(rows.map((row) => ({ ...row, avatarUrl: row.profile?.avatar_url ?? null }))),
  ]);
  const earnedBy = new Map<string, { badge_id: string }[]>();
  for (const row of (earnedRows.data ?? []) as { profile_id: string; badge_id: string }[]) {
    earnedBy.set(row.profile_id, [...(earnedBy.get(row.profile_id) ?? []), { badge_id: row.badge_id }]);
  }

  const catalogById = new Map(catalog.map((badge) => [badge.id, badge]));
  const players: ConfirmedArtPlayer[] = withPhotos.map((row) => {
    const profile = row.profile;
    const stats = {
      attendance: counts.attendance.get(row.id) ?? 0,
      wins: counts.wins.get(row.id) ?? 0,
      mvp: counts.mvp.get(row.id) ?? 0,
      streak: counts.streaks.get(row.id) ?? 0,
      isSetter: Boolean(profile?.is_setter),
      ...badgeStatsFrom(earnedBy.get(row.id) ?? [], catalog),
      ...playStatsFor(counts, row.id),
    };
    const level = getVpaLevel(getAchievementTracks(stats));
    // Medalhas em destaque: as escolhidas no perfil; se não escolheu, as mais recentes.
    const earned = earnedBy.get(row.id) ?? [];
    const ownedIds = new Set(earned.map((item) => item.badge_id));
    const chosen = (profile?.featured_badges ?? []).filter((badgeId) => ownedIds.has(badgeId));
    const medals = (chosen.length ? chosen : earned.map((item) => item.badge_id))
      .slice(0, 3)
      .map((badgeId) => catalogById.get(badgeId))
      .filter((badge): badge is NonNullable<typeof badge> => Boolean(badge))
      .map((badge) => ({ glyph: badgeGlyph(badge.emoji), tone: badgeTone(badge.color) }));
    return {
      id: row.id,
      fullName: profile?.full_name ?? "Jogador",
      photo: row.avatarUrl,
      setter: setterOverrides.get(row.id) ?? profile?.is_setter ?? false,
      level: { n: level.level, title: level.title },
      medals,
      banner: isBannerId(profile?.profile_banner) ? profile.profile_banner : "vpa",
    };
  });

  const date = new Date(`${event.date}T12:00:00`);
  const origin = request.url;
  const [assets, fonts] = await Promise.all([loadArtAssets(origin), loadArtFonts(origin)]);
  const hour = event.time ? String(event.time).slice(0, 2) : null;
  const minutes = event.time ? String(event.time).slice(3, 5) : "00";
  return renderConfirmedArt({
    data: {
      weekday: date.toLocaleDateString("pt-BR", { weekday: "long" }),
      dateLabel: date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
      timeLabel: hour ? `${hour}H${minutes !== "00" ? minutes : ""}` : null,
      location: event.location ?? null,
      players,
    },
    assets,
    fonts,
    filename: `confirmados-racha-${event.date}.png`,
  });
}
