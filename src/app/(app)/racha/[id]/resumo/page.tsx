import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getActiveCommunity } from "@/lib/community";
import { getRachaRecap } from "@/lib/rachaRecap";
import { RachaRecapView } from "@/components/RachaRecapView";
import { getGuessState, getMvpPoll } from "@/lib/rachaPlay";
import { getEventPlayers } from "@/lib/eventPlayers";

/** "Como foi o racha": resultado, resumo e Jogador Destaque numa tela só. */
export default async function RachaRecapPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requireProfile();
  const community = await getActiveCommunity();
  const supabase = await createClient();
  const [recap, poll, guess] = await Promise.all([getRachaRecap(supabase, id), getMvpPoll(supabase, id), getGuessState(supabase, id)]);
  if (!recap || recap.event.community !== community) notFound();
  const candidates = poll?.open && poll.can_vote ? await getEventPlayers(supabase, id) : [];
  return <RachaRecapView recap={recap} isOrganizer={Boolean(profile.is_organizer)} viewerId={profile.id} poll={poll} candidates={candidates} guess={guess} />;
}
