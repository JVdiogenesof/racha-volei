type MatchState = { id: string; score_a: number | null; score_b: number | null; team_a_id: string; team_b_id: string; scheduled_at: string | null };
type Person = { profile_id: string };

/**
 * Resumo do que muda na tela de jogos da Copa durante o dia (placares, chamada
 * e jogadores revelados). O celular compara com o que está na tela e só pede a
 * tela de novo ao servidor quando algo mudou de verdade.
 */
export function copaSignature({ matches, checkins, members }: { matches: MatchState[]; checkins: Person[]; members: Person[] }) {
  const ids = (rows: Person[]) => rows.map((row) => row.profile_id).sort().join(",");
  const games = matches
    .map((match) => [match.id, match.team_a_id, match.team_b_id, match.score_a ?? "", match.score_b ?? "", match.scheduled_at ?? ""].join(":"))
    .sort()
    .join(",");
  return `${games}|${ids(checkins)}|${ids(members)}`;
}
