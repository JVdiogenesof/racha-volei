import Link from "@/components/AppLink";
import type { ReactNode } from "react";
import { MapPin, Trophy, Map as MapIcon, Radio, ArrowRight, CheckCircle2, Clock3, Eye, UserRoundCheck, XCircle, CircleHelp, CalendarClock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { teamFormatLabel } from "@/lib/rachaFormat";
import { getActiveCommunity } from "@/lib/community";
import { EmptyState } from "@/components/EmptyState";
import { CreateRachaPanel } from "@/components/CreateRachaPanel";
import { RachaOrganizerRow } from "@/components/RachaOrganizerRow";
import type { RachaFormDefaults } from "@/components/RachaForm";
import { suggestRegistrationOpening } from "@/lib/registrationSchedule";
import { todayStringInFortaleza } from "@/lib/today";
import { createEvent, updateEvent, cancelEvent, deleteEvent } from "./actions";
import { LigaBadge } from "@/components/LigaBadge";
import { AttendanceIndicator, EventRow, FeaturedEventCard, NR_SPORT_TRAINING_MAPS_URL, type AttendanceIndicatorData } from "@/components/RachaListCards";
import { isNrSportTraining } from "@/lib/places";

type AttendanceStatus = "confirmed" | "interested" | "declined";

type EditableEvent = {
  date: string;
  time: string | null;
  location: string | null;
  num_teams: number;
  team_size: number;
  price_per_player: number | null;
  pix_payment_enabled: boolean;
  max_players: number | null;
  newcomer_reserved_spots: number;
  newcomer_setter_spots: number;
  counts_for_ranking: boolean;
  special_rank_bonus: boolean;
  is_pre_torneio: boolean;
  is_mini_torneio: boolean;
  registration_opens_at: string | null;
  first_batch_spots: number | null;
  second_batch_opens_at: string | null;
};

function toFormDefaults(event: EditableEvent): RachaFormDefaults {
  return {
    date: event.date,
    time: event.time?.slice(0, 5) ?? "",
    location: event.location ?? "",
    pixPaymentEnabled: event.pix_payment_enabled,
    registrationOpensAt: event.registration_opens_at,
    firstBatchSpots: event.first_batch_spots,
    secondBatchOpensAt: event.second_batch_opens_at,
    numTeams: event.num_teams,
    maxPlayers: event.max_players,
    teamSize: event.team_size,
    newcomerReservedSpots: event.newcomer_reserved_spots,
    newcomerSetterSpots: event.newcomer_setter_spots,
    countsForRanking: event.counts_for_ranking,
    specialRankBonus: event.special_rank_bonus,
    isPreTorneio: event.is_pre_torneio,
    isMiniTorneio: event.is_mini_torneio,
    pricePerPlayer: event.price_per_player,
  };
}

function getAttendanceIndicator({
  attendanceStatus,
  isGuestEvent,
  isVisitor,
  ended,
}: {
  attendanceStatus: AttendanceStatus | null;
  isGuestEvent: boolean;
  isVisitor: boolean;
  ended: boolean;
}): AttendanceIndicatorData {
  if (attendanceStatus === "confirmed") return { label: ended ? "Você participou" : "Você está confirmado", className: "border-green-400/25 bg-green-500/12 text-green-300", icon: CheckCircle2 };
  if (attendanceStatus === "interested") return { label: "Interesse marcado", className: "border-purple-300/25 bg-purple-400/12 text-purple-200", icon: Clock3 };
  if (attendanceStatus === "declined") return { label: "Você não vai", className: "border-red-300/20 bg-red-400/10 text-red-200", icon: XCircle };
  if (isGuestEvent) return { label: "Convidado para este racha", className: "border-cyan-300/25 bg-cyan-400/10 text-cyan-200", icon: UserRoundCheck };
  if (isVisitor) return { label: "Somente visualização", className: "border-white/10 bg-white/5 text-white/45", icon: Eye };
  if (!ended) return { label: "Aguardando sua resposta", className: "border-amber-300/25 bg-amber-400/10 text-amber-200", icon: CircleHelp };
  return null;
}

export default async function RachaListPage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const { aba } = await searchParams;
  const showPast = aba === "passados";
  const profile = await requireProfile();
  const supabase = await createClient();
  const community = await getActiveCommunity();

  const [{ data: events }, { data: attendanceRows }] = await Promise.all([
    supabase
      .from("events")
      .select(
        "id, date, time, location, num_teams, team_size, price_per_player, pix_payment_enabled, max_players, newcomer_reserved_spots, newcomer_setter_spots, counts_for_ranking, special_rank_bonus, status, official_list_open, is_pre_torneio, is_mini_torneio, registration_opens_at, first_batch_spots, second_batch_opens_at, invite_only",
      )
      .eq("community", community)
      .order("date", { ascending: false }),
    supabase.from("attendance").select("event_id, status").eq("profile_id", profile.id),
  ]);
  const attendanceByEvent = new Map((attendanceRows ?? []).map((row) => [row.event_id, row.status as AttendanceStatus]));

  // Pré-preenche a criação com os dados do último racha, só avançando a data
  // em 7 dias -- antes isso só existia na tela de Admin.
  const lastEvent = events?.[0] ?? null;
  let suggestedDate = "";
  let suggestedRegistrationOpensAt: string | null = null;
  if (lastEvent) {
    const d = new Date(`${lastEvent.date}T00:00:00`);
    d.setDate(d.getDate() + 7);
    suggestedDate = d.toISOString().slice(0, 10);
    suggestedRegistrationOpensAt = suggestRegistrationOpening(events ?? [], suggestedDate);
  }
  const createDefaults: RachaFormDefaults = {
    date: suggestedDate,
    time: lastEvent?.time?.slice(0, 5) ?? "",
    location: lastEvent?.location ?? "",
    pixPaymentEnabled: true,
    registrationOpensAt: suggestedRegistrationOpensAt,
    firstBatchSpots: null,
    secondBatchOpensAt: null,
    numTeams: lastEvent?.num_teams ?? 2,
    maxPlayers: lastEvent?.max_players ?? null,
    teamSize: lastEvent?.team_size ?? 6,
    newcomerReservedSpots: lastEvent?.newcomer_reserved_spots ?? 0,
    newcomerSetterSpots: lastEvent?.newcomer_setter_spots ?? 0,
    countsForRanking: true,
    // Especial é exceção: nunca vem marcado no racha novo.
    specialRankBonus: false,
    isPreTorneio: false,
    isMiniTorneio: false,
    pricePerPlayer: lastEvent?.price_per_player ?? null,
  };

  const today = todayStringInFortaleza();
  const atuais = events?.filter((e) => e.status === "in_progress") ?? [];
  const proximos = events?.filter((e) => e.date >= today && e.status !== "in_progress") ?? [];
  const passados = events?.filter((e) => e.date < today && e.status !== "in_progress") ?? [];
  const indicatorFor = (event: { id: string; date: string; status: string }) => getAttendanceIndicator({
    attendanceStatus: attendanceByEvent.get(event.id) ?? null,
    isGuestEvent: profile.status === "guest" && profile.guest_for_event_id === event.id,
    isVisitor: profile.status !== "approved" && !(profile.status === "guest" && profile.guest_for_event_id === event.id),
    ended: event.date < today || event.status === "finished" || event.status === "cancelled",
  });

  // Dá os controles de editar/cancelar/excluir pro organizador em cada
  // racha, direto na lista -- sem isso, todo mundo só vê o card normal.
  const withOrganizerControls = (event: EditableEvent & { id: string; status: string }, children: ReactNode) => {
    if (!profile.is_organizer) return children;
    return (
      <RachaOrganizerRow
        key={event.id}
        eventId={event.id}
        status={event.status}
        defaults={toFormDefaults(event)}
        updateEventAction={updateEvent}
        cancelEventAction={cancelEvent}
        deleteEventAction={deleteEvent}
      >
        {children}
      </RachaOrganizerRow>
    );
  };

  return (
    <div className="space-y-4">
      {profile.is_organizer ? (
        <CreateRachaPanel
          title={
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-purple-300">Quadra</p>
              <h1 className="mt-0.5 text-2xl font-black text-white">Rachas</h1>
            </div>
          }
          action={createEvent}
          defaults={createDefaults}
          hint={lastEvent ? "Sugerido: uma semana depois do último racha." : undefined}
        />
      ) : (
        <header className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-purple-300">Quadra</p>
          <h1 className="mt-0.5 text-2xl font-black text-white">Rachas</h1>
        </header>
      )}

      <div className="flex gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1">
        <Link href="/racha" aria-current={!showPast ? "page" : undefined} className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full text-[13px] font-bold transition ${!showPast ? "bg-gradient-to-r from-fuchsia-500 to-violet-600 text-white shadow-[0_6px_18px_rgba(168,85,247,0.35)]" : "text-white/50 hover:text-white/80"}`}>
          Próximos <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-black ${!showPast ? "bg-white/20" : "bg-white/[0.07]"}`}>{proximos.length + atuais.length}</span>
        </Link>
        <Link href="/racha?aba=passados" aria-current={showPast ? "page" : undefined} className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full text-[13px] font-bold transition ${showPast ? "bg-gradient-to-r from-fuchsia-500 to-violet-600 text-white shadow-[0_6px_18px_rgba(168,85,247,0.35)]" : "text-white/50 hover:text-white/80"}`}>
          Passados <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-black ${showPast ? "bg-white/20" : "bg-white/[0.07]"}`}>{passados.length}</span>
        </Link>
      </div>

      {!showPast && atuais.length > 0 && (
        <section>
          <div className="mb-2 flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-60" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-400" />
            </span>
            <h2 className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-white/50">Acontecendo agora</h2>
          </div>
          <div className="space-y-2">
            {atuais.map((event) =>
              withOrganizerControls(event, <CurrentEventCard key={event.id} event={event} indicator={indicatorFor(event)} />),
            )}
          </div>
        </section>
      )}

      {!showPast && (
        <section>
                    <div className="space-y-3">
            {!proximos.length && <EmptyState compact icon={<CalendarClock className="h-5 w-5" />} title="Agenda livre no momento" description="Assim que o próximo racha for criado, ele aparecerá aqui com data, horário e confirmação." />}
            {/* O mais próximo em destaque; os seguintes em cartões compactos. */}
            {[...proximos].reverse().map((e, index) =>
              withOrganizerControls(e, index === 0 ? <FeaturedEventCard key={e.id} event={e} indicator={indicatorFor(e)} /> : <EventRow key={e.id} event={e} indicator={indicatorFor(e)} />),
            )}
          </div>
        </section>
      )}

      {showPast && (
        <section>
          <div className="space-y-2 pc:grid pc:grid-cols-2 pc:gap-2 pc:space-y-0">
            {!passados.length && <EmptyState compact icon={<CalendarClock className="h-5 w-5" />} title="Nenhum racha passado" description="Os rachas encerrados aparecem aqui." />}
            {passados.map((e) =>
              withOrganizerControls(e, <EventRow key={e.id} event={e} indicator={indicatorFor(e)} />),
            )}
          </div>
        </section>
      )}
    </div>
  );
}

