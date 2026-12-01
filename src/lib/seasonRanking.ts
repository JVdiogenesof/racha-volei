import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Community } from "./community";
import { getPresentProfileIdsByEvent } from "./presence";
import { INDEX_BASE_PERCENTAGE, INDEX_CONFIDENCE_MATCHES } from "./rankings";
import { countsTowardIndexResults, usesNewRankingRules } from "./matchRankingEligibility";
import { fetchAllIn } from "@/lib/fetchAll";

// A temporada continua sendo usada como referência do torneio oficial. O
// Índice em si é uma janela viva: os oito últimos rachas deixam a tabela
// responder à fase atual de cada jogador, sem apagar completamente a história.
export const SEASON_START_MONTH = "2026-09";
export const ROLLING_INDEX_EVENT_COUNT = 8;
/**
 * Rachas jogados no VPA, ao todo, para sair de "em classificação". Quem já
 * completou isso não volta para a classificação, mesmo sem jogar há tempos:
 * só desce pela presença.
 */
export const INDEX_MIN_EVENTS = 2;
const RECENT_EVENT_COUNT = 4;
const RECENT_EVENT_WEIGHT = 2.5;
const OLDER_EVENT_WEIGHT = 1;
// Regras até novembro/2026: 55% aproveitamento, 35% presença, 10% saldo; bônus até 5.
// Regulamento novo (janela que termina em racha a partir de 01/12/2026):
// 40% saldo de pontos, 30% aproveitamento, 30% presença; bônus de evolução até 10.
export const INDEX_RULES_V1 = { performance: 0.55, attendance: 0.35, pointBalance: 0.1, maxProgressBonus: 5 };
export const INDEX_RULES_V2 = { performance: 0.3, attendance: 0.3, pointBalance: 0.4, maxProgressBonus: 10 };
export const INDEX_PERFORMANCE_WEIGHT = INDEX_RULES_V2.performance;
export const INDEX_ATTENDANCE_WEIGHT = INDEX_RULES_V2.attendance;
export const INDEX_POINT_BALANCE_WEIGHT = INDEX_RULES_V2.pointBalance;
// A margem de um jogo é (pontos feitos - sofridos) / pontos totais da partida,
// então jogos de tamanhos diferentes (grupo x final) ficam comparáveis. O teto
// evita que uma lavada isolada pese muito mais que uma vitória folgada.
const MARGIN_CAP = 0.5;

export type RankingTrend = "up" | "down" | "same" | "new";

export type SeasonPlayerScore = {
  profileId: string;
  eventsPlayed: number;
  averageIndex: number;
  totalWins: number;
  totalLosses: number;
  totalAttendance: number;
  progressBonus: number;
  trend: RankingTrend;
  positionChange: number | null;
  /** Quanto o Índice mudou em pontos desde o racha anterior (mesma base da seta de posição). */
  indexChange: number | null;
  // Saldo em pontos reais das partidas com placar dentro da janela do Índice.
  pointsFor: number;
  pointsAgainst: number;
  pointsDiff: number;
  eligible: boolean;
  // As três partes que formam o Índice, cada uma de 0 a 100 -- a tela mostra
  // quanto cada uma rendeu (nota x peso) pra dar pra entender a posição sem
  // precisar adivinhar.
  performanceScore: number;
  attendanceScore: number;
  pointBalanceScore: number;
  /** Aproveitamento bruto ponderado pela recência, antes do ajuste por nº de jogos. */
  winRate: number | null;
  /** Partidas contabilizadas na janela (as que entram no ranking de partidas). */
  matchesPlayed: number;
  /** Pesos do Índice usados nesta janela (mudam a partir do primeiro racha de dezembro/2026). */
  weights: { performance: number; attendance: number; pointBalance: number };
};

type EventRow = { id: string; date: string; is_pre_torneio: boolean; is_mini_torneio: boolean; num_teams: number; counts_for_ranking: boolean };
type EventPlayerRecord = { present: boolean; wins: number; losses: number; marginSum: number; marginGames: number; pointsFor: number; pointsAgainst: number };
type ScoreDraft = Omit<SeasonPlayerScore, "trend" | "positionChange" | "indexChange">;

