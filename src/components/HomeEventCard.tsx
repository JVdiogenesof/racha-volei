import Link from "@/components/AppLink";
import { ArrowRight, CalendarDays, MapPin, Target } from "lucide-react";
import { EventLogo } from "@/components/EventLogo";
import { eventTheme, themedCardStyle } from "@/lib/eventStyle";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export type HomeEvent = {
  id: string;
  kind: string;
  title: string;
  description: string | null;
  logo_id: string | null;
  theme_id: string | null;
  min_amount: number | null;
  goal_amount: number | null;
  event_date: string | null;
  event_time: string | null;
  location: string | null;
};

/** Card de um evento de apoio (confra etc.) na tela inicial, na cor e com o logo escolhidos. */
export function HomeEventCard({ event, raised }: { event: HomeEvent; raised: number }) {
  const theme = eventTheme(event.theme_id);
  const goal = event.goal_amount ? Number(event.goal_amount) : null;
  const progress = goal ? Math.min(100, Math.round((raised / goal) * 100)) : null;
  const kindLabel = event.kind === "confra" ? "Confra" : event.kind === "evento" ? "Evento" : "Campanha";
  const day = event.event_date
    ? new Date(`${event.event_date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", "")
    : null;

  return (
    <Link href={`/apoiar#evento-${event.id}`} className="block rounded-3xl border p-4 transition hover:brightness-110" style={themedCardStyle(theme)}>
      <div className="flex items-start gap-3">
        <EventLogo logoId={event.logo_id} themeId={event.theme_id} size={68} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-black uppercase tracking-[0.18em]" style={{ color: theme.accent }}>{kindLabel}</p>
          <h2 className="text-lg font-black leading-tight text-white text-balance">{event.title}</h2>
          {(day || event.location) && (
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-semibold text-white/75">
              {day && <span className="inline-flex items-center gap-1 capitalize"><CalendarDays className="h-3.5 w-3.5" strokeWidth={2.25} /> {day}{event.event_time ? ` · ${event.event_time.slice(0, 5)}` : ""}</span>}
              {event.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" strokeWidth={2.25} /> {event.location}</span>}
            </p>
          )}
          {event.description && <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-white/70">{event.description}</p>}
        </div>
      </div>

      {progress !== null && (
        <div className="mt-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-white/65">
            <span>{money(raised)} arrecadados</span>
            <span className="inline-flex items-center gap-1"><Target className="h-3 w-3" /> Meta {money(goal!)}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full" style={{ width: `${progress}%`, background: `linear-gradient(90deg, ${theme.from}, ${theme.accent})` }} />
          </div>
        </div>
      )}

      <p className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold text-white" style={{ background: theme.deep, boxShadow: `inset 0 0 0 1.5px ${theme.accent}88` }}>
        {event.min_amount ? `Participar · a partir de ${money(Number(event.min_amount))}` : "Participar · valor livre"} <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
      </p>
    </Link>
  );
}
