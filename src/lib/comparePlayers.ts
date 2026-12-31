import type { Played } from "@/lib/playedMatches";

export type SideStats = { rachas: number; games: number; wins: number; percentage: number | null; balance: number; mvps: number };
export type PlayerComparison = {
  a: SideStats;
  b: SideStats;
  /** Rachas em que os dois estavam. */
  sharedRachas: number;
  together: { games: number; wins: number };
  against: { games: number; aWins: number; bWins: number };
  /** Último racha em que se enfrentaram (AAAA-MM-DD). */
  lastDuel: string | null;
};

export function statsFor(played: Played, id: string): SideStats {
  let games = 0, wins = 0, balance = 0;
  for (const match of played.matches) {
    const won = match.winners.includes(id);
    if (!won && !match.losers.includes(id)) continue;
    games += 1;
    if (won) wins += 1;
    const diff = match.high != null && match.low != null ? match.high - match.low : 0;
    balance += won ? diff : -diff;
  }
  return {
    rachas: played.events.filter((event) => played.present.get(event.id)?.has(id)).length,
    games,
    wins,
    percentage: games ? Math.round((wins / games) * 100) : null,
    balance,
    mvps: played.events.filter((event) => event.mvpIds.includes(id)).length,
  };
}

export function comparePlayers(played: Played, a: string, b: string): PlayerComparison {
  const dateOf = new Map(played.events.map((event) => [event.id, event.date]));
  const together = { games: 0, wins: 0 };
  const against = { games: 0, aWins: 0, bWins: 0 };
  let lastDuel: string | null = null;
  for (const { winners, losers, eventId } of played.matches) {
    const aWon = winners.includes(a), bWon = winners.includes(b);
    const aLost = losers.includes(a), bLost = losers.includes(b);
    if ((aWon && bWon) || (aLost && bLost)) {
      together.games += 1;
      if (aWon) together.wins += 1;
    } else if ((aWon && bLost) || (bWon && aLost)) {
      against.games += 1;
      if (aWon) against.aWins += 1;
      else against.bWins += 1;
      const date = dateOf.get(eventId) ?? null;
      if (date && (!lastDuel || date > lastDuel)) lastDuel = date;
    }
  }
  return {
    a: statsFor(played, a),
    b: statsFor(played, b),
    sharedRachas: played.events.filter((event) => played.present.get(event.id)?.has(a) && played.present.get(event.id)?.has(b)).length,
    together,
    against,
    lastDuel,
  };
}
