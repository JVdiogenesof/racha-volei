/**
 * Pesquisa de equilíbrio dos times: cada pessoa avalia times sozinhos e
 * confrontos sorteados para ela. Este arquivo só sorteia e valida; não mexe em
 * notas nem na formação dos times dos rachas.
 */
export const SURVEY_TEAMS = 10;
export const SURVEY_MATCHES = 5;
export const SURVEY_TEAM_SIZE = 6;
/** Cookie do "Responder depois": a janela de entrada some por algumas horas. */
export const SURVEY_SNOOZE_COOKIE = "vpa_pesquisa_depois";
export const SURVEY_SNOOZE_SECONDS = 12 * 60 * 60;

export type SurveyCandidate = {
  id: string;
  isSetter: boolean;
  /** Nota geral atual: usada só para montar confrontos plausíveis. */
  strength: number;
  /** Rachas recentes em que a pessoa jogou junto de quem responde. */
  shared: number;
  /** Rachas recentes em que a pessoa jogou. */
  played: number;
};

export type SurveySide = { players: string[]; setter: string };
export type SurveyItem = ({ type: "team" } & SurveySide) | { type: "match"; a: SurveySide; b: SurveySide };

export type TeamRating = "bom" | "medio" | "ruim";
export type SurveyAnswer =
  | { unknown: true }
  | { rating: TeamRating }
  | { balance: "equilibrado" | "desequilibrado"; winner: "a" | "b" };

/** Confere a resposta contra o tipo do item; devolve só os campos esperados. */
export function parseSurveyAnswer(item: SurveyItem, raw: unknown): SurveyAnswer | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  if (value.unknown === true) return { unknown: true };
  if (item.type === "team") {
    return value.rating === "bom" || value.rating === "medio" || value.rating === "ruim" ? { rating: value.rating } : null;
  }
  const balance = value.balance === "equilibrado" || value.balance === "desequilibrado" ? value.balance : null;
  const winner = value.winner === "a" || value.winner === "b" ? value.winner : null;
  return balance && winner ? { balance, winner } : null;
}

/**
 * Sorteia os itens de uma pessoa. Quem já jogou com ela aparece mais, e quem já
 * apareceu na pesquisa dela perde chance, para rodar bastante gente. A própria
 * pessoa nunca aparece. Devolve null se não houver jogadores suficientes.
 */
export function buildSurveyItems(voterId: string, candidates: SurveyCandidate[], random: () => number = Math.random): SurveyItem[] | null {
  const pool = candidates.filter((player) => player.id !== voterId);
  const setters = pool.filter((player) => player.isSetter);
  const others = pool.filter((player) => !player.isSetter);
  if (setters.length < 2 || others.length < (SURVEY_TEAM_SIZE - 1) * 2) return null;

  const used = new Map<string, number>();
  const weight = (player: SurveyCandidate) =>
    (1 + player.shared + Math.min(player.played, 4) * 0.25) / (1 + (used.get(player.id) ?? 0) * 2) ** 2;

  const draw = (from: SurveyCandidate[], count: number) => {
    const available = [...from];
    const picked: SurveyCandidate[] = [];
    while (picked.length < count && available.length) {
      const total = available.reduce((sum, player) => sum + weight(player), 0);
      let ticket = random() * total;
      let index = available.findIndex((player) => (ticket -= weight(player)) <= 0);
      if (index < 0) index = available.length - 1;
      picked.push(...available.splice(index, 1));
    }
    picked.forEach((player) => used.set(player.id, (used.get(player.id) ?? 0) + 1));
    return picked;
  };

  const shuffle = <T,>(list: T[]) => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j]!, copy[i]!];
    }
    return copy;
  };

  const side = (setter: SurveyCandidate, rest: SurveyCandidate[]): SurveySide => ({
    setter: setter.id,
    players: [setter.id, ...shuffle(rest).map((player) => player.id)],
  });

  const seen = new Set<string>();
  const teams: SurveyItem[] = [];
  for (let attempt = 0; teams.length < SURVEY_TEAMS && attempt < SURVEY_TEAMS * 10; attempt += 1) {
    const team = side(draw(setters, 1)[0]!, draw(others, SURVEY_TEAM_SIZE - 1));
    const signature = [...team.players].sort().join(",");
    if (seen.has(signature)) continue;
    seen.add(signature);
    teams.push({ type: "team", ...team });
  }

  const matches: SurveyItem[] = [];
  for (let index = 0; index < SURVEY_MATCHES; index += 1) {
    const [setterA, setterB] = draw(setters, 2) as [SurveyCandidate, SurveyCandidate];
    const rest = draw(others, (SURVEY_TEAM_SIZE - 1) * 2);
    let a: SurveyCandidate[] = [];
    let b: SurveyCandidate[] = [];
    // A maioria dos confrontos é parelha pelas notas atuais (é onde a opinião
    // mais ensina); um a cada três é sorteado solto.
    if (index % 3 === 2) {
      const mixed = shuffle(rest);
      a = mixed.slice(0, SURVEY_TEAM_SIZE - 1);
      b = mixed.slice(SURVEY_TEAM_SIZE - 1);
    } else {
      let sumA = setterA.strength;
      let sumB = setterB.strength;
      for (const player of [...rest].sort((x, y) => y.strength - x.strength || random() - 0.5)) {
        const toA = a.length < SURVEY_TEAM_SIZE - 1 && (b.length >= SURVEY_TEAM_SIZE - 1 || sumA <= sumB);
        if (toA) {
          a.push(player);
          sumA += player.strength;
        } else {
          b.push(player);
          sumB += player.strength;
        }
      }
    }
    const sides = shuffle([side(setterA, a), side(setterB, b)]) as [SurveySide, SurveySide];
    matches.push({ type: "match", a: sides[0], b: sides[1] });
  }

  return [...teams, ...matches];
}
