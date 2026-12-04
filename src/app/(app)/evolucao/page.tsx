import { TrendingUp } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getPersonalEvolution } from "@/lib/evolution";
import { getActiveCommunity } from "@/lib/community";
import { PageHeader } from "@/components/PageHeader";
import { PersonalEvolutionDashboard } from "@/components/PersonalEvolutionDashboard";

export default async function EvolucaoPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const community = await getActiveCommunity();

  const report = await getPersonalEvolution(supabase, profile.id, community);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <PageHeader title="Minha evolução" description="Seu desempenho, suas conexões e cada racha em um só lugar." icon={<TrendingUp className="h-5 w-5" />} />
      <PersonalEvolutionDashboard report={report} />
    </div>
  );
}
