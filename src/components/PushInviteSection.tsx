import { createClient } from "@/lib/supabase/server";
import { PushInviteCard } from "./PushInviteCard";

/** Descobre se a pessoa está em alguma lista que ainda vai acontecer e mostra o convite dos avisos. */
export async function PushInviteSection({ profileId, eventIds }: { profileId: string; eventIds: string[] }) {
  let inList = false;
  if (eventIds.length) {
    const supabase = await createClient();
    const { count } = await supabase
      .from("attendance")
      .select("event_id", { head: true, count: "exact" })
      .eq("profile_id", profileId)
      .in("event_id", eventIds)
      .in("status", ["confirmed", "interested"]);
    inList = (count ?? 0) > 0;
  }
  return <PushInviteCard inList={inList} />;
}
