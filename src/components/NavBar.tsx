import { signOut } from "@/app/(app)/actions";
import { BottomTabBar, DesktopNav } from "@/components/AppNavigation";
import { CompactAppHeader } from "@/components/CompactAppHeader";
import { HeaderTopBar } from "@/components/HeaderTopBar";
import { NotificationBell } from "@/components/NotificationBell";
import type { AppChromeData } from "@/lib/appChromeData";
import { createClient } from "@/lib/supabase/server";
import { getHeaderLook } from "@/lib/profileCosmetics";
import { getCoinBalance } from "@/lib/coins";
import { canSeeStore } from "@/lib/store";
import { Theme2027Auto } from "@/components/Theme2027Auto";
import { THEME_2027_TESTERS } from "@/lib/theme2027";

type NavProfile = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  avatar_frame: string | null;
  nickname_badge: string | null;
  is_organizer: boolean;
  status: string;
  guest_for_event_id: string | null;
  communities: string[] | null;
};

/** Enquanto o cabeçalho carrega: o mesmo espaço no topo e a barra de baixo já utilizável. */
export function NavBarFallback({ isOrganizer }: { isOrganizer: boolean }) {
  return (
    <>
      <CompactAppHeader topBar={<div aria-hidden className="h-16 lg:h-[4.75rem]" />} />
      <BottomTabBar badgeByHref={{}} isOrganizer={isOrganizer} />
    </>
  );
}

export async function NavBar({
  profile,
  chromeData,
}: {
  profile: NavProfile;
  chromeData: Promise<AppChromeData>;
}) {
  const supabase = await createClient();
  const [{ newAvisosCount, upcomingEvents, attendanceByEvent, notifications }, look, coins] = await Promise.all([
    chromeData,
    profile.status === "approved" ? getHeaderLook(supabase, profile.id).catch(() => ({ banner: null, medals: [] })) : Promise.resolve({ banner: null, medals: [] }),
    profile.status === "approved" ? getCoinBalance(supabase, profile.id).catch(() => null) : Promise.resolve(null),
  ]);

  const respondedIds = new Set(attendanceByEvent.keys());
  const pendingConfirmCount = profile.status === "approved" ? (upcomingEvents ?? []).filter((event) => !respondedIds.has(event.id)).length : 0;
  const nearest = upcomingEvents?.[0];
  const attendanceStatus = nearest ? (attendanceByEvent.get(nearest.id) ?? null) : null;

  const badgeByHref: Record<string, number> = {
    "/avisos": newAvisosCount,
    "/racha": pendingConfirmCount,
  };

  return (
    <>
      <Theme2027Auto enabled={THEME_2027_TESTERS.has(profile.id)} />
      <CompactAppHeader
        topBar={
          <HeaderTopBar
            fullName={profile.full_name}
            avatarUrl={profile.avatar_url}
            avatarFrame={profile.avatar_frame}
            nickname={profile.nickname_badge}
            medals={look.medals}
            banner={look.banner}
            isOrganizer={profile.is_organizer}
            isVisitor={profile.status !== "approved"}
            attendanceStatus={attendanceStatus}
            coins={coins}
            showStore={canSeeStore(profile)}
            signOutAction={signOut}
            navigation={<DesktopNav badgeByHref={badgeByHref} isOrganizer={profile.is_organizer} />}
            bell={profile.status === "approved" ? <NotificationBell items={notifications} /> : null}
          />
        }
      />
      <BottomTabBar badgeByHref={badgeByHref} isOrganizer={profile.is_organizer} />
    </>
  );
}