export { formatPointsDiff } from "./pointsDiff";

function roundOne(value: number) {
  return Math.round(value * 10) / 10;
}

/** A janela usa o regulamento novo quando o racha mais recente dela é de dezembro/2026 em diante. */
function indexRulesFor(events: EventRow[]) {
  const latest = events[events.length - 1];
  return latest && usesNewRankingRules(latest) ? INDEX_RULES_V2 : INDEX_RULES_V1;
}

function recordFor(records: Map<string, Map<string, EventPlayerRecord>>, eventId: string, profileId: string) {
  const byProfile = records.get(eventId) ?? new Map<string, EventPlayerRecord>();
  records.set(eventId, byProfile);
  const record = byProfile.get(profileId) ?? { present: false, wins: 0, losses: 0, marginSum: 0, marginGames: 0, pointsFor: 0, pointsAgainst: 0 };
  byProfile.set(profileId, record);
  return record;
}

function adjustedForm(events: EventRow[], records: Map<string, Map<string, EventPlayerRecord>>, profileId: string) {
  let wins = 0;
  let matches = 0;
  for (const event of events) {
    const record = records.get(event.id)?.get(profileId);
    if (!record) continue;
    wins += record.wins;
    matches += record.wins + record.losses;
  }
  if (!matches) return null;
  const percentage = (wins / matches) * 100;
  const confidence = matches / (matches + INDEX_CONFIDENCE_MATCHES);
  return confidence * percentage + (1 - confidence) * INDEX_BASE_PERCENTAGE;
}

