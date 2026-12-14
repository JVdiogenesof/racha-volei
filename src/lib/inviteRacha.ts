/** Racha fechado para os classificados do ranking (events.invite_only). */

const TZ = "America/Fortaleza";

/** "quinta-feira, 17/12, às 20h" */
export function paymentDeadlineLabel(iso: string) {
  const moment = new Date(iso);
  const day = moment.toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "2-digit" });
  const [hour, minute] = moment.toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).split(":");
  return `${day}, às ${Number(hour)}h${minute === "00" ? "" : minute}`;
}

export function paymentDeadlinePassed(iso: string, now = Date.now()) {
  return new Date(iso).getTime() < now;
}

/**
 * Prazo de cada pessoa (mesma regra de public.invite_payment_due no banco): o
 * prazo do racha ou 24h depois de entrar na lista, o que for mais tarde, nunca
 * depois das 19h da véspera. Passou sem pagar, a vaga vai para a reserva.
 */
export function paymentDueAt(deadline: string, confirmedAt: string | null, eventDate: string) {
  const entered = confirmedAt ? new Date(confirmedAt).getTime() + 24 * 60 * 60 * 1000 : 0;
  const eve = new Date(`${eventDate}T19:00:00-03:00`).getTime() - 24 * 60 * 60 * 1000;
  return new Date(Math.min(Math.max(new Date(deadline).getTime(), entered), eve)).toISOString();
}
