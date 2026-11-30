import { CalendarRange, Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getRankingCounts, TOURNAMENT_QUALIFYING_SLOTS, TOURNAMENT_QUALIFYING_LABEL } from "@/lib/rankings";
import { boostedIndex, getActiveBoosts } from "@/lib/coins";
import { formatPointsDiff, getSeasonRanking, INDEX_MIN_EVENTS, ROLLING_INDEX_EVENT_COUNT, SEASON_START_MONTH } from "@/lib/seasonRanking";
import { type RankingEntry } from "@/components/Leaderboard";
import { RankingTabs } from "@/components/RankingTabs";
import { getActiveCommunity } from "@/lib/community";
import { formatMonthLabel, normalizeMonthKey } from "@/lib/monthlyReport";
import { FormSelect } from "@/components/FormSelect";

export default async function RankingPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const currentProfile = await requireProfile();
  const supabase = await createClient();
  const community = await getActiveCommunity();
  const requestedMonth = (await searchParams).month;
  // A visão principal é a janela viva dos últimos rachas. Um mês específico
  // continua disponível como foto histórica daquele período.
  const monthKey = requestedMonth && requestedMonth !== "season" ? normalizeMonthKey(requestedMonth) : undefined;
  const isSeasonView = !monthKey;

  const [{ data: profiles }, { data: monthEvents }, counts, seasonScores, { data: reservedPlayers }, boosts] = await Promise.all([
    supabase.from("profiles").select("id, full_name, avatar_url, avatar_frame").eq("status", "approved").contains("communities", [community]),
    supabase.from("events").select("date").eq("community", community).order("date", { ascending: false }),
    getRankingCounts(supabase, community, monthKey),
    isSeasonView ? getSeasonRanking(supabase, community) : Promise.resolve(null),
    // Quem já garantiu vaga via pré-torneio (passado ou futuro) aparece
    // "classificado" no Índice VPA mesmo se a nota não alcançar o corte.
    supabase.from("tournament_reserved_players").select("profile_id").eq("community", community),
    isSeasonView ? getActiveBoosts(supabase) : Promise.resolve(new Map<string, number>()),
  ]);
  const guaranteedIds = new Set((reservedPlayers ?? []).map((row) => row.profile_id));

  const availableMonths = [...new Set((monthEvents ?? []).map((event) => event.date.slice(0, 7)))]
    .filter((key) => key >= SEASON_START_MONTH)
    .sort()
    .reverse();
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));

  function buildRanking(rawCounts: Map<string, number>): RankingEntry[] {
    return [...rawCounts.entries()]
      .map(([profileId, count]): RankingEntry | null => {
        const profile = profileById.get(profileId);
        if (!profile) return null;
        return {
          profileId,
          count: Math.max(0, count),
          fullName: profile.full_name,
          avatarUrl: profile.avatar_url,
          avatarFrame: profile.avatar_frame,
        };
      })
      .filter((entry): entry is RankingEntry => entry !== null)
      .sort((a, b) => b.count - a.count);
  }

  const attendanceRanking = buildRanking(counts.attendance);
  const mvpRanking = buildRanking(counts.mvp);
  const winsRanking = buildRanking(counts.wins);

  const performanceRanking: RankingEntry[] = seasonScores
    ? [...seasonScores.entries()]
        .flatMap(([profileId, season]) => {
          const profile = profileById.get(profileId);
          if (!profile) return [];
          const hasScores = season.pointsFor + season.pointsAgainst > 0;
          const boost = season.eligible ? boosts.get(profileId) : undefined;
          const shownIndex = boostedIndex(season.averageIndex, boost);
          // Ordem pensada pro pódio, que mostra só as duas primeiras: V-D e
          // saldo são justamente o que gerava dúvida ("por que ele passou?").
          const stats = season.eligible
            ? [
                ...(boost ? [{ label: "bônus", value: `+${boost}%`, tone: "good" as const }] : []),
                { label: "V-D", value: `${season.totalWins}-${season.totalLosses}` },
                ...(hasScores
                  ? [{
                      label: "saldo",
                      value: formatPointsDiff(season.pointsDiff),
                      tone: season.pointsDiff > 0 ? ("good" as const) : season.pointsDiff < 0 ? ("bad" as const) : ("default" as const),
                    }]
                  : []),
                ...(season.winRate !== null ? [{ label: "aprov.", value: `${Math.round(season.winRate)}%` }] : []),
                { label: "rachas", value: `${season.eventsPlayed}/${ROLLING_INDEX_EVENT_COUNT}` },
              ]
            : undefined;
          return [{
            profileId,
            count: shownIndex,
            fullName: profile.full_name,
            avatarUrl: profile.avatar_url,
          avatarFrame: profile.avatar_frame,
            displayValue: season.eligible ? `${shownIndex.toFixed(1)} pts` : "Em classificação",
            detail: season.eligible ? undefined : `${season.eventsPlayed}/${INDEX_MIN_EVENTS} rachas para classificação`,
            stats,
            breakdown: season.eligible
              ? {
                  parts: [
                    { label: "Aproveitamento", score: season.performanceScore, weight: season.weights.performance, points: season.performanceScore * season.weights.performance },
                    { label: "Presença", score: season.attendanceScore, weight: season.weights.attendance, points: season.attendanceScore * season.weights.attendance },
                    { label: "Saldo de pontos", score: season.pointBalanceScore, weight: season.weights.pointBalance, points: season.pointBalanceScore * season.weights.pointBalance },
                  ],
                  bonus: season.progressBonus,
                  total: season.averageIndex,
                }
              : undefined,
            ranked: season.eligible,
            trend: season.trend,
            positionChange: season.positionChange,
            indexChange: season.indexChange,
            guaranteed: guaranteedIds.has(profileId),
          }];
        })
        .sort(
          (a, b) =>
            Number(b.ranked !== false) - Number(a.ranked !== false) ||
            b.count - a.count ||
            (seasonScores.get(b.profileId)?.totalWins ?? 0) - (seasonScores.get(a.profileId)?.totalWins ?? 0),
        )
    : [...counts.performance.entries()]
        .flatMap(([profileId, stats]) => {
          const profile = profileById.get(profileId);
          if (!profile || !stats.matches) return [];
          return [{
            profileId,
            count: stats.indexScore,
            fullName: profile.full_name,
            avatarUrl: profile.avatar_url,
          avatarFrame: profile.avatar_frame,
            displayValue: stats.eligible ? `${stats.indexScore.toFixed(1)} pts` : "Em classificação",
            detail: `${stats.percentage}% · ${stats.wins}V · ${stats.losses}D · ${stats.attendance} pres. (${formatMonthLabel(monthKey!)})`,
            ranked: stats.eligible,
            guaranteed: guaranteedIds.has(profileId),
          }];
        })
        .sort(
          (a, b) =>
            Number(b.ranked !== false) - Number(a.ranked !== false) ||
            b.count - a.count ||
            (counts.performance.get(b.profileId)?.percentage ?? 0) - (counts.performance.get(a.profileId)?.percentage ?? 0) ||
            (counts.performance.get(b.profileId)?.wins ?? 0) - (counts.performance.get(a.profileId)?.wins ?? 0),
        );

  // Anel de fogo: sequência de rachas seguidos (só na visão ao vivo, que cobre todos os rachas).
  const withStreak = (list: RankingEntry[]) =>
    isSeasonView ? list.map((entry) => ({ ...entry, streak: counts.streaks.get(entry.profileId) ?? 0 })) : list;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-xl font-bold text-white">
            <Trophy className="h-5 w-5 shrink-0 text-purple-300" strokeWidth={2.25} />
            Ranking · Quadra
          </h1>
          <p className="mt-0.5 text-xs leading-snug text-white/55">
            {isSeasonView
              ? `Índice VPA vivo: últimos ${ROLLING_INDEX_EVENT_COUNT} rachas, com peso maior para os ${Math.min(4, ROLLING_INDEX_EVENT_COUNT)} mais recentes. As setas mostram quanto cada um subiu ou caiu, em posições e pontos, no último racha.`
              : `Foto isolada de ${formatMonthLabel(monthKey!)}, só pra conferir como estava aquele mês.`}
          </p>
        </div>
        <form className="flex shrink-0 items-center gap-1.5" action="/ranking">
          <FormSelect id="month" aria-label="Período" name="month" defaultValue={monthKey ?? "season"} className="min-w-[11rem] capitalize text-xs font-semibold">
            <option value="season">Índice VPA · últimos {ROLLING_INDEX_EVENT_COUNT} rachas</option>
            {availableMonths.map((key) => <option key={key} value={key}>{formatMonthLabel(key)}</option>)}
          </FormSelect>
          <button type="submit" aria-label="Ver período" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-white/15">
            <CalendarRange className="h-4 w-4" strokeWidth={2.25} />
          </button>
        </form>
      </div>
      {boosts.size > 0 && (
        <p className="rounded-xl border border-fuchsia-300/25 bg-fuchsia-400/10 px-3 py-2 text-xs text-fuchsia-100">
          Quem está com o selo &ldquo;bônus&rdquo; usou Moedas VPA. O bônus aparece no ranking, mas não conta para vaga de Copa nem para a Seleção do Mês.
        </p>
      )}
      <RankingTabs
        currentProfileId={currentProfile.id}
        eyebrow={`Quadra · ${isSeasonView ? `${ROLLING_INDEX_EVENT_COUNT} rachas` : formatMonthLabel(monthKey!)}`}
        badge={isSeasonView ? "ao vivo" : "histórico"}
        rankings={{ performance: withStreak(performanceRanking), wins: withStreak(winsRanking), mvp: withStreak(mvpRanking), attendance: withStreak(attendanceRanking) }}
        qualifying={isSeasonView ? { slots: TOURNAMENT_QUALIFYING_SLOTS, label: TOURNAMENT_QUALIFYING_LABEL } : undefined}
      />
    </div>
  );
}
