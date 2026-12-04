import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getPlayerRatings } from "@/lib/ratings";
import { CadastroView } from "./CadastroView";

export default async function CadastroPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { self: selfRatings }] = await Promise.all([
    supabase
      .from("profiles")
      .select("status, full_name, birthdate, phone, instagram_handle, is_setter, has_vpa_shirt, wants_tournaments, player_level, communities")
      .eq("id", user.id)
      .maybeSingle(),
    getPlayerRatings(supabase, user.id),
  ]);
  const completingApprovedProfile = profile?.status === "approved";
  const defaultName = profile?.full_name ?? (user.user_metadata?.full_name as string | undefined) ?? "";

  return (
    <CadastroView
      isNew={!profile}
      completingApprovedProfile={completingApprovedProfile}
      defaultName={defaultName}
      profile={profile}
      selfRatings={selfRatings}
    />
  );
}
