import Link from "@/components/AppLink";
import { ArrowRight, ChevronRight, MapPin, Map as MapIcon, Trophy, type LucideIcon } from "lucide-react";
import { EVENT_STATUS_LABELS } from "@/lib/eventStatus";
import { teamFormatLabel } from "@/lib/rachaFormat";
import { isRegistrationOpen, registrationInputParts } from "@/lib/registrationSchedule";
import { LigaBadge } from "./LigaBadge";

/** Cartões da lista de rachas (aba Rachas). */

export const NR_SPORT_TRAINING_ADDRESS = "NR Sport Training, Rua Maria Josefina Pessoa, 226, Fortaleza, Brazil";
export const NR_SPORT_TRAINING_MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(NR_SPORT_TRAINING_ADDRESS)}`;

export function isNrSportTraining(location: string | null) {
  return !!location && location.toLowerCase().includes("nr sport");
}

export type AttendanceIndicatorData = { label: string; className: string; icon: LucideIcon } | null;

export type RowEvent = {
  id: string;
  date: string;
  time: string | null;
  location: string | null;
  status: string;
  official_list_open: boolean;
  is_pre_torneio: boolean;
  is_mini_torneio: boolean;
  registration_opens_at: string | null;
  invite_only?: boolean;
  team_size: number;
};

/** Situação da lista em uma etiqueta só: aberta, abre tal dia, finalizado... */
function listStatus(event: RowEvent): { label: string; className: string; live?: boolean } | null {
  if (event.status === "cancelled") return { label: "Cancelado", className: "bg-orange-500/15 text-orange-300" };
  if (event.status === "finished") return { label: "Finalizado", className: "bg-white/10 text-white/55" };
  if (event.status !== "open") {
    const info = EVENT_STATUS_LABELS[event.status];
    return info ? { label: info.label, className: info.className } : null;
  }
  if (event.invite_only) return { label: "Só classificados", className: "bg-amber-400/15 text-amber-200" };
  if (isRegistrationOpen(event.registration_opens_at, event.official_list_open)) return { label: "Lista aberta", className: "bg-emerald-400/15 text-emerald-300", live: true };
  if (event.registration_opens_at) {
    const when = new Date(event.registration_opens_at).toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit" });
    return { label: `Lista abre ${when} · ${registrationInputParts(event.registration_opens_at).time}`, className: "bg-fuchsia-400/15 text-fuchsia-200" };
  }
  return { label: "Lista em breve", className: "bg-amber-400/15 text-amber-200" };
}

function StatusPill({ status }: { status: NonNullable<ReturnType<typeof listStatus>> }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${status.className}`}>
      {status.live && (
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-70" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-300" />
        </span>
      )}
      {status.label}
    </span>
  );
}

function Place({ location, teamSize, size = "sm" }: { location: string | null; teamSize: number; size?: "sm" | "md" }) {
  const isArena = isNrSportTraining(location);
  const name = isArena ? "NR Sport Training" : location ?? "Local a definir";
  return (
    <p className={`flex min-w-0 items-center gap-1.5 text-white/60 ${size === "md" ? "text-[13px]" : "text-[12px]"}`}>
      {isArena ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/nr-sport-training-logo.jpg" alt="" className={`shrink-0 rounded-full object-cover ring-1 ring-white/20 ${size === "md" ? "h-5 w-5" : "h-4 w-4"}`} />
      ) : (
        <MapPin className="h-3.5 w-3.5 shrink-0 text-fuchsia-200/70" />
      )}
      <span className="truncate">{name} · {teamFormatLabel(teamSize)}</span>
      {isArena && (
        <a href={NR_SPORT_TRAINING_MAPS_URL} target="_blank" rel="noopener noreferrer" title="Ver no Google Maps" aria-label="Ver localização no Google Maps" className="relative z-10 shrink-0 rounded-md p-0.5 text-white/40 hover:text-fuchsia-200">
          <MapIcon className="h-3.5 w-3.5" strokeWidth={2} />
        </a>
      )}
    </p>
  );
}

