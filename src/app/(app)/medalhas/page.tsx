import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getActiveCommunity } from "@/lib/community";
import { fetchAll } from "@/lib/fetchAll";
import { assertRead } from "@/lib/busy";
import { buildMedalBoard } from "@/lib/medalBoard";
import { getBadgeCatalog } from "@/lib/profileCosmetics";
import { sharedRankingCounts } from "@/lib/sharedRanking";
import { MedalBoard } from "@/components/MedalBoard";

export default async function MedalhasPage() {
  const profile = await requireProfile();
  if (profile.status !== "approved") redirect("/perfil");
  const supabase = await createClient();
  const community = await getActiveCommunity();
  const [{ data: people, error: peopleError }, catalog, { data: awards, error: awardsError }, counts] = await Promise.all([
    fetchAll<{ id: string; full_name: string; avatar_url: string | null; avatar_frame: string | null }>((from, to) =>
      supabase
        .from("profiles")
        .select("id, full_name, avatar_url, avatar_frame")
        // Mesma regra do ranking: quem foi removido por faltas continua no quadro.
        .or("status.eq.approved,and(status.eq.removed,absence_removed_at.not.is.null)")
        .contains("communities", [community])
        .order("id")
        .range(from, to)),
    getBadgeCatalog(supabase),
    fetchAll<{ profile_id: string; badge_id: string }>((from, to) => supabase.from("profile_badges").select("profile_id, badge_id").order("id").range(from, to)),
    sharedRankingCounts(supabase, community, undefined, false),
  ]);
  assertRead(peopleError);
  assertRead(awardsError);

  const rows = buildMedalBoard(
    (people ?? []).map((person) => ({ id: person.id, fullName: person.full_name, avatarUrl: person.avatar_url, avatarFrame: person.avatar_frame })),
    catalog,
    awards ?? [],
    counts.attendance,
  );
  return <MedalBoard rows={rows} catalog={catalog} currentProfileId={profile.id} />;
}
