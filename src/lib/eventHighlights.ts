import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPresentProfileIdsByEvent } from "@/lib/presence";
import { getSeasonRanking } from "@/lib/seasonRanking";
import { embedAvatarUrls } from "@/lib/serverImageData";
import type { Community } from "@/lib/community";

/**
 * Destaques de um racha encerrado para a arte de resumo. Cada destaque só vem
 * preenchido quando os dados de fato sustentam: placar lançado, estreante de
 * verdade, aniversário perto da data, posição que mudou no Índice. Quando não
 * há, o campo vem vazio e a arte simplesmente não mostra aquele bloco.
 */
export type HighlightPerson = { profileId: string; fullName: string; avatarUrl: string | null };
export type GameHighlight = { winnerTeam: string; loserTeam: string; winnerScore: number; loserScore: number; winners: string[] };

export type EventHighlights = {
  event: { id: string; date: string; time: string | null; location: string | null; isPreTournament: boolean; isMiniTournament: boolean };
  playedCount: number;
  totalGames: number;
  /** Soma dos pontos dos dois lados de todos os jogos com placar; null se nenhum jogo tem placar. */
  totalPoints: number | null;
  topWinners: (HighlightPerson & { wins: number; losses: number; unbeaten: boolean })[];
  blowout: GameHighlight | null;
  closest: GameHighlight | null;
  /** Melhor saldo de pontos (feitos menos sofridos): todo mundo que empatou no maior saldo (em geral o time inteiro). */
  balance: { people: HighlightPerson[]; games: number; balance: number } | null;
  newcomers: HighlightPerson[];
  birthdays: (HighlightPerson & { day: string; exact: boolean })[];
  risers: (HighlightPerson & { positions: number; points: number | null })[];
};

// Regras dos destaques (ajustáveis aqui).
const BLOWOUT_MIN_DIFF = 6;
const BLOWOUT_MIN_RATIO = 0.2;
const CLOSEST_MAX_DIFF = 3;
const BALANCE_MIN_GAMES = 3;
const BIRTHDAY_WINDOW_DAYS = 3;
const TOP_WINNERS = 6;

type GameRow = {
  event_id: string;
  match_id: string | null;
  team_id: string;
  loser_team_id: string | null;
  winning_profile_ids: string[] | null;
  losing_profile_ids: string[] | null;
  winner_score: number | null;
  loser_score: number | null;
};

const firstName = (fullName: string) => fullName.trim().split(/\s+/)[0] ?? fullName;

