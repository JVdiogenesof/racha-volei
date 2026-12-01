/** Pesquisa de Satisfação: notas de 0 a 5 e comentário livre. */
export const FEEDBACK_QUESTIONS = [
  { key: "location", label: "Localização do racha" },
  { key: "booking", label: "Sistema de reserva de vagas" },
  { key: "balance", label: "Nivelamento dos times" },
  { key: "communication", label: "Comunicação dos administradores (ADMs)" },
  { key: "rules", label: "Regras do racha" },
  { key: "ranking", label: "Sistema de ranking" },
  { key: "events", label: "Eventos (torneios, aniversários e confraternizações)" },
] as const;

export const FEEDBACK_SCALE = [
  "Insatisfeito",
  "Pouco satisfeito",
  "Parcialmente satisfeito",
  "Satisfeito",
  "Bastante satisfeito",
  "Muito satisfeito",
] as const;

export type FeedbackKey = (typeof FEEDBACK_QUESTIONS)[number]["key"];
export const FEEDBACK_MAX_COMMENT = 1000;