function CurrentEventCard({
  event,
  indicator,
}: {
  event: {
    id: string;
    date: string;
    time: string | null;
    location: string | null;
    is_pre_torneio: boolean;
    is_mini_torneio: boolean;
    registration_opens_at: string | null;
    team_size: number;
  };
  indicator: AttendanceIndicatorData;
}) {
  const isArena = isNrSportTraining(event.location);

  return (
    <div className={`group relative overflow-hidden rounded-2xl border border-purple-300/25 bg-gradient-to-br from-[#5939a5] via-[#30205f] to-[#171136] p-3.5 shadow-xl shadow-black/20 sm:p-5 ${event.is_mini_torneio ? "liga-card" : ""}`}>
      <Link href={`/racha/${event.id}`} className="absolute inset-0 z-10 rounded-2xl" aria-label="Abrir racha em andamento" />
      <span className="pointer-events-none absolute -right-14 -top-20 h-56 w-56 rounded-full bg-purple-200/10 blur-2xl" />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-red-300/20 bg-red-400/15 px-3 py-1 text-xs font-bold text-red-200">
              <Radio className="h-3.5 w-3.5" strokeWidth={2.5} />
              AO VIVO
            </span>
            {event.is_pre_torneio && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-3 py-1 text-xs font-medium text-amber-200">
                <Trophy className="h-3.5 w-3.5" />
                Pré-torneio
              </span>
            )}
            {event.is_mini_torneio && <LigaBadge size="md" />}
            {indicator && <AttendanceIndicator indicator={indicator} />}
          </div>
          <h3 className="mt-3 text-xl font-black text-white">Racha rolando agora</h3>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-purple-200">
            {teamFormatLabel(event.team_size)}
          </p>
          <p className="mt-1 text-sm capitalize text-white/65">
            {new Date(`${event.date}T00:00:00`).toLocaleDateString("pt-BR", {
              weekday: "long",
              day: "2-digit",
              month: "2-digit",
            })}
            {event.time ? ` · ${event.time.slice(0, 5)}` : ""}
          </p>
          {event.location && (
            <p className="mt-3 flex items-center gap-2 text-sm text-white/75">
              {isArena ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src="/nr-sport-training-logo.jpg" alt="" className="h-7 w-7 rounded-full object-cover ring-1 ring-white/20" />
              ) : (
                <MapPin className="h-4 w-4 shrink-0 text-purple-200" />
              )}
              <span className="truncate">{event.location}</span>
              {isArena && (
                <a
                  href={NR_SPORT_TRAINING_MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Ver localização no Google Maps"
                  className="relative z-20 rounded-md p-1 text-white/45 hover:bg-white/10 hover:text-white"
                >
                  <MapIcon className="h-4 w-4" />
                </a>
              )}
            </p>
          )}
        </div>
        <span className="relative inline-flex items-center gap-2 self-end rounded-xl bg-white px-3.5 py-2.5 text-sm font-bold text-[#281650] transition group-hover:bg-purple-100">
          Abrir racha
          <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
        </span>
      </div>
    </div>
  );
}

