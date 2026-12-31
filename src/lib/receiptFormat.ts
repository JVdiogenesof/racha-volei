const TZ = "America/Fortaleza";

export const SOURCE_LABEL: Record<string, string> = {
  pix: "Pix (Mercado Pago)",
  balance: "Saldo do app",
  cash: "Pago à organização",
  exempt: "Isento",
  coin: "Moedas VPA (racha grátis)",
};

/**
 * Como a pessoa entrou na lista, para o comprovante: levantador (ocupou uma vaga
 * de levantador) ou jogador comum. Quem é levantador mas entrou sem vaga de
 * levantador (vagas cheias) recebe o motivo.
 */
export function playRoleLabel(usesSetterSpot: boolean | null | undefined, isSetter: boolean) {
  if (usesSetterSpot) return "Levantador";
  return isSetter ? "Jogador comum (vagas de levantador cheias)" : "Jogador comum";
}

export function money(value: number | null | undefined) {
  if (value == null) return "—";
  return Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function dateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ });
}

export function eventDayLabel(date: string) {
  return new Date(`${date}T12:00:00-03:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: TZ });
}

/** "10:00:00" vira "10h"; "18:30" vira "18h30". */
export function rachaHour(time: string | null | undefined) {
  const [hour, minute] = String(time ?? "").split(":");
  return hour && minute ? `${Number(hour)}h${minute === "00" ? "" : minute}` : null;
}
