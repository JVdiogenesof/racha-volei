import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { ThemeTestSwitch } from "./ThemeTestSwitch";
import { WelcomePreview } from "./WelcomePreview";
import { THEME_2027_TESTERS } from "@/lib/theme2027";
import { seasonOpenerNote } from "@/lib/seasonOpening";
import { createClient } from "@/lib/supabase/server";
import { getActiveCommunity } from "@/lib/community";

/** Visual 2027 (roxo + verde-limão): ligar e desligar neste aparelho e rever a tela de boas-vindas. Só JV. */
export default async function TemaNovoPage() {
  const profile = await requireProfile();
  if (!THEME_2027_TESTERS.has(profile.id)) notFound();
  const supabase = await createClient();
  const { data: opener } = await supabase
    .from("events")
    .select("date, time, status, official_list_open, registration_opens_at")
    .eq("community", await getActiveCommunity())
    .gte("date", "2027-01-01")
    .in("status", ["open", "teams_generated"])
    .order("date", { ascending: true })
    .limit(1)
    .maybeSingle();
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-black">Visual 2027</h1>
      <p className="text-sm text-white/70">
        Abre para todo mundo à meia-noite de 01/01/2027. Aqui você desliga ou liga de novo só neste aparelho e pode rever a tela de boas-vindas.
      </p>
      <ThemeTestSwitch />
      <WelcomePreview firstName={(profile.full_name ?? "").split(" ")[0]} opener={opener ? seasonOpenerNote(opener) : null} />
    </div>
  );
}
