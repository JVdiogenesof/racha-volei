import type { SupabaseClient } from "@supabase/supabase-js";
import { getAbsenceStreaks } from "@/lib/attendancePolicy";
import { getActiveBoosts } from "@/lib/coins";
import type { Community } from "@/lib/community";
import { getRankingCounts } from "@/lib/rankings";
import { getSeasonRanking } from "@/lib/seasonRanking";
import { sharedRead } from "@/lib/sharedRead";

/**
 * As mesmas contas do ranking, aproveitadas entre pessoas por até 5 minutos, só
 * para MOSTRAR nas telas. Remoção por falta, copa e admin continuam usando as
 * funções originais, que sempre leem do banco. `fresh` (organização) também lê
 * na hora. Usar só para quem já pode ver o ranking.
 */
const MINUTE = 60_000;
export const RANKING_KEEP_MS = 5 * MINUTE;

export const sharedSeasonRanking = (supabase: SupabaseClient, community: Community, fresh: boolean) =>
  sharedRead(`season:${community}`, MINUTE, () => getSeasonRanking(supabase, community), {
    fresh,
    keepMs: RANKING_KEEP_MS,
    complete: (scores) => [...scores.values()].some((score) => score.eligible && score.totalAttendance > 0),
  });

export const sharedRankingCounts = (supabase: SupabaseClient, community: Community, monthKey: string | undefined, fresh: boolean) =>
  sharedRead(`counts:${community}:${monthKey ?? "all"}`, MINUTE, () => getRankingCounts(supabase, community, monthKey), {
    fresh,
    keepMs: RANKING_KEEP_MS,
    complete: (counts) => counts.attendance.size > 0 && counts.wins.size > 0,
  });

export const sharedAbsenceStreaks = (supabase: SupabaseClient, community: Community, fresh: boolean) =>
  sharedRead(`absences:${community}`, MINUTE, () => getAbsenceStreaks(supabase, community), {
    fresh,
    keepMs: RANKING_KEEP_MS,
    // Se a presença não veio, todo mundo pareceria faltoso.
    complete: (streaks) => [...streaks.values()].some((streak) => streak === 0),
  });

/** Bônus ativos para o Início (só a posição): a mesma conta para todos, guardada por 1 minuto na memória. */
export const sharedActiveBoosts = (supabase: SupabaseClient) => sharedRead("bonus-ativos", MINUTE, () => getActiveBoosts(supabase));
