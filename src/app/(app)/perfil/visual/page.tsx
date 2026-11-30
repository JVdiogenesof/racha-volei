import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getBadgeCatalog, getEarnedBadges, getProfileExtras } from "@/lib/profileCosmetics";
import { PersonalizarHub } from "@/components/PersonalizarHub";

export default async function PerfilVisualPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const [extras, catalog, earned] = await Promise.all([
    getProfileExtras(supabase, profile.id),
    getBadgeCatalog(supabase),
    getEarnedBadges(supabase, profile.id),
  ]);
  const earnedIds = new Set(earned.map((item) => item.badge_id));
  const featuredBadges = extras.featured_badges
    .filter((id) => earnedIds.has(id))
    .map((id) => catalog.find((badge) => badge.id === id))
    .filter((badge): badge is NonNullable<typeof badge> => Boolean(badge));

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-black text-white">Meu visual</h1>
      <PersonalizarHub
        fullName={profile.full_name}
        avatarUrl={profile.avatar_url}
        nickname={profile.nickname_badge}
        isSetter={profile.is_setter}
        frame={profile.avatar_frame}
        banner={extras.profile_banner}
        effect={extras.profile_effect}
        featuredBadges={featuredBadges}
      />
    </div>
  );
}
