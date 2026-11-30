import Link from "next/link";
import { CalendarDays, Megaphone, ArrowRight, Sparkles, ChevronRight, Gauge, HandHeart } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { organizerCan, requireProfile } from "@/lib/auth";
import { HomeRachaCard } from "@/components/HomeRachaCard";
import { NeonCard } from "@/components/NeonCard";
import { BirthdaysCard } from "@/components/BirthdaysCard";
import { TodayBirthdayCard } from "@/components/TodayBirthdayCard";
import { RecentTournamentChampionCard } from "@/components/RecentTournamentChampionCard";
import { CopaHomeCard } from "@/components/CopaHomeCard";
import { COPA_ENABLED } from "@/lib/copaFlag";
import { COPA_PATH, copaDrawIsLive, copaPaymentCta, cupCapacity, cupFinalDateLabel, daysUntilInBrazil, getCopaHomeSummary } from "@/lib/copaVpa";
import { CopaDrawLiveCard } from "@/components/CopaDrawLiveCard";
import { CopaDayHomeCard } from "@/components/CopaDayHomeCard";
import { getCopaDayHome } from "@/lib/copaDay";
import { OrganizerPanel } from "@/components/OrganizerPanel";
import { NicknamePromptCard } from "@/components/NicknamePromptCard";
import { getRachaLevel } from "@/lib/rachaLevel";
import { setAttendance } from "./racha/[id]/confirmar/actions";
import { isBlockedByBatch } from "@/lib/registrationSchedule";
import { isListFullFor } from "@/lib/rachaSpots";
import { HomeStatsCard } from "@/components/HomeStatsCard";
import { getHomeStats } from "@/lib/homeInsights";
import { HomeCommunityTabs } from "@/components/HomeCommunityTabs";
import { birthdaysThisMonth } from "@/lib/birthdays";
import { getActiveCommunity } from "@/lib/community";
import { getSeasonRanking } from "@/lib/seasonRanking";
import { boostedIndex, getActiveBoosts } from "@/lib/coins";
import { todayStringInFortaleza } from "@/lib/today";
import { SpotOfferBanner } from "@/components/SpotOfferBanner";
import { TeamSurveyHomeCard } from "@/components/TeamSurveyGate";
import { AbsenceWarningBanner } from "@/components/AbsenceWarningBanner";
import { getAbsenceStreaks, ATTENDANCE_ALERT_THRESHOLD } from "@/lib/attendancePolicy";
import { acceptSpotOffer, declineSpotOffer } from "./racha/[id]/confirmar/actions";

