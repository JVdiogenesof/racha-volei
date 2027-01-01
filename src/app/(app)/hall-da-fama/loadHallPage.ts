import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { getActiveCommunity } from "@/lib/community";
import { sharedHall } from "@/lib/hallOfFame";
import { createClient } from "@/lib/supabase/server";

/** O hall é de quem já é membro, como o quadro de medalhas. */
export async function loadHallPage() {
  const profile = await requireProfile();
  if (profile.status !== "approved") redirect("/perfil");
  const supabase = await createClient();
  return { profile, hall: await sharedHall(supabase, await getActiveCommunity()) };
}