/** O próximo racha ganha destaque: data grande, local e o atalho para a lista. */
export function FeaturedEventCard({ event, indicator }: { event: RowEvent; indicator: AttendanceIndicatorData }) {
  const dateObj = new Date(`${event.date}T00:00:00`);
  const status = listStatus(event);
  return (
    <div className={`group relative overflow-hidden rounded-[1.6rem] border border-fuchsia-300/25 bg-[linear-gradient(140deg,#4c1d95_0%,#2e1065_45%,#1a0846_100%)] p-4 shadow-[0_20px_50px_rgba(10,0,40,0.45)] ${event.is_mini_torneio ? "liga-card" : ""}`}>
      <Link href={`/racha/${event.id}`} className="absolute inset-0 z-[1] rounded-[1.6rem]" aria-label="Abrir racha" />
      <span aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-fuchsia-400/20 blur-3xl" />
      <span aria-hidden className="pointer-events-none absolute -bottom-24 -left-10 h-48 w-48 rounded-full bg-violet-400/15 blur-3xl" />
      <div className="relative">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-black uppercase tracking-[0.22em] text-fuchsia-200/80">Próximo racha</span>
          <div className="flex flex-wrap justify-end gap-1.5">
            {event.is_mini_torneio && <LigaBadge />}
            {event.is_pre_torneio && <span className="flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-200"><Trophy className="h-3 w-3" />Pré-torneio</span>}
          </div>
        </div>
        <div className="mt-3 flex items-center gap-3.5">
          <div className="flex h-[4.5rem] w-[4.25rem] shrink-0 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-400 to-violet-600 shadow-[0_10px_26px_rgba(192,38,211,0.4)]">
            <strong className="text-[26px] font-black leading-none text-white">{dateObj.toLocaleDateString("pt-BR", { day: "2-digit" })}</strong>
            <span className="mt-1 text-[10px] font-black uppercase tracking-wider text-white/85">{dateObj.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[22px] font-black capitalize leading-tight text-white">{dateObj.toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "")}</p>
            <p className="text-[15px] font-bold text-white/75">{event.time ? event.time.slice(0, 5) : "Horário a definir"}</p>
            <div className="mt-1"><Place location={event.location} teamSize={event.team_size} size="md" /></div>
          </div>
        </div>
        <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
          {status && <StatusPill status={status} />}
          {indicator && <AttendanceIndicator indicator={indicator} />}
        </div>
        <span className="mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white text-sm font-black text-[#2a1260] transition group-hover:bg-fuchsia-50">
          Ver racha <ArrowRight className="h-4 w-4" strokeWidth={2.75} />
        </span>
      </div>
    </div>
  );
}

export function EventRow({ event, indicator }: { event: RowEvent; indicator: AttendanceIndicatorData }) {
  const dateObj = new Date(`${event.date}T00:00:00`);
  const past = event.status === "finished" || event.status === "cancelled";
  const status = listStatus(event);

  return (
    <div className={`relative flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.045] p-3 transition hover:border-fuchsia-300/25 hover:bg-white/[0.07] ${event.is_mini_torneio && !past ? "liga-card" : ""}`}>
      <Link href={`/racha/${event.id}`} className="absolute inset-0 rounded-2xl" aria-label="Ver racha" />
      <div className={`flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-xl ${past ? "bg-white/[0.07]" : "bg-gradient-to-br from-fuchsia-400/90 to-violet-600"}`}>
        <strong className="text-[18px] font-black leading-none text-white">{dateObj.toLocaleDateString("pt-BR", { day: "2-digit" })}</strong>
        <span className={`mt-1 text-[9px] font-black uppercase tracking-wider ${past ? "text-white/50" : "text-white/85"}`}>{dateObj.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-[14px] font-black capitalize text-white">
            {dateObj.toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "")}
            {event.time ? <span className="font-bold text-white/60"> · {event.time.slice(0, 5)}</span> : null}
          </p>
          {event.is_mini_torneio && <LigaBadge className="shrink-0" />}
        </div>
        <div className="mt-0.5"><Place location={event.location} teamSize={event.team_size} /></div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {status && <StatusPill status={status} />}
          {indicator && <AttendanceIndicator indicator={indicator} />}
          {event.is_pre_torneio && (
            <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300"><Trophy className="h-3 w-3" strokeWidth={2} />Pré-torneio</span>
          )}
        </div>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-white/30" />
    </div>
  );
}

export function AttendanceIndicator({ indicator }: { indicator: NonNullable<AttendanceIndicatorData> }) {
  const Icon = indicator.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-[3px] text-[11px] font-bold ${indicator.className}`}>
      <Icon className="h-3 w-3" strokeWidth={2.25} />
      {indicator.label}
    </span>
  );
}
