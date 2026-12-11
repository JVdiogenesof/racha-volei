import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getActiveCommunity } from "@/lib/community";
import { getSeasonRanking } from "@/lib/seasonRanking";
import { getRatingsFor, getRatingWeights } from "@/lib/ratings";
import { finalScoresForPlayer, overallScore } from "@/lib/scoring";
import { buildSurveyItems, type SurveyAnswer, type SurveyCandidate, type SurveyItem } from "@/lib/teamSurvey";

const RECENT_DAYS = 90;

export type SurveyResponse = { items: SurveyItem[]; answers: Record<string, SurveyAnswer>; started_at: string; completed_at: string | null };

export type SurveySettings = { active: boolean; test_only: boolean; tester_ids: string[] };

export const getSurveySettings = cache(loadSurveySettings);

async function loadSurveySettings(supabase: SupabaseClient) {
  const { data } = await supabase.from("team_survey_settings").select("active, test_only, tester_ids").maybeSingle();
  return (data as SurveySettings | null) ?? null;
}

/** Quem pode ver a pesquisa agora: membro aprovado e, na fase de teste, só os testadores. */
export function canTakeSurvey(settings: SurveySettings | null, profile: { id: string; status: string }) {
  if (!settings?.active || profile.status !== "approved") return false;
  return !settings.test_only || settings.tester_ids.includes(profile.id);
}

/** A pessoa ainda precisa responder? Em caso de erro devolve false, para nunca travar o app. */
export async function hasPendingSurvey(supabase: SupabaseClient, profile: { id: string; status: string }) {
  if (!canTakeSurvey(await getSurveySettings(supabase), profile)) return false;
  const { data, error } = await supabase.from("team_survey_responses").select("completed_at").eq("profile_id", profile.id).maybeSingle();
  return !error && !data?.completed_at;
}

export async function loadSurveyResponse(supabase: SupabaseClient, profileId: string) {
  const { data, error } = await supabase
    .from("team_survey_responses")
    .select("items, answers, started_at, completed_at")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as SurveyResponse | null) ?? null;
}

/**
 * Quem pode aparecer: só membros aprovados que estão no ranking do Índice VPA
 * (já com o mínimo de rachas). Novato fica de fora, porque quase ninguém tem
 * opinião sobre ele ainda.
 */
async function surveyCandidates(supabase: SupabaseClient, voterId: string): Promise<SurveyCandidate[]> {
  const since = new Date(Date.now() - RECENT_DAYS * 86_400_000).toISOString().slice(0, 10);
  const { data: events, error: eventsError } = await supabase.from("events").select("id").gte("date", since).neq("status", "cancelled");
  if (eventsError) throw new Error(eventsError.message);
  const eventIds = (events ?? []).map((row) => row.id as string);
  if (!eventIds.length) return [];

  const attendance: { event_id: string; profile_id: string }[] = [];
  // O banco devolve no máximo 1000 linhas por consulta.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("attendance")
      .select("event_id, profile_id")
      .in("event_id", eventIds)
      .eq("status", "confirmed")
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    attendance.push(...((data ?? []) as { event_id: string; profile_id: string }[]));
    if ((data?.length ?? 0) < 1000) break;
  }

  const mine = new Set(attendance.filter((row) => row.profile_id === voterId).map((row) => row.event_id));
  const stats = new Map<string, { played: number; shared: number }>();
  for (const row of attendance) {
    const entry = stats.get(row.profile_id) ?? { played: 0, shared: 0 };
    entry.played += 1;
    if (mine.has(row.event_id)) entry.shared += 1;
    stats.set(row.profile_id, entry);
  }

  const { data: profiles, error: profilesError } = await supabase.from("profiles").select("id, is_setter").eq("status", "approved");
  if (profilesError) throw new Error(profilesError.message);
  const season = await getSeasonRanking(supabase, await getActiveCommunity());
  const active = (profiles ?? []).filter((row) => stats.has(row.id as string) && season.get(row.id as string)?.eligible);
  const ids = active.map((row) => row.id as string);
  const [{ selfByProfile, organizerByProfile }, weights] = await Promise.all([getRatingsFor(supabase, ids), getRatingWeights(supabase)]);

  return active.map((row) => {
    const id = row.id as string;
    return {
      id,
      isSetter: Boolean(row.is_setter),
      strength: overallScore(finalScoresForPlayer(selfByProfile.get(id) ?? {}, organizerByProfile.get(id) ?? {}, weights.selfWeight, weights.organizerWeight)),
      ...stats.get(id)!,
    };
  });
}

/** Pega a pesquisa da pessoa, sorteando os itens na primeira vez. */
export async function ensureSurveyResponse(supabase: SupabaseClient, profileId: string) {
  const existing = await loadSurveyResponse(supabase, profileId);
  if (existing) return existing;
  const items = buildSurveyItems(profileId, await surveyCandidates(supabase, profileId));
  if (!items) return null;
  // Duas abas abrindo juntas: vale a primeira, sem sobrescrever.
  const { error } = await supabase
    .from("team_survey_responses")
    .upsert({ profile_id: profileId, items }, { onConflict: "profile_id", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  return loadSurveyResponse(supabase, profileId);
}
