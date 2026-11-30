import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarCheck, Users2, Trophy, PlayCircle, Award, Crown, Medal, MapPin, Swords, type LucideIcon } from "lucide-react";
import { COPA_ENABLED } from "@/lib/copaFlag";
import { COPA_PATH } from "@/lib/copaVpa";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { EVENT_STATUS_LABELS } from "@/lib/eventStatus";
import { getRachaLevel } from "@/lib/rachaLevel";
import { ActionForm } from "@/components/ActionForm";
import { ToastFromQuery } from "@/components/ToastFromQuery";
import { RachaLevelBadge } from "@/components/RachaLevelBadge";
import { ConfirmedCounter } from "@/components/ConfirmedCounter";
import { RachaMyStatus } from "@/components/RachaMyStatus";
import { EventProgress } from "@/components/EventProgress";
import { startEvent, finishEvent } from "./actions";
import { teamFormatLabel } from "@/lib/rachaFormat";
import { getActiveCommunity } from "@/lib/community";
import { getEventSummary } from "@/lib/eventSummary";
import { FinishEventCelebration } from "@/components/FinishEventCelebration";
import { NeonCard } from "@/components/NeonCard";
import { RegistrationCountdown } from "@/components/RegistrationCountdown";
import { BatchStatus } from "@/components/BatchStatus";
import { isRegistrationOpen } from "@/lib/registrationSchedule";

