import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getRankingCounts } from "@/lib/rankings";
import { getSeasonRanking } from "@/lib/seasonRanking";
import { getAchievementTracks, getClassicAchievements, playStatsFor } from "@/lib/achievements";
import { badgeStatsFrom, getBadgeCatalog, getEarnedBadges, getProfileExtras } from "@/lib/profileCosmetics";
import { getActiveCommunity } from "@/lib/community";

/** O que a tela "Meu perfil" e a de Conquistas têm em comum. */
export const loadProfileOverview = cache(async () => {
  const profile = await requireProfile();
  const supabase = await createClient();
  const community = await getActiveCommunity();
  const [rankingCounts, seasonScores, { data: approvedProfiles }, extras, badgeCatalog, earnedBadges] = await Promise.all([
    getRankingCounts(supabase, community),
    getSeasonRanking(supabase, community),
    supabase.from("profiles").select("id").eq("status", "approved").contains("communities", [community]),
    getProfileExtras(supabase, profile.id),
    getBadgeCatalog(supabase),
    getEarnedBadges(supabase, profile.id),
  ]);

  const attendance = rankingCounts.attendance.get(profile.id) ?? 0;
  const mvp = rankingCounts.mvp.get(profile.id) ?? 0;
  const wins = rankingCounts.wins.get(profile.id) ?? 0;
  const achievementStats = {
    attendance,
    wins,
    mvp,
    streak: rankingCounts.streaks.get(profile.id) ?? 0,
    isSetter: profile.is_setter,
    ...badgeStatsFrom(earnedBadges, badgeCatalog),
    ...playStatsFor(rankingCounts, profile.id),
  };
  const tracks = getAchievementTracks(achievementStats);
  const seen = new Set(extras.seen_unlocks);
  // Só membro consegue marcar como vista; para os outros a comemoração voltaria
  // em toda visita (e daria erro ao fechar).
  const newUnlocks = (profile.status === "approved" ? tracks : []).flatMap((track) =>
    track.levels
      .filter((level) => level.unlocked && !seen.has(level.id))
      .map((level) => ({ levelId: level.id, trackTitle: track.title, glyph: track.glyph, tier: level.tier, rewards: level.rewards })),
  );
  const earnedIds = new Set(earnedBadges.map((item) => item.badge_id));
  const featuredBadges = extras.featured_badges
    .filter((id) => earnedIds.has(id))
    .map((id) => badgeCatalog.find((badge) => badge.id === id))
    .filter((badge): badge is NonNullable<typeof badge> => Boolean(badge));

  return {
    profile,
    supabase,
    stats: { attendance, mvp, wins },
    season: seasonScores.get(profile.id),
    seasonScores,
    rankingCounts,
    approvedIds: (approvedProfiles ?? []).map((item) => item.id as string),
    extras,
    badgeCatalog,
    earnedBadges,
    earnedCount: earnedIds.size,
    featuredBadges,
    tracks,
    classics: () => getClassicAchievements(achievementStats),
    newUnlocks,
    unlockedLevelCount: tracks.reduce((sum, track) => sum + track.levels.filter((level) => level.unlocked).length, 0),
  };
});
