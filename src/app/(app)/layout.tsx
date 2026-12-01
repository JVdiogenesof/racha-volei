import { Suspense, type ReactNode } from "react";
import { NavBar, NavBarFallback } from "@/components/NavBar";
import { Footer } from "@/components/Footer";
import { BackButton } from "@/components/BackButton";
import { PageTransition } from "@/components/PageTransition";
import { VisitorModeBanner } from "@/components/VisitorModeBanner";
import { requireProfile } from "@/lib/auth";
import { getActiveCommunity } from "@/lib/community";
import { createClient } from "@/lib/supabase/server";
import { getAppChromeData } from "@/lib/appChromeData";
import { NavigationFeedback } from "@/components/NavigationFeedback";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { PaymentNotices } from "@/components/PaymentNotices";
import { PushPermissionPrompt } from "@/components/PushPermissionPrompt";
import { ProfileNewsPrompt } from "@/components/ProfileNewsPrompt";
import { BadgeCelebrationGate } from "@/components/BadgeCelebrationGate";
import { ViewportRecovery } from "@/components/ViewportRecovery";
import { RulesAcceptance } from "@/components/RulesAcceptance";
import { RULES_VERSION } from "@/lib/rulesVersion";
import { TeamSurveyGate } from "@/components/TeamSurveyGate";
import { ApresentacaoAoEntrar } from "@/components/ApresentacaoAoEntrar";

// Quem vê a apresentação de boas-vindas ao entrar, para conferir como ficou (JV).
const PREVIA_APRESENTACAO_PARA = "ea6c4b3a-a774-4ccd-a705-c14220193812";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const profile = await requireProfile();
  // Todo mundo precisa aceitar a versão vigente do regulamento antes de usar o app.
  if (profile.rules_accepted_version !== RULES_VERSION) {
    return <RulesAcceptance name={profile.full_name} />;
  }
  const isVisitor = profile.status === "visitor" || profile.status === "guest";
  const community = await getActiveCommunity();
  const supabase = await createClient();
  const chromeData = getAppChromeData(supabase, profile, community);
  return (
    <div className={`community-shell flex min-h-screen flex-1 flex-col pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-0 community-court`}>
      <div key={community} aria-hidden="true" className={`community-aura community-aura-${community}`} />
      <NavigationFeedback />
      <ViewportRecovery />
      {profile.id === PREVIA_APRESENTACAO_PARA && <ApresentacaoAoEntrar />}
      <PwaInstallPrompt />
      {(profile.status === "approved" || profile.is_organizer) && <PushPermissionPrompt />}
      {profile.status === "approved" && <Suspense fallback={null}><BadgeCelebrationGate profileId={profile.id} /></Suspense>}
      {profile.status === "approved" && <ProfileNewsPrompt name={profile.full_name} avatarUrl={profile.avatar_url} />}
      {profile.status === "approved" && <Suspense fallback={null}><TeamSurveyGate viewer={profile} /></Suspense>}
      <Suspense fallback={<NavBarFallback isOrganizer={profile.is_organizer} />}>
        <NavBar profile={profile} chromeData={chromeData} />
      </Suspense>
      {isVisitor && <VisitorModeBanner invited={profile.status === "guest"} />}
      <main className="mx-auto min-w-0 w-full max-w-5xl flex-1 px-4 py-6 pb-40 sm:py-8 sm:pb-40 xl:max-w-7xl xl:px-6 2xl:max-w-[90rem]">
        {profile.status !== "visitor" && <PaymentNotices profileId={profile.id} community={community} />}
        <BackButton />
        <PageTransition community={community}>{children}</PageTransition>
      </main>
      <Footer />
    </div>
  );
}
