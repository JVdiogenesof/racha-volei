import { generateRoundRobinPairs, roundRobinPairKey } from "@/lib/torneioStandings";

/**
 * Ordem SUGERIDA dos próximos confrontos de um racha comum: primeiro quem
 * menos se enfrentou; no empate, a ordem de todos contra todos. Não grava
 * nada: o organizador pode jogar em qualquer ordem.
 */
export function suggestNextPairs(teamIds: string[], played: [string, string][], amount: number): [string, string][] {
  const pairs = generateRoundRobinPairs(teamIds);
  if (!pairs.length) return [];
  const times = new Map<string, number>(pairs.map(([a, b]) => [roundRobinPairKey(a, b), 0]));
  const count = (a: string, b: string) => {
    const key = roundRobinPairKey(a, b);
    if (times.has(key)) times.set(key, times.get(key)! + 1);
  };
  for (const [a, b] of played) count(a, b);

  const next: [string, string][] = [];
  for (let index = 0; index < amount; index += 1) {
    const pair = pairs.reduce((best, item) =>
      times.get(roundRobinPairKey(...item))! < times.get(roundRobinPairKey(...best))! ? item : best,
    );
    next.push(pair);
    count(...pair);
  }
  return next;
}
