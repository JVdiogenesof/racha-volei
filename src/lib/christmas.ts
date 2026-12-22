/**
 * Clima de Natal no Início: de 20 a 26 de dezembro (data de Fortaleza, AAAA-MM-DD).
 * Fora dessas datas nada aparece, e volta sozinho no ano seguinte.
 */
export function isChristmasSeason(today: string): boolean {
  const md = today.slice(5);
  return md >= "12-20" && md <= "12-26";
}

/** Evento avisado quando a mensagem de Natal fecha (a retrospectiva espera por ele). */
export const CHRISTMAS_CLOSED_EVENT = "vpa-natal-fechou";

declare global {
  interface Window {
    vpaNatalAberto?: boolean;
  }
}