export default async function RachaHubPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requireProfile();
  const supabase = await createClient();
  const community = await getActiveCommunity();

  const [
    { data: event },
    { count: confirmedCount },
    { count: interestedCount },
    { data: myAttendance },
    { data: finalMatch },
    { data: cupQualifier },
    { data: cupFinal },
    { data: myPayment },
    { data: myExemption },
    { count: setterConfirmedCount },
  ] =
    await Promise.all([
      supabase
        .from("events")
        .select(
          "id, date, time, location, num_teams, team_size, price_per_player, status, official_list_open, max_players, is_pre_torneio, is_mini_torneio, community, registration_opens_at, pix_payment_enabled, first_batch_spots, second_batch_opens_at",
        )
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("attendance")
        .select("id", { count: "exact", head: true })
        .eq("event_id", id)
        .eq("status", "confirmed"),
      supabase
        .from("attendance")
        .select("id", { count: "exact", head: true })
        .eq("event_id", id)
        .eq("status", "interested"),
      supabase
        .from("attendance")
        .select("status")
        .eq("event_id", id)
        .eq("profile_id", profile.id)
        .maybeSingle(),
      supabase
        .from("tournament_matches")
        .select("id")
        .eq("event_id", id)
        .eq("stage", "final")
        .not("score_a", "is", null)
        .not("score_b", "is", null)
        .maybeSingle(),
      supabase.from("cup_qualifiers").select("cups(name)").eq("event_id", id).maybeSingle(),
      supabase.from("cups").select("name").eq("final_event_id", id).limit(1).maybeSingle(),
      supabase.from("payments").select("paid").eq("event_id", id).eq("profile_id", profile.id).maybeSingle(),
      supabase.from("payment_exempt_profiles").select("profile_id").eq("profile_id", profile.id).maybeSingle(),
      supabase
        .from("attendance")
        .select("id", { count: "exact", head: true })
        .eq("event_id", id)
        .eq("status", "confirmed")
        .eq("uses_setter_spot", true),
    ]);

  if (!event) notFound();
  const cupQualifierName = (cupQualifier?.cups as unknown as { name: string } | null)?.name ?? null;
  if (event.community !== community) notFound();

  const statusInfo = EVENT_STATUS_LABELS[event.status];
  const isFinished = event.status === "finished";
  const isCancelled = event.status === "cancelled";
  const isInProgress = event.status === "in_progress";
  const listOpen = event.official_list_open;
  const isTournament = event.is_pre_torneio || event.is_mini_torneio;
  const registrationOpen = isRegistrationOpen(event.registration_opens_at, event.official_list_open);
  const rachaLevel = listOpen ? await getRachaLevel(supabase, id) : null;
  const finishSummary = profile.is_organizer && isInProgress ? await getEventSummary(supabase, id) : null;
  const finishLeaders = finishSummary?.bestWinCount
    ? finishSummary.players.filter((player) => player.wins === finishSummary.bestWinCount).map((player) => player.fullName)
    : [];
  const myStatus =
    myAttendance?.status === "confirmed" || myAttendance?.status === "interested" || myAttendance?.status === "declined"
      ? myAttendance.status
      : "none";
  const canRespond =
    profile.status === "approved" || (profile.status === "guest" && profile.guest_for_event_id === id);
  const needsPayment = Boolean(event.price_per_player) && !myExemption;

  const dateObj = new Date(`${event.date}T00:00:00`);

  return (
    <div className="space-y-3">
      <ToastFromQuery param="criado" message="Racha criado com sucesso!" />

      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-purple-300">Racha de quadra</p>
          <h1 className="mt-0.5 text-2xl font-black capitalize text-white">
            {dateObj.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", "")}
          </h1>
        </div>
        {statusInfo && (
          <span className={`mt-1 shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${statusInfo.className}`}>{statusInfo.label}</span>
        )}
      </header>

      <section className="grid gap-2.5 rounded-2xl border border-purple-300/20 bg-gradient-to-br from-[#51339a] via-[#2f205e] to-[#171136] p-3.5">
        {COPA_ENABLED && (cupQualifierName || cupFinal) && (
          <Link
            href={COPA_PATH}
            className="flex items-center gap-2 rounded-xl border border-amber-300/30 bg-amber-400/15 px-3 py-2 text-xs font-bold text-amber-100 transition hover:bg-amber-400/20"
          >
            <Trophy className="h-4 w-4 shrink-0 text-amber-300" strokeWidth={2} />
            <span className="min-w-0 flex-1">
              {cupFinal ? `Final da ${cupFinal.name} · só classificados` : `Classificatória da ${cupQualifierName} · o time campeão vai pra final`}
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
          </Link>
        )}
        {(event.is_pre_torneio || event.is_mini_torneio) && (
          <div className="flex flex-wrap gap-1.5">
            {event.is_pre_torneio && (
              <span className="flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-200"><Award className="h-3 w-3" strokeWidth={2} />Pré-torneio · time vencedor garante vaga</span>
            )}
            {event.is_mini_torneio && (
              <span className="flex items-center gap-1 rounded-full bg-cyan-400/15 px-2.5 py-1 text-[11px] font-bold text-cyan-100"><Medal className="h-3 w-3" strokeWidth={2} />Mini torneio · todos contra todos</span>
            )}
          </div>
        )}
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="min-w-0 rounded-xl bg-black/15 px-1.5 py-2"><small className="block text-[9px] font-bold uppercase tracking-wide text-white/40">Horário</small><strong className="block break-words text-sm text-white">{event.time ? event.time.slice(0, 5) : "A definir"}</strong></div>
          <div className="min-w-0 rounded-xl bg-black/15 px-1.5 py-2"><small className="block text-[9px] font-bold uppercase tracking-wide text-white/40">Formato</small><strong className="block break-words text-sm text-white">{event.num_teams} times · {teamFormatLabel(event.team_size)}</strong></div>
          <div className="min-w-0 rounded-xl bg-black/15 px-1.5 py-2"><small className="block text-[9px] font-bold uppercase tracking-wide text-white/40">Valor</small><strong className="block break-words text-sm text-white">{event.price_per_player ? `R$ ${Number(event.price_per_player).toFixed(2)}` : "—"}</strong></div>
        </div>
        <p className="flex min-w-0 items-start gap-1.5 text-xs text-white/65"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-200" /><span className="min-w-0 break-words">{event.location ?? "Local a definir"}</span></p>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-bold text-purple-50">
            {listOpen ? `${confirmedCount ?? 0} confirmados` : `${interestedCount ?? 0} interessados`}
          </span>
          {rachaLevel !== null && <RachaLevelBadge level={rachaLevel} />}
        </div>
        {!isFinished && !isCancelled && registrationOpen && (
          <BatchStatus eventId={event.id} maxPlayers={event.max_players} firstBatchSpots={event.first_batch_spots} secondBatchOpensAt={event.second_batch_opens_at} registrationOpensAt={event.registration_opens_at} confirmedCount={confirmedCount ?? 0} setterCount={setterConfirmedCount ?? 0} />
        )}
        {!isFinished && !isCancelled && registrationOpen && (
          <ConfirmedCounter
            eventId={id}
            maxPlayers={event.max_players}
            firstBatchSpots={event.first_batch_spots}
            secondBatchOpensAt={event.second_batch_opens_at}
            initialConfirmedCount={confirmedCount ?? 0}
            showFullCapacity={profile.is_organizer}
          />
        )}
      </section>

      <RachaMyStatus
        status={myStatus}
        listHref={`/racha/${id}/confirmar`}
        canRespond={canRespond}
        eventClosed={isFinished || isCancelled}
        steps={{
          interestDone: myStatus === "interested" || myStatus === "confirmed",
          paymentDone: Boolean(myPayment?.paid),
          listDone: myStatus === "confirmed",
          needsPayment,
          pix: Boolean(event.pix_payment_enabled),
        }}
      />

      {!isFinished && !isCancelled && !registrationOpen && event.registration_opens_at && (
        <RegistrationCountdown opensAt={event.registration_opens_at} />
      )}

      <EventProgress
        status={event.status}
        officialListOpen={event.official_list_open}
        hasFinalResult={Boolean(finalMatch)}
        hasFinalStage={isTournament}
      />

      {profile.is_organizer && !isFinished && !isCancelled && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-300/25 bg-amber-400/[0.07] px-3.5 py-2.5">
          <p className="text-xs leading-snug text-amber-50/85">
            {isInProgress
              ? "O racha está rolando. Termine o evento quando acabar pra liberar a escolha do Jogador Destaque."
              : listOpen
                ? "Quando a galera chegar ao local, inicie o evento."
                : "Publique a lista de confirmados (em \"Lista do racha\") antes de iniciar o evento."}
          </p>
          {isInProgress ? (
            <FinishEventCelebration eventId={id} confirmedCount={confirmedCount ?? 0} totalMatches={finishSummary?.totalMatches ?? 0} leaderNames={finishLeaders} action={finishEvent} />
          ) : listOpen ? (
            <ActionForm action={startEvent} successMessage="Racha iniciado!" className="ml-auto shrink-0">
              <input type="hidden" name="eventId" value={id} />
              <button className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand-purple px-3 text-sm font-bold text-white hover:bg-brand-purple-dark">
                <PlayCircle className="h-4 w-4" strokeWidth={2} />
                Iniciar evento
              </button>
            </ActionForm>
          ) : null}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 [&>a:nth-child(3):last-child]:col-span-2">
        <HubCard
          href={`/racha/${id}/confirmar`}
          icon={CalendarCheck}
          title="Lista do racha"
          description={listOpen ? `${confirmedCount ?? 0} confirmados` : "Diga se tem interesse em jogar."}
        />
        <HubCard
          href={`/racha/${id}/times`}
          icon={Users2}
          title="Times"
          description={listOpen ? "Veja ou gere os times." : "Libera com a lista publicada."}
        />
        <HubCard
          href={`/racha/${id}/confrontos`}
          icon={Swords}
          title="Confrontos"
          description="Jogos, placares e próximos."
        />
        {isInProgress && (
          <HubCard
            href={`/racha/${id}/resumo`}
            icon={Trophy}
            title="Jogos do dia"
            description="Placares lançados até agora."
          />
        )}
      </div>

      {isFinished && (
        <NeonCard theme="gold" href={`/racha/${id}/resumo`} label="Como foi o racha" innerClassName="p-4">
          <span className="relative z-10 flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-300/20 text-amber-200">
              <Crown className="h-5 w-5" strokeWidth={2.25} />
            </span>
            <span className="min-w-0 flex-1">
              <strong className="block text-base font-black text-white">Como foi o racha</strong>
              <span className="mt-0.5 block text-xs leading-snug text-white/75">
                {isTournament ? "Campeão, pódio" : "Time que mais venceu"}, Jogador Destaque, placares, quem subiu no Índice e as artes.
              </span>
            </span>
            <ArrowRight className="h-5 w-5 shrink-0 text-amber-200" strokeWidth={2.25} />
          </span>
        </NeonCard>
      )}
    </div>
  );
}

function HubCard({
  href,
  icon: Icon,
  title,
  description,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="group flex min-w-0 items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.035] p-3 transition hover:border-purple-300/40 hover:bg-white/[0.06]"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-400/15 text-purple-200 transition group-hover:bg-brand-purple group-hover:text-white">
        <Icon className="h-4.5 w-4.5" strokeWidth={2.25} />
      </span>
      <span className="min-w-0">
        <strong className="block text-[13px] font-bold text-white">{title}</strong>
        <span className="mt-0.5 block text-[11px] leading-snug text-white/50">{description}</span>
      </span>
    </Link>
  );
}
