import { ChevronDown, Percent, SlidersHorizontal } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizer } from "@/lib/auth";
import { getAllRatings, getRatingWeights } from "@/lib/ratings";
import { finalScoresForPlayer, overallScore } from "@/lib/scoring";
import { canSeePlayerNotes } from "@/lib/noteVisibility";
import { getActiveCommunity, COMMUNITY_INFO } from "@/lib/community";
import { ATTENDANCE_ALERT_THRESHOLD, ATTENDANCE_REMOVE_THRESHOLD, getAbsenceStreaks } from "@/lib/attendancePolicy";
import { getPresentProfileIdsByEvent } from "@/lib/presence";
import { todayStringInFortaleza } from "@/lib/today";
import { ActionForm } from "@/components/ActionForm";
import { FormField } from "@/components/FormField";
import { PeopleManager, type ManagedPerson, type OutsidePerson, type PeopleFilter } from "@/components/PeopleManager";
import { setRatingWeights } from "./actions";

const FILTERS: PeopleFilter[] = ["todos", "levantadores", "atacantes", "risco", "sumidos", "nunca", "semnota", "fora"];

/** Gestão de pessoas: nota, presença, faltas e quem está fora do grupo, numa tela só. */
export default async function AdminPessoasPage({ searchParams }: { searchParams: Promise<{ filtro?: string }> }) {
  const requested = (await searchParams).filtro;
  const viewer = await requireOrganizer("admin");
  const supabase = await createClient();
  const community = await getActiveCommunity();

  const [{ data: members }, { data: outsideRows }, { data: finishedEvents }, { selfByProfile, organizerByProfile }, weights, streaks] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, avatar_url, nickname_badge, is_organizer, is_setter, created_at, invited_by")
      .eq("status", "approved")
      .contains("communities", [community])
      .order("full_name"),
    supabase
      .from("profiles")
      .select("id, full_name, avatar_url, status, absence_removed_at")
      .in("status", ["removed", "suspended"])
      .contains("communities", [community])
      .order("full_name"),
    supabase.from("events").select("id, date").eq("community", community).eq("status", "finished"),
    getAllRatings(supabase),
    getRatingWeights(supabase),
    // Mesmo cálculo que a remoção automática usa, pra tela e regra nunca divergirem.
    getAbsenceStreaks(supabase, community),
  ]);

  const dateByEvent = new Map((finishedEvents ?? []).map((event) => [event.id as string, event.date as string]));
  // Mesma regra de presença do ranking (confirmado ou no time do dia).
  const presentByEvent = await getPresentProfileIdsByEvent(supabase, [...dateByEvent.keys()]);
  const activity = new Map<string, { played: number; lastDate: string }>();
  for (const [eventId, profileIds] of presentByEvent) {
    const date = dateByEvent.get(eventId)!;
    for (const profileId of profileIds) {
      const current = activity.get(profileId);
      activity.set(profileId, { played: (current?.played ?? 0) + 1, lastDate: current && current.lastDate > date ? current.lastDate : date });
    }
  }

  const today = Date.parse(`${todayStringInFortaleza()}T12:00:00Z`);
  const showOverall = canSeePlayerNotes(viewer);

  const people: ManagedPerson[] = (members ?? []).map((member) => {
    const summary = activity.get(member.id);
    const ratings = organizerByProfile.get(member.id) ?? {};
    const hasRating = Object.keys(ratings).length > 0;
    return {
      id: member.id,
      fullName: member.full_name,
      avatarUrl: member.avatar_url,
      nickname: member.nickname_badge,
      isOrganizer: Boolean(member.is_organizer),
      isSetter: Boolean(member.is_setter),
      played: summary?.played ?? 0,
      lastDate: summary?.lastDate ?? null,
      daysAway: summary ? Math.max(0, Math.round((today - Date.parse(`${summary.lastDate}T12:00:00Z`)) / 86_400_000)) : null,
      joinedAt: member.created_at,
      streak: streaks.get(member.id) ?? 0,
      overall: showOverall ? overallScore(finalScoresForPlayer(selfByProfile.get(member.id) ?? {}, ratings, weights.selfWeight, weights.organizerWeight)) : null,
      hasRating,
      ratings,
      invitedBy: member.invited_by,
    };
  });

  const outside: OutsidePerson[] = (outsideRows ?? []).map((row) => ({
    id: row.id,
    fullName: row.full_name,
    avatarUrl: row.avatar_url,
    kind: row.status === "suspended" ? "suspenso" : row.absence_removed_at ? "faltas" : "removido",
    since: row.absence_removed_at,
  }));

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <header>
        <p className="inline-block rounded-md bg-[#c6f432] px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.12em] text-[#1b0b47]">Administração · {COMMUNITY_INFO[community].shortLabel}</p>
        <h1 className="mz-titulo mt-1 text-4xl text-white">Pessoas</h1>
        <p className="mt-1 text-sm text-white/55">Toque em alguém para ver as presenças, dar a nota ou remover.</p>
      </header>

      <PeopleManager
        key={requested ?? "todos"}
        people={people}
        outside={outside}
        alertAt={ATTENDANCE_ALERT_THRESHOLD}
        removeAt={ATTENDANCE_REMOVE_THRESHOLD}
        initialFilter={FILTERS.find((filter) => filter === requested) ?? "todos"}
      />

      <details className="group rounded-2xl border border-white/10 bg-white/[0.02]">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 text-sm font-bold text-white/80">
          <SlidersHorizontal className="h-4 w-4 text-purple-200" />
          <span className="flex-1">Regras: peso da nota e faltas</span>
          <ChevronDown className="h-4 w-4 text-white/35 transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-3 border-t border-white/10 p-3">
          <p className="text-xs leading-relaxed text-white/55">A nota final combina a autoavaliação e a nota do organizador conforme o peso abaixo.</p>
          <ActionForm action={setRatingWeights} successMessage="Peso atualizado!" className="flex flex-wrap items-end gap-3">
            <div className="w-36">
              <FormField label="Autoavaliação" icon={Percent} type="number" name="selfWeight" defaultValue={weights.selfWeight} step={0.1} min={0} max={1} />
            </div>
            <div className="w-36">
              <FormField label="Organizador" icon={Percent} type="number" name="organizerWeight" defaultValue={weights.organizerWeight} step={0.1} min={0} max={1} />
            </div>
            <button type="submit" className="min-h-10 rounded-xl bg-brand-purple px-4 text-sm font-semibold text-white transition hover:bg-brand-purple-dark">Salvar peso</button>
          </ActionForm>
          <p className="text-xs leading-relaxed text-white/55">
            Faltas contam por fim de semana, só em rachas encerrados. Com {ATTENDANCE_ALERT_THRESHOLD} seguidos a pessoa recebe um aviso; com {ATTENDANCE_REMOVE_THRESHOLD}, perde o acesso. Restaurar devolve o acesso, zera a contagem e mantém o histórico.
          </p>
        </div>
      </details>
    </div>
  );
}
