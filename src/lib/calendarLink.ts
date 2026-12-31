/** Racha na agenda do celular: link do Google Agenda e arquivo .ics (iPhone e outros). */
export type CalendarEvent = { id: string; date: string; time: string; location: string | null };

/** Não há hora de término no app; os rachas costumam durar de 2h a 2h45. */
const DURATION_MS = 3 * 60 * 60 * 1000;
const SITE = "https://rachavoleiporamor.com.br";

function details(event: CalendarEvent) {
  // Fortaleza não tem horário de verão: sempre -03:00.
  const start = new Date(`${event.date}T${event.time.slice(0, 5)}:00-03:00`);
  const utc = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");
  return {
    title: "Racha Vôlei Por Amor",
    from: utc(start),
    to: utc(new Date(start.getTime() + DURATION_MS)),
    location: event.location ?? "",
    url: `${SITE}/racha/${event.id}`,
  };
}

export function googleCalendarUrl(event: CalendarEvent) {
  const info = details(event);
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE",
    text: info.title,
    dates: `${info.from}/${info.to}`,
    location: info.location,
    details: info.url,
  })}`;
}

const escapeIcs = (text: string) => text.replace(/[\\;,]/g, (char) => `\\${char}`).replace(/\r?\n/g, "\\n");

export function icsFile(event: CalendarEvent, now = new Date()) {
  const info = details(event);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Volei Por Amor//Racha//PT-BR",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:racha-${event.id}@rachavoleiporamor.com.br`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
    `DTSTART:${info.from}`,
    `DTEND:${info.to}`,
    `SUMMARY:${escapeIcs(info.title)}`,
    ...(info.location ? [`LOCATION:${escapeIcs(info.location)}`] : []),
    `URL:${info.url}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcs(info.title)}`,
    "TRIGGER:-PT2H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
