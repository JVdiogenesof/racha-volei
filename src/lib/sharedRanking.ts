import type { SupabaseClient } from "@supabase/supabase-js";
import { getAbsenceStreaks } from "@/lib/attendancePolicy";
import type { Community } from "@/lib/community";
import { getConfirmedHighlights } from "@/lib/highlights";
import { getRankingCounts } from "@/lib/rankings";
import { getSeasonRanking } from "@/lib/seasonRanking";
import { sharedRead } from "@/lib/sharedRead";

/**
 * As mesmas contas do ranking, aproveitadas entre pessoas por até 1 minuto, só
 * para MOSTRAR nas telas. Remoção por falta, copa e admin continuam usando as
 * funções originais, que sempre leem do banco. `fresh` (organização) também lê
 * na hora. Usar só para quem já pode ver o ranking.
 */
const MINUTE = 60_000;

export const sharedSeasonRanking = (supabase: SupabaseClient, community: Community, fresh: boolean) =>
  sharedRead(`season:${community}`, MINUTE, () => getSeasonRanking(supabase, community), {
    fresh,
    complete: (scores) => [...scores.values()].some((score) => score.eligible && score.totalAttendance > 0),
  });

export const sharedRankingCounts = (supabase: SupabaseClient, community: Community, monthKey: string | undefined, fresh: boolean) =>
  sharedRead(`counts:${community}:${monthKey ?? "all"}`, MINUTE, () => getRankingCounts(supabase, community, monthKey), {
    fresh,
    complete: (counts) => counts.attendance.size > 0 && counts.wins.size > 0,
  });

export const sharedAbsenceStreaks = (supabase: SupabaseClient, community: Community, fresh: boolean) =>
  sharedRead(`absences:${community}`, MINUTE, () => getAbsenceStreaks(supabase, community), {
    fresh,
    // Se a presença não veio, todo mundo pareceria faltoso.
    complete: (streaks) => [...streaks.values()].some((streak) => streak === 0),
  });

/** Muda quando alguém entra ou sai da lista: vale só por 15 segundos. */
export const sharedConfirmedHighlights = (supabase: SupabaseClient, eventId: string, fresh: boolean) =>
  sharedRead(`highlights:${eventId}`, 15_000, () => getConfirmedHighlights(supabase, eventId), {
    fresh,
    complete: (highlights) => (highlights.topOverall[0]?.overall ?? 0) > 0,
  });
