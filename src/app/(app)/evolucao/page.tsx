import Link from "@/components/AppLink";
import { CalendarRange, Scale, TrendingUp } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getPersonalEvolution } from "@/lib/evolution";
import { getActiveCommunity } from "@/lib/community";
import { PageHeader } from "@/components/PageHeader";
import { PersonalEvolutionDashboard } from "@/components/PersonalEvolutionDashboard";

const shortcut = "flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-2 text-center text-[13px] font-bold leading-tight text-white";

export default async function EvolucaoPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const community = await getActiveCommunity();

  const report = await getPersonalEvolution(supabase, profile.id, community);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <PageHeader title="Minha evolução" description="Seu desempenho, suas conexões e cada racha em um só lugar." icon={<TrendingUp className="h-5 w-5" />} />
      <div className="grid grid-cols-2 gap-2">
        <Link href="/retrospectiva/mes" className={shortcut}><CalendarRange className="h-4 w-4 shrink-0" /> Retrospectiva do mês</Link>
        <Link href="/jogadores/comparar" className={shortcut}><Scale className="h-4 w-4 shrink-0" /> Comparar jogadores</Link>
      </div>
      <PersonalEvolutionDashboard report={report} />
    </div>
  );
}
