import { CalendarPlus, ChevronDown } from "lucide-react";
import { googleCalendarUrl, type CalendarEvent } from "@/lib/calendarLink";
import { calendarLocation } from "@/lib/places";

/** "Salvar na agenda": Google Agenda (Android) ou o calendário do iPhone. */
export function AddToCalendar({ event }: { event: CalendarEvent }) {
  const option = "flex min-h-11 items-center justify-center rounded-xl bg-white/12 px-3 text-center text-sm font-bold text-white hover:bg-white/20";
  return (
    <details className="group rounded-xl bg-black/20">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1.5 px-3 text-sm font-bold text-white/85 [&::-webkit-details-marker]:hidden">
        <CalendarPlus className="h-4 w-4" /> Salvar na agenda
        <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
      </summary>
      <div className="grid grid-cols-2 gap-2 border-t border-white/10 p-3">
        <a href={googleCalendarUrl({ ...event, location: calendarLocation(event.location) })} target="_blank" rel="noopener noreferrer" className={option}>Google Agenda</a>
        <a href={`/racha/${event.id}/agenda`} className={option}>iPhone e outros</a>
      </div>
    </details>
  );
}
