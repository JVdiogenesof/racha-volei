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