function hoursAgoIso(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function isRecent(dateStr: string, days: number) {
  return Date.now() - new Date(dateStr).getTime() < days * 24 * 60 * 60 * 1000;
}

function relativeDate(dateStr: string) {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const diffHours = Math.floor(diffMs / (60 * 60 * 1000));
  if (diffHours < 1) return "agora há pouco";
  if (diffHours < 24) return `há ${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "há 1 dia";
  if (diffDays < 7) return `há ${diffDays} dias`;
  return new Date(dateStr).toLocaleDateString("pt-BR");
}

export default async function HomePage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const community = await getActiveCommunity();
  const today = todayStringInFortaleza();
  const [{ data: upcomingRachas }, { data: avisos }, { data: birthdayProfiles }, { data: recentFinal }, seasonScores, absenceStreaks] =
    await Promise.all([
      supabase
        .from("events")
        .select("id, date, time, location, team_size, status, official_list_open, price_per_player, pix_payment_enabled, max_players, newcomer_reserved_spots, newcomer_setter_spots, is_pre_torneio, is_mini_torneio, registration_opens_at, first_batch_spots, second_batch_opens_at")
        .eq("community", community)
        .gte("date", today)
        .neq("status", "finished")
        .neq("status", "cancelled")
        .order("date", { ascending: true })
        .order("time", { ascending: true })
        .limit(6),
      supabase
        .from("announcements")
        .select("id, title, body, image_url, created_at, profiles(full_name)")
        .eq("community", community)
        .order("created_at", { ascending: false })
        .limit(1),
      supabase.from("profiles").select("id, full_name, birthdate, avatar_url").eq("status", "approved").contains("communities", [community]),
      // Card do time campeão do pré-torneio -- some sozinho 48h depois da
      // final ser decidida (ver hoursAgoIso acima).
      supabase
        .from("tournament_matches")
        .select("team_a_id, team_b_id, score_a, score_b, events!inner(date, community, is_pre_torneio)")
        .eq("events.community", community)
        .eq("events.is_pre_torneio", true)
        .eq("stage", "final")
        .not("score_a", "is", null)
        .not("score_b", "is", null)
        .gte("played_at", hoursAgoIso(48))
        .order("played_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      // Posição do jogador no Índice VPA da temporada (faixa "Sua posição").
      profile.status === "approved" ? getSeasonRanking(supabase, community) : Promise.resolve(null),
      // Faltas seguidas, pro aviso de quem está perto do limite do regulamento.
      profile.status === "approved" ? getAbsenceStreaks(supabase, community) : Promise.resolve(null),
    ]);
  const myAbsenceStreak = absenceStreaks?.get(profile.id) ?? 0;
  const [{ data: myPendingOffer }, { data: myExemption }, copaSummary, { data: donationCampaign }, { data: donationTotals }] = await Promise.all([
    supabase
      .from("spot_offers")
      .select("event_id, expires_at, events(pix_payment_enabled, price_per_player)")
      .eq("profile_id", profile.id)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString())
      .maybeSingle(),
    supabase.from("payment_exempt_profiles").select("profile_id").eq("profile_id", profile.id).maybeSingle(),
    (COPA_ENABLED ? getCopaHomeSummary(supabase, community, profile.id).catch(() => null) : Promise.resolve(null)),
    // Campanha de doação aberta (aba Apoiar): aparece num card discreto na Início.
    supabase
      .from("donation_campaigns")
      .select("id, title, goal_amount")
      .eq("active", true)
      .eq("is_general", false)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.rpc("donation_campaign_totals"),
  ]);
  const donationRaised = donationCampaign
    ? Number(((donationTotals ?? []) as { campaign_id: string; total: number }[]).find((row) => row.campaign_id === donationCampaign.id)?.total ?? 0)
    : 0;
  const isPaymentExempt = Boolean(myExemption);
  const myPendingOfferEvent = myPendingOffer?.events as unknown as
    | { pix_payment_enabled: boolean; price_per_player: string | null }
    | null;

  const proximoRacha = upcomingRachas?.[0] ?? null;
  // Mostra o segundo racha marcado com o mesmo card do primeiro, tanto antes
  // quanto depois de as inscrições abrirem (assim ninguém confunde os dois).
  const secondaryCandidates = (upcomingRachas ?? [])
    .slice(1)
    .filter((event) => event.registration_opens_at || event.official_list_open);
  const secondaryRacha = secondaryCandidates.find((event) => event.is_pre_torneio) ?? secondaryCandidates[0] ?? null;

  // Situação da pessoa e contagens do segundo racha (o primeiro usa as consultas abaixo).
  const loadSecondaryState = async (event: NonNullable<typeof secondaryRacha>) => {
    const [{ data: attendance }, { data: payment }, { count: confirmed }, { count: newcomers }, { count: setters }, { count: newcomerSetters }, level] = await Promise.all([
      supabase.from("attendance").select("status").eq("event_id", event.id).eq("profile_id", profile.id).maybeSingle(),
      supabase.from("payments").select("paid").eq("event_id", event.id).eq("profile_id", profile.id).maybeSingle(),
      supabase.from("attendance").select("id", { count: "exact", head: true }).eq("event_id", event.id).eq("status", "confirmed"),
      supabase.from("attendance").select("id", { count: "exact", head: true }).eq("event_id", event.id).eq("status", "confirmed").eq("uses_newcomer_spot", true),
      supabase.from("attendance").select("id", { count: "exact", head: true }).eq("event_id", event.id).eq("status", "confirmed").eq("uses_setter_spot", true),
      supabase.from("attendance").select("id", { count: "exact", head: true }).eq("event_id", event.id).eq("status", "confirmed").eq("uses_setter_spot", true).eq("uses_newcomer_spot", true),
      event.official_list_open ? getRachaLevel(supabase, event.id) : Promise.resolve(null),
    ]);
    const confirmedTotal = confirmed ?? 0;
    const batchFull = isBlockedByBatch(event, confirmedTotal, setters ?? 0, Boolean(profile.is_setter));
    const full =
      batchFull ||
      (event.max_players != null &&
      isListFullFor({
        capacity: event.max_players,
        newcomerReserved: event.newcomer_reserved_spots ?? 0,
        newcomerSetterSpots: event.newcomer_setter_spots ?? 0,
        confirmed: confirmedTotal,
        setters: setters ?? 0,
        newcomers: newcomers ?? 0,
        newcomerSetters: newcomerSetters ?? 0,
        isSetter: Boolean(profile.is_setter),
        isGuest: profile.status === "guest",
      }));
    return {
      status: attendance?.status,
      paid: Boolean(payment?.paid),
      confirmedCount: confirmedTotal,
      setterCount: setters ?? 0,
      level,
      isFull: full,
      canRespond: profile.status === "approved" || (profile.status === "guest" && profile.guest_for_event_id === event.id),
    };
  };

  type RecentChampion = { eventDateLabel: string; teamName: string; players: { fullName: string; avatarUrl: string | null }[] };
  const loadChampion = async (): Promise<RecentChampion | null> => {
    if (!recentFinal) return null;
    const championTeamId = recentFinal.score_a! > recentFinal.score_b! ? recentFinal.team_a_id : recentFinal.team_b_id;
    const [{ data: championTeam }, { data: memberRows }] = await Promise.all([
      supabase.from("teams").select("name").eq("id", championTeamId).maybeSingle(),
      supabase.from("team_members").select("profiles(full_name, avatar_url)").eq("team_id", championTeamId),
    ]);
    const event = recentFinal.events as unknown as { date: string } | null;
    if (!championTeam || !event) return null;
    return {
      eventDateLabel: new Date(`${event.date}T00:00:00`).toLocaleDateString("pt-BR"),
      teamName: championTeam.name,
      players: (memberRows ?? []).map((m) => {
        const p = m.profiles as unknown as { full_name: string; avatar_url: string | null } | null;
        return { fullName: p?.full_name ?? "?", avatarUrl: p?.avatar_url ?? null };
      }),
    };
  };

  const eventIdForPanel = proximoRacha?.id ?? "";
  // O aviso de cancelamento é só pra quem já estava confirmado e saiu da lista
  // em cima da hora (dia do racha ou véspera) -- por isso a janela conta pra
  // trás a partir da data/horário do racha, não a partir de agora, senão
  // alguém que cancela com semanas de antecedência dispara o aviso do mesmo
  // jeito. Marcar "não vou" sem nunca ter confirmado não é "cancelamento" (ver
  // cancelled_at em setAttendance).
  const declineWindowStart = proximoRacha
    ? new Date(
        new Date(`${proximoRacha.date}T${proximoRacha.time ?? "00:00"}`).getTime() - 48 * 60 * 60 * 1000,
      ).toISOString()
    : hoursAgoIso(48);

  // Tudo abaixo só depende do próximo racha: roda em paralelo, em vez de uma
  // consulta esperando a outra (era o que deixava a tela de início lenta).
  const [
    recentChampion,
    { data: myAttendance },
    { data: myPayment },
    { count: confirmedCount },
    { count: newcomerConfirmedCount },
    { count: setterConfirmedCount },
    { count: newcomerSetterConfirmedCount },
    { count: reserveCount },
    { count: interessadosCount },
    { data: declineRows },
    rachaLevel,
    secondaryState,
  ] = await Promise.all([
    loadChampion(),
    proximoRacha
      ? supabase.from("attendance").select("status").eq("event_id", proximoRacha.id).eq("profile_id", profile.id).maybeSingle()
      : Promise.resolve({ data: null }),
    proximoRacha
      ? supabase.from("payments").select("paid").eq("event_id", proximoRacha.id).eq("profile_id", profile.id).maybeSingle()
      : Promise.resolve({ data: null }),
    proximoRacha
      ? supabase.from("attendance").select("id", { count: "exact", head: true }).eq("event_id", proximoRacha.id).eq("status", "confirmed")
      : Promise.resolve({ count: null }),
    proximoRacha
      ? supabase.from("attendance").select("id", { count: "exact", head: true }).eq("event_id", proximoRacha.id).eq("status", "confirmed").eq("uses_newcomer_spot", true)
      : Promise.resolve({ count: null }),
    proximoRacha
      ? supabase.from("attendance").select("id", { count: "exact", head: true }).eq("event_id", proximoRacha.id).eq("status", "confirmed").eq("uses_setter_spot", true)
      : Promise.resolve({ count: null }),
    proximoRacha
      ? supabase.from("attendance").select("id", { count: "exact", head: true }).eq("event_id", proximoRacha.id).eq("status", "confirmed").eq("uses_setter_spot", true).eq("uses_newcomer_spot", true)
      : Promise.resolve({ count: null }),
    profile.is_organizer
      ? supabase.from("reserve_list").select("id", { count: "exact", head: true }).contains("communities", [community])
      : Promise.resolve({ count: 0 }),
    // Sem racha marcado não há o que contar (e um id vazio faz o banco recusar a consulta).
    profile.is_organizer && eventIdForPanel
      ? supabase.from("attendance").select("id", { count: "exact", head: true }).eq("event_id", eventIdForPanel).eq("status", "interested")
      : Promise.resolve({ count: 0 }),
    profile.is_organizer && eventIdForPanel
      ? supabase
          .from("attendance")
          .select("profile_id, profiles(full_name)")
          .eq("event_id", eventIdForPanel)
          .eq("status", "declined")
          .not("cancelled_at", "is", null)
          .gte("cancelled_at", declineWindowStart)
      : Promise.resolve({ data: [] as { profile_id: string; profiles: unknown }[] }),
    proximoRacha?.official_list_open ? getRachaLevel(supabase, proximoRacha.id) : Promise.resolve(null),
    secondaryRacha ? loadSecondaryState(secondaryRacha) : Promise.resolve(null),
  ]);
  const memberCapacity =
    proximoRacha?.max_players != null ? Math.max(0, proximoRacha.max_players - (proximoRacha.newcomer_reserved_spots ?? 0)) : null;
  const regularConfirmedCount = Math.max(0, (confirmedCount ?? 0) - (newcomerConfirmedCount ?? 0));
  const nextBatchFull =
    proximoRacha != null && isBlockedByBatch(proximoRacha, confirmedCount ?? 0, setterConfirmedCount ?? 0, Boolean(profile.is_setter));
  const isFull =
    nextBatchFull ||
    (proximoRacha?.max_players != null &&
    isListFullFor({
      capacity: proximoRacha.max_players,
      newcomerReserved: proximoRacha.newcomer_reserved_spots ?? 0,
      newcomerSetterSpots: proximoRacha.newcomer_setter_spots ?? 0,
      confirmed: confirmedCount ?? 0,
      setters: setterConfirmedCount ?? 0,
      newcomers: newcomerConfirmedCount ?? 0,
      newcomerSetters: newcomerSetterConfirmedCount ?? 0,
      isSetter: Boolean(profile.is_setter),
      isGuest: profile.status === "guest",
    }));

  const myStatus = myAttendance?.status;
  const canRespondToNextEvent =
    profile.status === "approved" ||
    (profile.status === "guest" && profile.guest_for_event_id === proximoRacha?.id);
  const paymentDone = Boolean(myPayment?.paid);
  const ultimoAviso = avisos?.[0] ?? null;
  const avisoAuthor = ultimoAviso
    ? (ultimoAviso.profiles as unknown as { full_name: string } | null)?.full_name
    : null;
  const avisoIsNew = ultimoAviso ? isRecent(ultimoAviso.created_at, 3) : false;
  const avisoPreview =
    ultimoAviso && ultimoAviso.body.length > 100 ? `${ultimoAviso.body.slice(0, 100).trim()}…` : ultimoAviso?.body;
  const birthdayCount = birthdaysThisMonth(birthdayProfiles ?? []).length;

  // Mesma base do Ranking: entra quem é aprovado na comunidade e já atingiu
  // o mínimo de participações na janela viva do Índice VPA.
  const approvedIds = new Set((birthdayProfiles ?? []).map((item) => item.id));
  const rankBoosts = seasonScores ? await getActiveBoosts(supabase) : new Map<string, number>();
  const rankedSeason = seasonScores
    ? [...seasonScores.values()]
        .filter((item) => item.eligible && approvedIds.has(item.profileId))
        .sort((a, b) => boostedIndex(b.averageIndex, rankBoosts.get(b.profileId)) - boostedIndex(a.averageIndex, rankBoosts.get(a.profileId)) || b.totalWins - a.totalWins)
    : [];
  const myRankIndex = rankedSeason.findIndex((item) => item.profileId === profile.id);
  const myPosition = myRankIndex >= 0 ? myRankIndex + 1 : null;

  const homeStats =
    profile.status === "approved"
      ? await getHomeStats(supabase, community, birthdayProfiles ?? [], seasonScores, profile.id, todayStringInFortaleza()).catch(() => null)
      : null;

  const copaDrawLive = copaSummary ? copaDrawIsLive(copaSummary.draw) : false;
  const copaDrawPath = `${COPA_PATH}/sorteio`;
  // Sorteio concluído: a Copa vira o "racha" em destaque, no lugar do aviso pequeno.
  const copaDay = copaSummary?.draw.finished ? await getCopaDayHome(supabase, copaSummary.cup, profile.id).catch(() => null) : null;

  return (
    <div className="space-y-3">
      {profile.status === "approved" && <TeamSurveyHomeCard viewer={profile} />}

      {copaSummary && copaDrawLive && (
        <CopaDrawLiveCard href={copaDrawPath} name={copaSummary.cup.name} started={copaSummary.draw.revealed > 0} />
      )}

      {profile.status === "approved" && (
        <NeonCard href="/ranking" solid label={myPosition !== null ? `Sua posição no Índice VPA: ${myPosition}º` : "Ver Índice VPA"} innerClassName="flex items-center gap-3 px-3.5 py-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-white">
            <Gauge className="h-[18px] w-[18px]" strokeWidth={2.25} aria-hidden />
          </span>
          <span className="min-w-0 flex-1 text-sm font-bold text-white">Seu Índice VPA</span>
          <strong className="text-xl font-black leading-none text-white">{myPosition !== null ? `${myPosition}º` : "—"}</strong>
          <ChevronRight className="h-4 w-4 shrink-0 text-white/50" aria-hidden />
        </NeonCard>
      )}

      {myPendingOffer && (
        <SpotOfferBanner
          eventId={myPendingOffer.event_id}
          expiresAt={myPendingOffer.expires_at}
          needsPixPayment={Boolean(myPendingOfferEvent?.pix_payment_enabled && myPendingOfferEvent?.price_per_player)}
          price={myPendingOfferEvent?.price_per_player ? Number(myPendingOfferEvent.price_per_player) : null}
          acceptAction={acceptSpotOffer}
          declineAction={declineSpotOffer}
          setAttendanceAction={setAttendance}
        />
      )}

      {myAbsenceStreak >= ATTENDANCE_ALERT_THRESHOLD && <AbsenceWarningBanner streak={myAbsenceStreak} />}

      <TodayBirthdayCard profiles={birthdayProfiles ?? []} />

      {copaSummary && copaDay && (
        <CopaDayHomeCard name={copaSummary.cup.name} teamSize={copaSummary.cup.team_size} isOrganizer={profile.is_organizer} {...copaDay} />
      )}

      {copaSummary && !copaDay && (
        <CopaHomeCard
          href={copaDrawLive ? copaDrawPath : COPA_PATH}
          name={copaSummary.cup.name}
          finalDateLabel={cupFinalDateLabel(copaSummary.cup)}
          remaining={copaSummary.cup.final_date ? daysUntilInBrazil(copaSummary.cup.final_date) : null}
          capacity={cupCapacity(copaSummary.cup)}
          qualifiedCount={copaSummary.qualifiedCount}
          iAmQualified={copaSummary.iAmQualified}
          payment={copaSummary.iAmQualified ? copaPaymentCta({ ...copaSummary.cup, confirm_deadline: copaSummary.myDeadline }, copaSummary.myConfirmation) : null}
        />
      )}

      {proximoRacha ? (
        <HomeRachaCard
          event={proximoRacha}
          myStatus={myStatus}
          paid={paymentDone}
          confirmedCount={confirmedCount ?? 0}
          setterConfirmedCount={setterConfirmedCount ?? 0}
          rachaLevel={rachaLevel}
          canRespond={canRespondToNextEvent}
          isPaymentExempt={isPaymentExempt}
          isFull={isFull}
          isOrganizer={profile.is_organizer}
          action={setAttendance}
        />
      ) : copaDay ? null : (
        <section className="copa-frame rounded-3xl">
          <div className="copa-hero theme-ranking copa-shine rounded-[22px]">
            <div className="relative z-10 p-3.5">
              <div className="rounded-2xl border border-dashed border-white/20 bg-black/15 px-4 py-6 text-center">
                <CalendarDays className="mx-auto h-7 w-7 text-white/30" strokeWidth={1.5} />
                <p className="mt-2 text-sm font-medium text-white/80">Nenhum racha marcado ainda.</p>
                <p className="mt-0.5 text-xs text-white/50">O próximo evento vai aparecer aqui.</p>
              </div>
            </div>
          </div>
        </section>
      )}

      {donationCampaign && (
        <Link href="/apoiar" className="flex items-center gap-3 rounded-2xl border border-pink-300/30 bg-gradient-to-r from-pink-500/15 to-purple-500/10 px-3.5 py-3 transition hover:border-pink-300/50">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-pink-400/20 text-pink-200">
            <HandHeart className="h-[18px] w-[18px]" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold text-white">{donationCampaign.title}</span>
            <span className="block text-xs text-white/60">
              {donationRaised.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} arrecadados
              {donationCampaign.goal_amount ? ` de ${Number(donationCampaign.goal_amount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}` : ""} · Apoiar
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-white/50" aria-hidden />
        </Link>
      )}

      {secondaryRacha && secondaryState && (
        <HomeRachaCard
          event={secondaryRacha}
          myStatus={secondaryState.status}
          paid={secondaryState.paid}
          confirmedCount={secondaryState.confirmedCount}
          setterConfirmedCount={secondaryState.setterCount}
          rachaLevel={secondaryState.level}
          canRespond={secondaryState.canRespond}
          isPaymentExempt={isPaymentExempt}
          isFull={secondaryState.isFull}
          isOrganizer={profile.is_organizer}
          action={setAttendance}
        />
      )}

      {homeStats && <HomeStatsCard stats={homeStats} />}

      {recentChampion && (
        <RecentTournamentChampionCard
          eventDateLabel={recentChampion.eventDateLabel}
          teamName={recentChampion.teamName}
          players={recentChampion.players}
        />
      )}

      {profile.status === "approved" && !profile.nickname_badge && <NicknamePromptCard />}

      {profile.is_organizer && (
        <OrganizerPanel
          proximoRachaId={proximoRacha?.id ?? null}
          interessadosCount={interessadosCount ?? 0}
          vagasRestantes={
            memberCapacity != null ? Math.max(0, memberCapacity - regularConfirmedCount) : null
          }
          reserveCount={reserveCount ?? 0}
          canManageReserve={organizerCan(profile, "admin")}
          recentDeclines={(declineRows ?? []).map((d) => ({
            fullName: (d.profiles as unknown as { full_name: string } | null)?.full_name ?? "?",
          }))}
        />
      )}

      <HomeCommunityTabs
        birthdayCount={birthdayCount}
        announcementContent={
          <div className="p-2.5">
            {ultimoAviso ? (
              <Link href="/avisos" className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-white/5">
                {ultimoAviso.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={ultimoAviso.image_url} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-purple/25 text-purple-200"><Megaphone className="h-[18px] w-[18px]" strokeWidth={2.25} /></span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[13px] font-bold text-white">{ultimoAviso.title}</p>
                    {avisoIsNew && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-purple/30 px-1.5 py-0.5 text-[8px] font-extrabold text-purple-200"><Sparkles className="h-2.5 w-2.5" /> NOVO</span>}
                  </div>
                  <p className="truncate text-[11px] text-white/55">{avisoPreview}</p>
                  <p className="text-[10px] text-white/35">{avisoAuthor} · {relativeDate(ultimoAviso.created_at)}</p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-white/30" />
              </Link>
            ) : (
              <p className="rounded-xl p-2 text-sm text-white/50">Nenhum aviso ainda.</p>
            )}
            <Link href="/avisos" className="mt-1 flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold text-purple-300 hover:underline">
              Ver todos os avisos <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        }
        birthdaysContent={<BirthdaysCard profiles={birthdayProfiles ?? []} embedded />}
      />
    </div>
  );
}
