import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Retrospectiva pessoal do ano. Os números são calculados fora do app (todos os
 * rachas do ano, mesma conta do vídeo da retrospectiva) e gravados em
 * public.year_recaps; cada pessoa só lê o seu (RLS).
 */
export const YEAR_RECAP_YEAR = 2026;

/** Em teste: só JV e Vidal veem. Para liberar a todos, devolver true aqui. */
const TESTERS = new Set([
  "ea6c4b3a-a774-4ccd-a705-c14220193812", // JV
  "8048d01b-6fca-4b92-afb4-22677d392d47", // Vidal
]);

/** Até quando a retrospectiva fica no Início (data de Fortaleza, AAAA-MM-DD). */
const SHOW_UNTIL = "2027-01-31";

export function canSeeYearRecap(profileId: string, today: string): boolean {
  return TESTERS.has(profileId) && today <= SHOW_UNTIL;
}

type Person = { nome: string; foto: string | null };

export type YearRecapData = {
  v: 1;
  nome: string;
  foto: string | null;
  estreia: string | null;
  rachas: number;
  totalRachas: number;
  jogos: number;
  vitorias: number;
  aproveitamento: number | null;
  parceiro: (Person & { jogos: number; vitorias: number }) | null;
  duplaVitorias: (Person & { jogos: number; vitorias: number }) | null;
  rival: (Person & { jogos: number; minhas: number; dele: number }) | null;
  finais: number;
  destaques: number;
  levantou: number;
  ranking: { primeira: number; primeiraData: string; melhor: number; agora: number | null } | null;
  indiceAno: { valor: number; posicao: number; total: number } | null;
  numero1: { posicao: number; categoria: string } | null;
  premios: string[];
  grupo: { rachas: number; jogos: number; atletas: number; pontos: number };
};

export type YearRecap = { data: YearRecapData; seen: boolean };

export async function getYearRecap(supabase: SupabaseClient, profileId: string): Promise<YearRecap | null> {
  const { data, error } = await supabase
    .from("year_recaps")
    .select("data, seen_at")
    .eq("profile_id", profileId)
    .eq("year", YEAR_RECAP_YEAR)
    .maybeSingle();
  if (error || !data) return null;
  const recap = data.data as YearRecapData;
  if (recap?.v !== 1) return null;
  return { data: recap, seen: Boolean(data.seen_at) };
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? name;
}

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export function dayMonth(date: string) {
  const [, m, d] = date.split("-").map(Number);
  return `${d} de ${MONTHS[(m ?? 1) - 1]}`;
}
