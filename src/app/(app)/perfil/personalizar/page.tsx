import { redirect } from "next/navigation";
import { Palette } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProfileCustomizer } from "@/components/ProfileCustomizer";
import { getBadgeCatalog, getEarnedBadges, getProfileExtras } from "@/lib/profileCosmetics";
import { loadUnlockedLevelIds } from "@/lib/profileUnlocks";
import { canSeeStore } from "@/lib/store";

export default async function PersonalizarPage({ searchParams }: { searchParams: Promise<{ testar?: string }> }) {
  // Vindo da Loja VPA: já abre com o item na prévia.
  const [testKind, testId] = ((await searchParams).testar ?? "").split(":");
  const preview = testId && (testKind === "frame" || testKind === "banner" || testKind === "effect") ? { kind: testKind, id: testId } as const : null;
  const profile = await requireProfile();
  if (profile.status !== "approved") redirect("/perfil");

  const supabase = await createClient();
  const [extras, catalog, earned, unlockedLevelIds] = await Promise.all([
    getProfileExtras(supabase, profile.id),
    getBadgeCatalog(supabase),
    getEarnedBadges(supabase, profile.id),
    loadUnlockedLevelIds(profile),
  ]);
  const earnedIds = new Set(earned.map((item) => item.badge_id));
  const featuredBadges = extras.featured_badges
    .filter((id) => earnedIds.has(id))
    .map((id) => catalog.find((badge) => badge.id === id))
    .filter((badge): badge is NonNullable<typeof badge> => Boolean(badge));

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Meu perfil" title="Editor de visual" description="Escolha sua moldura, o banner e o efeito do cartão. Dá pra testar tudo antes de salvar." icon={<Palette className="h-5 w-5" />} backHref="/perfil/visual" backLabel="Voltar para Meu visual" />
      <ProfileCustomizer
        fullName={profile.full_name}
        avatarUrl={profile.avatar_url}
        nickname={profile.nickname_badge}
        isSetter={profile.is_setter}
        current={{ frame: profile.avatar_frame, banner: extras.profile_banner, effect: extras.profile_effect }}
        unlockedLevelIds={unlockedLevelIds}
        featuredBadges={featuredBadges}
        preview={preview}
        showStore={canSeeStore(profile)}
      />
    </div>
  );
}