export async function getEventHighlights(supabase: SupabaseClient, eventId: string): Promise<EventHighlights | null> {
  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("id, date, time, location, status, community, is_pre_torneio, is_mini_torneio, counts_for_ranking")
    .eq("id", eventId)
    .maybeSingle();
  if (eventError) throw new Error(eventError.message);
  if (!event) return null;
  const community = event.community as Community;

  const { data: generation } = await supabase.from("team_generations").select("id").eq("event_id", eventId).order("generated_at", { ascending: false }).limit(1).maybeSingle();
  const { data: teamRows } = generation ? await supabase.from("teams").select("id, team_number, name").eq("generation_id", generation.id) : { data: [] };
  const teamName = new Map((teamRows ?? []).map((team) => [team.id as string, (team.name as string | null) || `Time ${team.team_number}`]));
  const teamIds = [...teamName.keys()];

  const [{ data: memberRows }, { data: gameRows }, { data: scoreRows }, presence] = await Promise.all([
    teamIds.length ? supabase.from("team_members").select("team_id, profile_id").in("team_id", teamIds) : Promise.resolve({ data: [] as { team_id: string; profile_id: string }[] }),
    supabase
      .from("match_wins")
      .select("event_id, match_id, team_id, loser_team_id, winning_profile_ids, losing_profile_ids, winner_score, loser_score")
      .eq("event_id", eventId)
      .not("loser_team_id", "is", null)
      .order("recorded_at"),
    supabase.from("tournament_matches").select("id, score_a, score_b").eq("event_id", eventId).not("score_a", "is", null).not("score_b", "is", null),
    getPresentProfileIdsByEvent(supabase, [eventId]),
  ]);

  const membersByTeam = new Map<string, string[]>();
  for (const row of memberRows ?? []) membersByTeam.set(row.team_id, [...(membersByTeam.get(row.team_id) ?? []), row.profile_id]);
  const tournamentScore = new Map((scoreRows ?? []).map((row) => [row.id as string, { high: Math.max(row.score_a, row.score_b), low: Math.min(row.score_a, row.score_b) }]));

  // Cada jogo com quem ganhou, quem perdeu e o placar (quando existe).
  type Game = { winners: string[]; losers: string[]; winnerTeam: string; loserTeam: string; winnerScore: number | null; loserScore: number | null };
  const games: Game[] = ((gameRows ?? []) as GameRow[]).map((row) => {
    const fromTable = row.match_id ? tournamentScore.get(row.match_id) : undefined;
    const winnerScore = fromTable?.high ?? row.winner_score;
    const loserScore = fromTable?.low ?? row.loser_score;
    const valid = winnerScore != null && loserScore != null && winnerScore + loserScore > 0;
    return {
      winners: row.winning_profile_ids?.length ? row.winning_profile_ids : membersByTeam.get(row.team_id) ?? [],
      losers: row.losing_profile_ids?.length ? row.losing_profile_ids : row.loser_team_id ? membersByTeam.get(row.loser_team_id) ?? [] : [],
      winnerTeam: teamName.get(row.team_id) ?? "Time vencedor",
      loserTeam: row.loser_team_id ? teamName.get(row.loser_team_id) ?? "Time adversário" : "Time adversário",
      winnerScore: valid ? winnerScore : null,
      loserScore: valid ? loserScore : null,
    };
  });

  const wins = new Map<string, number>();
  const losses = new Map<string, number>();
  const against = new Map<string, { points: number; scored: number; games: number }>();
  const bump = (map: Map<string, number>, id: string) => map.set(id, (map.get(id) ?? 0) + 1);
  for (const game of games) {
    for (const id of game.winners) {
      bump(wins, id);
      if (game.loserScore != null) {
        const entry = against.get(id) ?? { points: 0, scored: 0, games: 0 };
        against.set(id, { points: entry.points + game.loserScore, scored: entry.scored + (game.winnerScore ?? 0), games: entry.games + 1 });
      }
    }
    for (const id of game.losers) {
      bump(losses, id);
      if (game.winnerScore != null) {
        const entry = against.get(id) ?? { points: 0, scored: 0, games: 0 };
        against.set(id, { points: entry.points + game.winnerScore, scored: entry.scored + (game.loserScore ?? 0), games: entry.games + 1 });
      }
    }
  }

  const scored = games.filter((game) => game.winnerScore != null && game.loserScore != null);
  const toHighlight = (game: Game): GameHighlight => ({
    winnerTeam: game.winnerTeam,
    loserTeam: game.loserTeam,
    winnerScore: game.winnerScore!,
    loserScore: game.loserScore!,
    winners: game.winners.map((id) => id),
  });
  const byDiff = [...scored].sort((a, b) => b.winnerScore! - b.loserScore! - (a.winnerScore! - a.loserScore!));
  const blowoutGame = byDiff[0];
  const blowoutDiff = blowoutGame ? blowoutGame.winnerScore! - blowoutGame.loserScore! : 0;
  const blowoutRaw = blowoutGame && blowoutDiff >= BLOWOUT_MIN_DIFF && blowoutDiff / (blowoutGame.winnerScore! + blowoutGame.loserScore!) >= BLOWOUT_MIN_RATIO ? blowoutGame : null;
  const closestGame = [...scored].filter((game) => game !== blowoutRaw && game.winnerScore! - game.loserScore! <= CLOSEST_MAX_DIFF && game.winnerScore! - game.loserScore! >= 1)
    .sort((a, b) => a.winnerScore! - a.loserScore! - (b.winnerScore! - b.loserScore!))[0] ?? null;

  // Melhor saldo: maior diferença entre pontos feitos e sofridos no racha, entre quem jogou o mínimo de jogos com placar.
  // Empatados entram juntos (em geral é o time inteiro).
  const balanceCandidates = [...against.entries()]
    .filter(([, value]) => value.games >= BALANCE_MIN_GAMES)
    .map(([profileId, value]) => ({ profileId, games: value.games, scored: value.scored, conceded: value.points, balance: value.scored - value.points }))
    .sort((a, b) => b.balance - a.balance || b.games - a.games || (wins.get(b.profileId) ?? 0) - (wins.get(a.profileId) ?? 0));
  const balanceBest = balanceCandidates[0] ?? null;
  // Completa com o resto do time do melhor saldo (quem entrou no meio e tem saldo diferente também é do time).
  const balanceIds: string[] = balanceBest ? balanceCandidates.filter((candidate) => candidate.balance === balanceBest.balance).map((candidate) => candidate.profileId) : [];
  if (balanceBest) {
    const bestTeamMembers = [...membersByTeam.values()].find((members) => members.includes(balanceBest.profileId)) ?? [];
    for (const id of bestTeamMembers) if (!balanceIds.includes(id) && (against.get(id)?.games ?? 0) > 0) balanceIds.push(id);
  }
  const balancePicks = balanceIds.slice(0, 6).map((profileId) => balanceCandidates.find((candidate) => candidate.profileId === profileId) ?? { profileId, games: against.get(profileId)?.games ?? 0, scored: 0, conceded: 0, balance: 0 });

  const present = presence.get(eventId) ?? new Set<string>([...wins.keys(), ...losses.keys()]);

  // Estreantes: quem joga hoje e não esteve em nenhum racha encerrado antes.
  const { data: earlierEvents } = await supabase
    .from("events")
    .select("id")
    .eq("community", community)
    .eq("status", "finished")
    .lt("date", event.date);
  const earlierIds = (earlierEvents ?? []).map((row) => row.id as string);
  const earlierPresence = earlierIds.length ? await getPresentProfileIdsByEvent(supabase, earlierIds) : new Map<string, Set<string>>();
  const seenBefore = new Set<string>();
  for (const set of earlierPresence.values()) for (const id of set) seenBefore.add(id);
  const newcomerIds = [...present].filter((id) => !seenBefore.has(id));

  // Quem mais subiu: só vale se este é o último racha contado no ranking (a seta é "desde o racha anterior").
  const { data: latestCounted } = await supabase
    .from("events")
    .select("id")
    .eq("community", community)
    .eq("status", "finished")
    .eq("counts_for_ranking", true)
    .order("date", { ascending: false })
    .limit(1)
    .maybeSingle();
  const isLatestCounted = event.counts_for_ranking && latestCounted?.id === eventId;
  const riserScores = isLatestCounted
    ? [...(await getSeasonRanking(supabase, community)).values()]
        .filter((score) => score.positionChange != null && score.positionChange > 0 && present.has(score.profileId))
        .sort((a, b) => (b.positionChange ?? 0) - (a.positionChange ?? 0) || (b.indexChange ?? 0) - (a.indexChange ?? 0))
        .slice(0, 3)
    : [];

  // Quem precisa de nome e foto: só os que aparecem na arte.
  const topIds = [...wins.keys()].sort((a, b) => (wins.get(b) ?? 0) - (wins.get(a) ?? 0) || (losses.get(a) ?? 0) - (losses.get(b) ?? 0));
  const shownTop = topIds.slice(0, TOP_WINNERS);
  const winnersAll = new Set<string>([...(blowoutRaw?.winners ?? []), ...(closestGame?.winners ?? [])]);
  const needIds = new Set<string>([...shownTop, ...newcomerIds.slice(0, 12), ...riserScores.map((score) => score.profileId), ...balancePicks.map((pick) => pick.profileId), ...winnersAll]);
  const { data: profileRows } = needIds.size
    ? await supabase.from("profiles").select("id, full_name, avatar_url").in("id", [...needIds])
    : { data: [] as { id: string; full_name: string; avatar_url: string | null }[] };
  const profileById = new Map((profileRows ?? []).map((row) => [row.id as string, row]));
  const personFor = (profileId: string) => {
    const row = profileById.get(profileId);
    return { profileId, fullName: (row?.full_name as string | undefined) ?? "Jogador", avatarUrl: (row?.avatar_url as string | null | undefined) ?? null };
  };

  // Aniversariantes entre quem jogou, até BIRTHDAY_WINDOW_DAYS dias antes ou depois do racha.
  const { data: birthdayRows } = present.size
    ? await supabase.rpc("member_birthdays").select("id, full_name, avatar_url, birthdate").in("id", [...present]).not("birthdate", "is", null).then(({ data, error }) => ({ data: data as { id: string; full_name: string; avatar_url: string | null; birthdate: string }[] | null, error }))
    : { data: [] as { id: string; full_name: string; avatar_url: string | null; birthdate: string }[] };
  const eventDay = new Date(`${event.date}T12:00:00Z`);
  const birthdays = (birthdayRows ?? []).flatMap((row) => {
    const [, month, day] = String(row.birthdate).split("-").map(Number);
    if (!month || !day) return [];
    // O aniversário no ano do racha, e nos anos vizinhos (virada de dezembro para janeiro).
    const gaps = [eventDay.getUTCFullYear() - 1, eventDay.getUTCFullYear(), eventDay.getUTCFullYear() + 1].map((year) => Math.round((Date.UTC(year, month - 1, day, 12) - eventDay.getTime()) / 86_400_000));
    const gap = gaps.reduce((best, value) => (Math.abs(value) < Math.abs(best) ? value : best), gaps[0]!);
    if (Math.abs(gap) > BIRTHDAY_WINDOW_DAYS) return [];
    return [{ profileId: row.id as string, fullName: row.full_name as string, avatarUrl: (row.avatar_url as string | null) ?? null, day: `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}`, exact: gap === 0, gap }];
  }).sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap));

  // Fotos embutidas só para quem aparece.
  const [topWithPhotos, newcomers, risers, birthdayPeople] = await Promise.all([
    embedAvatarUrls(shownTop.map((id) => ({ ...personFor(id), wins: wins.get(id) ?? 0, losses: losses.get(id) ?? 0 }))),
    embedAvatarUrls(newcomerIds.map(personFor)),
    embedAvatarUrls(riserScores.map((score) => ({ ...personFor(score.profileId), positions: score.positionChange ?? 0, points: score.indexChange }))),
    embedAvatarUrls(birthdays.slice(0, 6)),
  ]);
  const balancePeople = balanceBest ? await embedAvatarUrls(balancePicks.map((pick) => personFor(pick.profileId))) : [];
  const balanceWithPhoto = balanceBest ? { people: balancePeople, games: Math.max(...balancePicks.map((pick) => pick.games)), balance: balanceBest.balance } : null;
  const names = (ids: string[]) => ids.map((id) => firstName(personFor(id).fullName));

  const totalPoints = scored.length ? scored.reduce((sum, game) => sum + game.winnerScore! + game.loserScore!, 0) : null;

  return {
    event: { id: event.id, date: event.date, time: event.time, location: event.location, isPreTournament: event.is_pre_torneio, isMiniTournament: event.is_mini_torneio },
    playedCount: present.size,
    totalGames: games.length,
    totalPoints,
    topWinners: topWithPhotos.map((person) => ({ ...person, unbeaten: person.losses === 0 && person.wins >= 2 })),
    blowout: blowoutRaw ? { ...toHighlight(blowoutRaw), winners: names(blowoutRaw.winners) } : null,
    closest: closestGame ? { ...toHighlight(closestGame), winners: names(closestGame.winners) } : null,
    balance: balanceWithPhoto,
    newcomers,
    birthdays: birthdayPeople.map(({ gap, ...person }) => { void gap; return person; }),
    risers,
  };
}
