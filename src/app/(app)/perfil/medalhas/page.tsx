import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { ChevronRight, Medal } from "lucide-react";
import Link from "@/components/AppLink";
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
    <div className="mx-auto max-w-2xl space-y-4 pc:max-w-5xl">
      <PageHeader eyebrow="Meu perfil" title="Medalhas" description="Tudo o que você já conquistou no VPA." icon={<Medal className="h-5 w-5" />} backHref="/perfil" backLabel="Voltar para Meu perfil" />
      <Link href="/medalhas" className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-[#59c3f0] px-4 py-3 text-base font-black text-[#1b0b47]">
        Quadro de medalhas VPA
        <ChevronRight className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-hidden />
      </Link>
      <BadgeShowcase catalog={catalog} earned={earned} featuredIds={extras.featured_badges} />
    </div>
  );
}
