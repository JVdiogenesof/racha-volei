import Link from "@/components/AppLink";
import { ArrowRight, CalendarDays, CheckCircle2, MapPin } from "lucide-react";
import { EventLogo } from "@/components/EventLogo";
import { eventTheme, themedCardStyle } from "@/lib/eventStyle";
import type { MyDonation } from "@/lib/myDonations";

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
export function HomeEventCard({ event, raised, mine = null }: { event: HomeEvent; raised: number; mine?: MyDonation | null }) {
  const theme = eventTheme(event.theme_id);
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

      <p className="mt-3 text-[11px] font-semibold text-white/65">{money(raised)} arrecadados</p>

      {mine && (
        <p className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-500/20 px-3 py-2 text-sm font-bold text-emerald-100">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" strokeWidth={2.25} /> Você já pagou {money(mine.total)}
        </p>
      )}

      <p className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold text-white" style={{ background: theme.deep, boxShadow: `inset 0 0 0 1.5px ${theme.accent}88` }}>
        {mine ? "Pagar de novo, se quiser" : event.min_amount ? `Participar · a partir de ${money(Number(event.min_amount))}` : "Participar · valor livre"} <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
      </p>
    </Link>
  );
}
