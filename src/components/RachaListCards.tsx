import Link from "@/components/AppLink";
import { ArrowRight, ChevronRight, MapPin, Map as MapIcon, Trophy, type LucideIcon } from "lucide-react";
import { EVENT_STATUS_LABELS } from "@/lib/eventStatus";
import { teamFormatLabel } from "@/lib/rachaFormat";
import { isRegistrationOpen, registrationInputParts } from "@/lib/registrationSchedule";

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
    <p className={`flex min-w-0 items-center gap-1.5 font-bold ${size === "md" ? "text-[13px]" : "text-[12px]"}`}>
      {isArena ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/nr-sport-training-logo.jpg" alt="" className={`shrink-0 rounded-full object-cover ${size === "md" ? "h-5 w-5" : "h-4 w-4"}`} />
      ) : (
        <MapPin className="h-3.5 w-3.5 shrink-0" />
      )}
      <span className="truncate">{name} · {teamFormatLabel(teamSize)}</span>
      {isArena && (
        <a href={NR_SPORT_TRAINING_MAPS_URL} target="_blank" rel="noopener noreferrer" title="Ver no Google Maps" aria-label="Ver localização no Google Maps" className="relative z-10 shrink-0 rounded-md p-0.5 opacity-70 hover:opacity-100">
          <MapIcon className="h-3.5 w-3.5" strokeWidth={2} />
        </a>
      )}
    </p>
  );
}

/** Etiquetas de situação sobre fundo escuro, para lerem em cima de qualquer cor. */
function Pills({ status, indicator }: { status: ReturnType<typeof listStatus>; indicator: AttendanceIndicatorData }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {status && <span className="inline-flex rounded-full bg-[#1b0b47]"><StatusPill status={status} /></span>}
      {indicator && <span className="inline-flex rounded-full bg-[#1b0b47]"><AttendanceIndicator indicator={indicator} /></span>}
    </div>
  );
}

function dateParts(date: string) {
  const dateObj = new Date(`${date}T00:00:00`);
  return {
    day: dateObj.toLocaleDateString("pt-BR", { day: "2-digit" }),
    month: dateObj.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
    weekday: dateObj.toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", ""),
  };
}

const hourLabel = (time: string | null) => (time ? time.slice(0, 5).replace(":00", "h").replace(":", "h") : null);

/** O próximo racha ganha destaque: data grande, local e o atalho para a lista. */
export function FeaturedEventCard({ event, indicator }: { event: RowEvent; indicator: AttendanceIndicatorData }) {
  const date = dateParts(event.date);
  const status = listStatus(event);
  return (
    <div className="mz-bloco mz-lima p-4">
      <Link href={`/racha/${event.id}`} className="absolute inset-0 z-[1] rounded-[1.5rem]" aria-label="Abrir racha" />
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mz-escuro rounded-lg px-2.5 py-1 text-[11px] font-black">Próximo</span>
        {event.is_mini_torneio && <span className="mz-roxo rounded-lg px-2.5 py-1 text-[11px] font-black">Liga VPA</span>}
        {event.is_pre_torneio && <span className="mz-amarelo flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black"><Trophy className="h-3 w-3" />Pré-torneio</span>}
      </div>
      <div className="mt-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="mz-titulo break-words text-[clamp(2.2rem,11vw,3.4rem)]">{date.weekday}</p>
          <p className="mz-titulo mb-1 text-2xl">{hourLabel(event.time) ?? "Horário a definir"}</p>
          <Place location={event.location} teamSize={event.team_size} size="md" />
        </div>
        <p className="shrink-0 text-center">
          <span className="mz-titulo block text-[clamp(4rem,22vw,6rem)] leading-[1.05]">{date.day}</span>
          <span className="mz-titulo -mt-1 block text-lg">{date.month}</span>
        </p>
      </div>
      <div className="mt-3"><Pills status={status} indicator={indicator} /></div>
      <span className="mz-botao mt-3 flex w-full items-center justify-center gap-2 text-sm">
        Ver o racha <ArrowRight className="h-4 w-4" strokeWidth={2.75} />
      </span>
    </div>
  );
}

export function EventRow({ event, indicator }: { event: RowEvent; indicator: AttendanceIndicatorData }) {
  const date = dateParts(event.date);
  const past = event.status === "finished" || event.status === "cancelled";
  const status = listStatus(event);
  const tone = past ? "bg-white" : event.is_pre_torneio ? "mz-amarelo" : event.is_mini_torneio ? "mz-laranja" : "mz-azul";

  return (
    <div className={`mz-bloco ${tone} flex items-center gap-3 p-3.5`}>
      <Link href={`/racha/${event.id}`} className="absolute inset-0 rounded-[1.5rem]" aria-label="Ver racha" />
      <p className="w-14 shrink-0 text-center">
        <strong className="mz-titulo block text-4xl font-normal">{date.day}</strong>
        <span className="mz-titulo block text-sm">{date.month}</span>
      </p>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="mz-titulo truncate text-xl">
          {date.weekday}{event.time ? ` · ${hourLabel(event.time)}` : ""}
        </p>
        <Place location={event.location} teamSize={event.team_size} />
        <div className="flex flex-wrap items-center gap-1.5">
          <Pills status={status} indicator={indicator} />
          {event.is_mini_torneio && <span className="mz-roxo rounded-lg px-2 py-0.5 text-[10px] font-black">Liga VPA</span>}
          {event.is_pre_torneio && (
            <span className="mz-escuro flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-black"><Trophy className="h-3 w-3" strokeWidth={2} />Pré-torneio</span>
          )}
        </div>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0" strokeWidth={2.75} />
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
