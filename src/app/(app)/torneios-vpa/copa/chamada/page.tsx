import Link from "next/link";
import { ArrowLeft, ClipboardCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { organizerCan, requireProfile } from "@/lib/auth";
import { getActiveCommunity } from "@/lib/community";
import { getFeaturedCup } from "@/lib/copaVpa";
import { getDrawPool, loadCupDay } from "@/lib/copaDay";
import { CopaChamada, type ChamadaMatch, type ChamadaPlayer } from "@/components/CopaChamada";

function hour(value: string | null) {
  return value
    ? new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Fortaleza" }).replace(":", "h")
    : "";
}

export default async function CopaChamadaPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const cup = await getFeaturedCup(supabase, await getActiveCommunity());
  if (!cup) return <p className="rounded-2xl border border-white/10 p-6 text-sm text-white/60">Nenhuma copa marcada por enquanto.</p>;

  const [{ pool }, { teams, members, matches }, { data: checkins }] = await Promise.all([
    getDrawPool(supabase, cup),
    loadCupDay(supabase, cup.id),
    supabase.from("cup_checkins").select("profile_id").eq("cup_id", cup.id),
  ]);

  const ids = pool.map((row) => row.profileId);
  const { data: people } = ids.length
    ? await supabase.from("profiles").select("id, full_name, avatar_url").in("id", ids)
    : { data: [] as { id: string; full_name: string; avatar_url: string | null }[] };
  const personById = new Map((people ?? []).map((row) => [row.id as string, row]));
  // Só os já revelados entram nos times, para a chamada não entregar o sorteio antes da hora.
  const teamOf = new Map(members.filter((member) => member.revealed_at).map((member) => [member.profile_id, member.team_id]));

  const players: ChamadaPlayer[] = pool
    .map((row) => ({
      id: row.profileId,
      name: String(personById.get(row.profileId)?.full_name ?? "Jogador"),
      avatar: (personById.get(row.profileId)?.avatar_url as string | null) ?? null,
      isSetter: row.isSetter,
      teamId: teamOf.get(row.profileId) ?? null,
    }))
    .sort((a, b) => Number(b.isSetter) - Number(a.isSetter) || a.name.localeCompare(b.name, "pt-BR"));

  const upcoming: ChamadaMatch[] = matches
    .filter((match) => match.score_a == null || match.score_b == null)
    .map((match) => ({
      id: match.id,
      teamA: match.team_a_id,
      teamB: match.team_b_id,
      time: hour(match.scheduled_at),
      label: match.stage === "group" ? `Rodada ${match.round}` : match.stage === "final" ? "Final" : "3º lugar",
    }));

  return (
    <div className="space-y-4">
      <Link href="/torneios-vpa/copa" className="inline-flex items-center gap-1 text-xs font-semibold text-purple-300 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Copa VPA
      </Link>
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-black text-white">
          <ClipboardCheck className="h-6 w-6 text-emerald-300" /> Chamada
        </h1>
        <p className="mt-1 text-xs text-white/50">{cup.name} · quem já chegou na quadra</p>
      </header>

      {players.length ? (
        <CopaChamada
          cupId={cup.id}
          teams={teams.filter((team) => [...teamOf.values()].includes(team.id))}
          teamSize={cup.team_size}
          players={players}
          matches={upcoming}
          initialArrived={(checkins ?? []).map((row) => row.profile_id as string)}
          canMark={organizerCan(profile, "lists")}
        />
      ) : (
        <p className="rounded-2xl border border-white/10 p-6 text-center text-sm text-white/60">A chamada aparece quando houver jogadores confirmados.</p>
      )}
    </div>
  );
}