function buildScores(events: EventRow[], records: Map<string, Map<string, EventPlayerRecord>>, careerEvents: Map<string, number>) {
  // Quem aparece nos rachas desta janela, mais quem já saiu da classificação e
  // não jogou nenhum deles. Os registros guardam um racha a mais (usado para
  // recriar a tabela de antes), e quem só esteve nele não entra por ele.
  const playerIds = new Set<string>([...careerEvents].filter(([, total]) => total >= INDEX_MIN_EVENTS).map(([profileId]) => profileId));
  for (const event of events) {
    for (const profileId of records.get(event.id)?.keys() ?? []) playerIds.add(profileId);
  }

  const rules = indexRulesFor(events);
  const recentStart = Math.max(0, events.length - RECENT_EVENT_COUNT);
  const weights = events.map((_, index) => index >= recentStart ? RECENT_EVENT_WEIGHT : OLDER_EVENT_WEIGHT);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const recentEvents = events.slice(recentStart);
  const olderEvents = events.slice(0, recentStart);
  const scores = new Map<string, ScoreDraft>();

  for (const profileId of playerIds) {
    let weightedWins = 0;
    let weightedMatches = 0;
    let rawMatches = 0;
    let totalWins = 0;
    let totalLosses = 0;
    let eventsPlayed = 0;
    let attendedWeight = 0;
    let weightedMargin = 0;
    let marginWeight = 0;
    let marginGames = 0;
    let pointsFor = 0;
    let pointsAgainst = 0;

    events.forEach((event, index) => {
      const record = records.get(event.id)?.get(profileId);
      if (!record) return;
      const weight = weights[index];
      if (record.present) {
        eventsPlayed += 1;
        attendedWeight += weight;
      }
      const matches = record.wins + record.losses;
      weightedWins += record.wins * weight;
      weightedMatches += matches * weight;
      rawMatches += matches;
      totalWins += record.wins;
      totalLosses += record.losses;
      weightedMargin += record.marginSum * weight;
      marginWeight += record.marginGames * weight;
      marginGames += record.marginGames;
      pointsFor += record.pointsFor;
      pointsAgainst += record.pointsAgainst;
    });

    const percentage = weightedMatches ? (weightedWins / weightedMatches) * 100 : INDEX_BASE_PERCENTAGE;
    const confidence = rawMatches / (rawMatches + INDEX_CONFIDENCE_MATCHES);
    const adjustedPerformance = confidence * percentage + (1 - confidence) * INDEX_BASE_PERCENTAGE;
    const attendancePercentage = (attendedWeight / totalWeight) * 100;
    // Saldo de pontos: margem média por jogo (só jogos com placar), de -50% a +50%
    // levada pra 0-100 e encolhida em direção a 50 enquanto há poucos jogos.
    const averageMargin = marginWeight ? weightedMargin / marginWeight : 0;
    const pointBalance = 50 + (averageMargin / MARGIN_CAP) * 50;
    const marginConfidence = marginGames / (marginGames + INDEX_CONFIDENCE_MATCHES);
    const adjustedPointBalance = marginConfidence * pointBalance + (1 - marginConfidence) * INDEX_BASE_PERCENTAGE;
    const baseIndex =
      adjustedPerformance * rules.performance +
      attendancePercentage * rules.attendance +
      adjustedPointBalance * rules.pointBalance;

    const recentAttendance = recentEvents.filter((event) => records.get(event.id)?.get(profileId)?.present).length;
    const olderAttendance = olderEvents.filter((event) => records.get(event.id)?.get(profileId)?.present).length;
    const recentForm = adjustedForm(recentEvents, records, profileId);
    const olderForm = adjustedForm(olderEvents, records, profileId);
    // Evolução só bonifica quem voltou a jogar e realmente melhorou a forma.
    const progressBonus = recentAttendance >= 2 && olderAttendance >= 1 && recentForm !== null && olderForm !== null
      ? Math.min(rules.maxProgressBonus, Math.max(0, roundOne((recentForm - olderForm) * 0.15)))
      : 0;

    scores.set(profileId, {
      profileId,
      eventsPlayed,
      totalAttendance: eventsPlayed,
      totalWins,
      totalLosses,
      pointsFor,
      pointsAgainst,
      pointsDiff: pointsFor - pointsAgainst,
      progressBonus,
      averageIndex: roundOne(Math.min(100, baseIndex + progressBonus)),
      eligible: (careerEvents.get(profileId) ?? 0) >= INDEX_MIN_EVENTS,
      performanceScore: roundOne(adjustedPerformance),
      attendanceScore: roundOne(attendancePercentage),
      pointBalanceScore: roundOne(adjustedPointBalance),
      winRate: weightedMatches ? roundOne(percentage) : null,
      matchesPlayed: rawMatches,
      weights: { performance: rules.performance, attendance: rules.attendance, pointBalance: rules.pointBalance },
    });
  }

  return scores;
}

function positionsFor(scores: Map<string, ScoreDraft>) {
  const sorted = [...scores.values()]
    .filter((score) => score.eligible)
    // Desempate: saldo de pontos, depois aproveitamento, depois presença.
    .sort((a, b) =>
      b.averageIndex - a.averageIndex ||
      b.pointsDiff - a.pointsDiff ||
      b.performanceScore - a.performanceScore ||
      b.totalAttendance - a.totalAttendance ||
      a.profileId.localeCompare(b.profileId));
  return new Map(sorted.map((score, index) => [score.profileId, index + 1]));
}

// Reaproveitado dentro da mesma tela: quem recebe não pode alterar o resultado.
export const getSeasonRanking = cache(loadSeasonRanking);

