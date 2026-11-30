import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getBadgeCatalog, getEarnedBadges, getProfileExtras } from "@/lib/profileCosmetics";
import { BadgeShowcase } from "@/components/BadgeShowcase";

export default async function PerfilMedalhasPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const [extras, catalog, earned] = await Promise.all([
    getProfileExtras(supabase, profile.id),
    getBadgeCatalog(supabase),
    getEarnedBadges(supabase, profile.id),
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-black text-white">Medalhas</h1>
      <BadgeShowcase catalog={catalog} earned={earned} featuredIds={extras.featured_badges} />
    </div>
  );
}
