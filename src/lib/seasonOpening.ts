import { formatRegistrationOpening, rachaDayParts } from "@/lib/rachaDates";
import { isRegistrationOpen, registrationInputParts } from "@/lib/registrationSchedule";

type OpenerEvent = { date: string; time: string | null; status: string; official_list_open: boolean; registration_opens_at: string | null };
export type SeasonCountdown = { text: string; big?: string; unit?: string };

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const dayUnit = (n: number) => (n === 1 ? "dia" : "dias");

/** Contagem da faixa da temporada: primeiro para a lista abrir, depois para o jogo. `today` é a data de Fortaleza. */
export function seasonCountdown(event: OpenerEvent, today: string, now = Date.now()): SeasonCountdown {
  if (event.status === "in_progress") return { text: "O primeiro racha do ano está rolando!" };
  if (!isRegistrationOpen(event.registration_opens_at, event.official_list_open, now) && event.registration_opens_at) {
    const { date, time } = registrationInputParts(event.registration_opens_at);
    const days = daysBetween(today, date);
    if (days <= 0) return { text: `A lista do primeiro racha abre hoje às ${time}` };
    return { text: "A lista do primeiro racha do ano abre em", big: String(days), unit: dayUnit(days) };
  }
  const days = daysBetween(today, event.date);
  if (days <= 0) return { text: "O primeiro racha do ano é hoje!" };
  return { text: "Lista aberta! O primeiro racha do ano é em", big: String(days), unit: dayUnit(days) };
}

/** Linha do primeiro racha na tela de boas-vindas. */
export function seasonOpenerNote(event: OpenerEvent, now = Date.now()): { title: string; detail: string } {
  const day = rachaDayParts(event.date);
  const opens = !isRegistrationOpen(event.registration_opens_at, event.official_list_open, now) && event.registration_opens_at;
  return {
    title: `1º racha: ${day.weekdayLong}, ${event.date.slice(8, 10)}/${event.date.slice(5, 7)}${event.time ? ` às ${event.time.slice(0, 5)}` : ""}`,
    detail: opens ? `A lista abre ${formatRegistrationOpening(opens)}` : "A lista já está aberta",
  };
}