async function loadSeasonRanking(
  supabase: SupabaseClient,
  community: Community = "court",
): Promise<Map<string, SeasonPlayerScore>> {
  const { data: eventRows, error: eventError } = await supabase
    .from("events")
    .select("id, date, is_pre_torneio, is_mini_torneio, num_teams, counts_for_ranking")
    .eq("community", community)
    .eq("status", "finished")
    .eq("counts_for_ranking", true)
    .order("date", { ascending: false })
    // Um racha além da janela: com ele dá para recriar o Índice exatamente como
    // estava antes do último racha, e comparar posições e pontos com a tabela real.
    .limit(ROLLING_INDEX_EVENT_COUNT + 1);
  if (eventError) throw new Error(eventError.message);

  const fetchedEvents = ([...(eventRows ?? [])] as EventRow[]).reverse();
  if (!fetchedEvents.length) return new Map();
  // Janela atual: os 8 últimos. Janela anterior: os 8 que terminavam no racha anterior.
  const events = fetchedEvents.slice(-ROLLING_INDEX_EVENT_COUNT);
  const previousEvents = fetchedEvents.slice(Math.max(0, fetchedEvents.length - 1 - ROLLING_INDEX_EVENT_COUNT), -1);
  const eventIds = fetchedEvents.map((event) => event.id);
  // Fora do Índice: racha normal de 3 times e racha de sábado (ver
  // matchRankingEligibility) -- os dois continuam contando presença normalmente.
  const matchRankedEventIds = new Set(fetchedEvents.filter(countsTowardIndexResults).map((event) => event.id));
  // Consultas independentes entre si (só dependem dos ids dos rachas): rodam juntas.
  const [presentByEvent, { data: matchRows, error: matchError }, { data: scoreRows, error: scoreError }, { data: adjustmentRows, error: adjustmentError }, { data: careerRows, error: careerError }] = await Promise.all([
    getPresentProfileIdsByEvent(supabase, eventIds),
    fetchAllIn(eventIds, (ids, from, to) =>
      supabase
        .from("match_wins")
        .select("event_id, match_id, team_id, loser_team_id, winning_profile_ids, losing_profile_ids, winner_score, loser_score")
        .in("event_id", ids)
        .order("id")
        .range(from, to)),
    supabase
      .from("tournament_matches")
      .select("id, score_a, score_b")
      .in("event_id", eventIds)
      .not("score_a", "is", null)
      .not("score_b", "is", null),
    supabase
      .from("ranking_adjustments")
      .select("profile_id, metric, delta, event_id")
      .eq("community", community)
      .in("event_id", eventIds)
      .in("metric", ["wins", "losses", "attendance"]),
    // Rachas jogados desde o começo do VPA (contados no banco).
    supabase.rpc("ranking_career_events", { p_community: community }),
  ]);
  if (matchError) throw new Error(matchError.message);
  if (scoreError) throw new Error(scoreError.message);
  if (careerError) throw new Error(careerError.message);

  const teamIds = [...new Set((matchRows ?? []).flatMap((match) => [match.team_id, match.loser_team_id].filter((id): id is string => Boolean(id))))];
  const { data: memberRows, error: membersError } = await fetchAllIn(teamIds, (ids, from, to) => supabase.from("team_members").select("team_id, profile_id").in("team_id", ids).order("id").range(from, to));
  if (membersError) throw new Error(membersError.message);

  const profileIdsByTeam = new Map<string, string[]>();
  for (const member of memberRows ?? []) {
    const members = profileIdsByTeam.get(member.team_id) ?? [];
    members.push(member.profile_id);
    profileIdsByTeam.set(member.team_id, members);
  }

  const scoreByMatchId = new Map<string, { margin: number; winnerPoints: number; loserPoints: number }>();
  for (const row of scoreRows ?? []) {
    const total = row.score_a + row.score_b;
    if (total > 0) {
      scoreByMatchId.set(row.id, {
        margin: Math.abs(row.score_a - row.score_b) / total,
        winnerPoints: Math.max(row.score_a, row.score_b),
        loserPoints: Math.min(row.score_a, row.score_b),
      });
    }
  }
  // Confronto normal (sem tabela de torneio) guarda o placar direto em
  // match_wins -- já sabe quem é vencedor e perdedor, então não precisa de
  // max/min como a tabela de torneio.
  function normalMatchScore(winnerScore: number | null, loserScore: number | null) {
    if (winnerScore == null || loserScore == null) return undefined;
    const total = winnerScore + loserScore;
    if (total <= 0) return undefined;
    return { margin: (winnerScore - loserScore) / total, winnerPoints: winnerScore, loserPoints: loserScore };
  }

  const records = new Map<string, Map<string, EventPlayerRecord>>();
  for (const [eventId, presentProfiles] of presentByEvent) {
    for (const profileId of presentProfiles) recordFor(records, eventId, profileId).present = true;
  }

  for (const match of matchRows ?? []) {
    // Pré-torneios contam como um racha normal: presença e confrontos.
    if (!match.loser_team_id) continue;
    if (!matchRankedEventIds.has(match.event_id)) continue;
    const winners = match.winning_profile_ids?.length ? match.winning_profile_ids : profileIdsByTeam.get(match.team_id) ?? [];
    const losers = match.losing_profile_ids?.length ? match.losing_profile_ids : profileIdsByTeam.get(match.loser_team_id) ?? [];
    const score = match.match_id ? scoreByMatchId.get(match.match_id) : normalMatchScore(match.winner_score, match.loser_score);
    const cappedMargin = score ? Math.min(MARGIN_CAP, score.margin) : null;
    for (const profileId of winners) {
      const record = recordFor(records, match.event_id, profileId);
      record.wins += 1;
      if (score && cappedMargin !== null) {
        record.marginSum += cappedMargin;
        record.marginGames += 1;
        record.pointsFor += score.winnerPoints;
        record.pointsAgainst += score.loserPoints;
      }
    }
    for (const profileId of losers) {
      const record = recordFor(records, match.event_id, profileId);
      record.losses += 1;
      if (score && cappedMargin !== null) {
        record.marginSum -= cappedMargin;
        record.marginGames += 1;
        record.pointsFor += score.loserPoints;
        record.pointsAgainst += score.winnerPoints;
      }
    }
  }

  // Ajustes manuais ligados a um racha da janela (feitos na tela de ajustes de
  // ranking): vitórias e derrotas somam ao racha; presença positiva marca o
  // jogador como presente e negativa tira a presença desse racha.
  if (adjustmentError) throw new Error(adjustmentError.message);
  const presenceDelta = new Map<string, number>();
  for (const adj of adjustmentRows ?? []) {
    if (!adj.event_id) continue;
    if (adj.metric === "attendance") {
      const key = `${adj.event_id}:${adj.profile_id}`;
      presenceDelta.set(key, (presenceDelta.get(key) ?? 0) + adj.delta);
      continue;
    }
    if (!matchRankedEventIds.has(adj.event_id)) continue;
    const record = recordFor(records, adj.event_id, adj.profile_id);
    if (adj.metric === "wins") record.wins = Math.max(0, record.wins + adj.delta);
    else record.losses = Math.max(0, record.losses + adj.delta);
  }
  for (const [key, delta] of presenceDelta) {
    const [eventId, profileId] = key.split(":");
    if (delta !== 0) recordFor(records, eventId, profileId).present = delta > 0;
  }

  const career = (careerRows ?? []) as { profile_id: string; total: number; before_latest: number }[];
  const currentScores = buildScores(events, records, new Map(career.map((row) => [row.profile_id, row.total])));
  // A tabela de antes usa a contagem sem o último racha.
  const previousScores = previousEvents.length
    ? buildScores(previousEvents, records, new Map(career.map((row) => [row.profile_id, row.before_latest])))
    : new Map<string, ScoreDraft>();
  const currentPositions = positionsFor(currentScores);
  const previousPositions = positionsFor(previousScores);
  const result = new Map<string, SeasonPlayerScore>();

  for (const [profileId, score] of currentScores) {
    const currentPosition = currentPositions.get(profileId);
    const previousPosition = previousPositions.get(profileId);
    const previousScore = previousScores.get(profileId);
    const positionChange = currentPosition && previousPosition ? previousPosition - currentPosition : null;
    const indexChange = currentPosition && previousPosition && previousScore ? roundOne(score.averageIndex - previousScore.averageIndex) : null;
    result.set(profileId, {
      ...score,
      trend: positionChange === null ? "new" : positionChange > 0 ? "up" : positionChange < 0 ? "down" : "same",
      positionChange,
      indexChange,
    });
  }
  return result;
}
