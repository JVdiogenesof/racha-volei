/**
 * Chamada do dia da Copa (quem já chegou na quadra). É só um controle: nada
 * trava jogo nem placar, mesmo com time incompleto.
 */

/** Com até esta quantidade faltando, o time ainda "dá pra jogar". */
export const CHAMADA_TOLERANCIA = 2;

export type TeamArrival = "completo" | "quase" | "aguardando";

export function teamArrival(present: number, size: number): TeamArrival {
  if (present >= size) return "completo";
  return size - present <= CHAMADA_TOLERANCIA && present > 0 ? "quase" : "aguardando";
}

/** Situação de um confronto: os dois completos, dá pra começar, ou ainda esperando gente. */
export function matchArrival(presentA: number, presentB: number, size: number): TeamArrival {
  const a = teamArrival(presentA, size);
  const b = teamArrival(presentB, size);
  if (a === "completo" && b === "completo") return "completo";
  return a !== "aguardando" && b !== "aguardando" ? "quase" : "aguardando";
}

export const MATCH_ARRIVAL_LABEL: Record<TeamArrival, string> = {
  completo: "Pode começar",
  quase: "Dá pra começar",
  aguardando: "Aguardando chegada",
};

export const ARRIVAL_TONE: Record<TeamArrival, string> = {
  completo: "border-emerald-300/40 bg-emerald-500/20 text-emerald-100",
  quase: "border-amber-300/40 bg-amber-400/20 text-amber-100",
  aguardando: "border-white/15 bg-white/5 text-white/60",
};
