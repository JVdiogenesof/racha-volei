import { Suspense } from "react";
import { Cake, CalendarDays, HandHeart, Megaphone, Scale, Sparkles, Star, Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { organizerCan, requireProfile } from "@/lib/auth";
import { HomeRachaCard } from "@/components/HomeRachaCard";
import { ClassifiedRachaCard } from "@/components/ClassifiedRachaCard";
import { PushInviteSection } from "@/components/PushInviteSection";
import { HomeShortcuts } from "@/components/HomeShortcuts";
import { canSeeStore } from "@/lib/store";
import { getMissionStatus } from "@/lib/missions";
import { BirthdaysCard } from "@/components/BirthdaysCard";
import { HomeNews, type NewsItem } from "@/components/HomeNews";
import { CopaHomeCard } from "@/components/CopaHomeCard";
import { COPA_ENABLED } from "@/lib/copaFlag";
import { COPA_PATH, copaDrawIsLive, copaPaymentCta, cupCapacity, cupFinalDateLabel, daysUntilInBrazil, getCopaHomeSummary } from "@/lib/copaVpa";
import { CopaDrawLiveCard } from "@/components/CopaDrawLiveCard";
import { CopaDayHomeCard } from "@/components/CopaDayHomeCard";
import { getCopaDayHome } from "@/lib/copaDay";
import { OrganizerPanel } from "@/components/OrganizerPanel";
import { joinInterest, setAttendance } from "./racha/[id]/confirmar/actions";
import { isBlockedByBatch, isRegistrationOpen, withLote2Held } from "@/lib/registrationSchedule";
import { getLote2HeldByEvent } from "@/lib/lote2Held";
import { isListFullFor } from "@/lib/rachaSpots";
import { HomeStatsCard } from "@/components/HomeStatsCard";
import { getHomeStats } from "@/lib/homeInsights";
import { birthdaysThisMonth, type BirthdayProfile } from "@/lib/birthdays";
import { getActiveCommunity } from "@/lib/community";
import { assertRead } from "@/lib/busy";
import { SLOW_TTL_MS, canShare, shareResult } from "@/lib/sharedLists";
import { sharedAbsenceStreaks, sharedActiveBoosts, sharedSeasonRanking } from "@/lib/sharedRanking";
import { boostedIndex, getCoinBalance, getCoinSettings } from "@/lib/coins";
import { todayStringInFortaleza } from "@/lib/today";
import { SpotOfferBanner } from "@/components/SpotOfferBanner";
import { hasPendingSurvey } from "@/lib/teamSurveyData";
import { AbsenceWarningBanner } from "@/components/AbsenceWarningBanner";
import { ATTENDANCE_ALERT_THRESHOLD } from "@/lib/attendancePolicy";
import { acceptSpotOffer, declineSpotOffer } from "./racha/[id]/confirmar/actions";
import { HomeEventCard, type HomeEvent } from "@/components/HomeEventCard";
import { groupMyDonations } from "@/lib/myDonations";
import { YearRecapLauncher } from "@/components/YearRecap";
import { canSeeYearRecap, getYearRecap } from "@/lib/yearRecap";
import { ChristmasDecor, ChristmasGreeting } from "@/components/Christmas";
import { isChristmasSeason } from "@/lib/christmas";
import { SeasonCard } from "@/components/SeasonCard";
import { SeasonWelcome } from "@/components/SeasonWelcome";
import { seasonCountdown, seasonOpenerNote } from "@/lib/seasonOpening";
import { HallNewsCard } from "@/components/Hall";
import { hallNews, sharedHall } from "@/lib/hallOfFame";
import { SEASON_YEAR, THEME_2027_TESTERS, isSeasonOpening } from "@/lib/theme2027";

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
  const approved = profile.status === "approved";
  // O que é igual para todos os membros vem de uma cópia de poucos segundos.
  const share = canShare(profile);
  // Ranking, faltas, moedas e missões são as leituras mais demoradas e só
  // alimentam partes que chegam depois (ver os blocos em Suspense no fim): o
  // card do racha não espera por elas. Todo mundo, organização inclusive,
  // aproveita a leitura recente do ranking (o Início só mostra a posição; a
  // tela Ranking continua lendo na hora para a organização).
  const seasonPromise = approved ? sharedSeasonRanking(supabase, community, false) : Promise.resolve(null);
  const absencePromise = approved ? sharedAbsenceStreaks(supabase, community, false) : Promise.resolve(null);
  // Já marcadas como tratadas: um erro aqui aparece no bloco que espera por elas.
  seasonPromise.catch(() => {});
  absencePromise.catch(() => {});
  const newsFlags = Promise.all([
    approved ? hasPendingSurvey(supabase, profile) : Promise.resolve(false),
    approved ? supabase.from("racha_feedback").select("profile_id", { head: true, count: "exact" }).eq("profile_id", profile.id).then(({ count }) => (count ?? 0) > 0, () => true) : Promise.resolve(true),
  ]);
  newsFlags.catch(() => {});
  // Só dependem de quem está logado: começam já, sem esperar o grupo de baixo.
  const personalData = Promise.all([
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
    shareResult(share, "inicio-campanha", () => supabase
      .from("donation_campaigns")
      .select("id, title, goal_amount")
      .eq("active", true)
      .eq("is_general", false)
      .eq("show_on_home", false)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(), SLOW_TTL_MS),
    shareResult(share, "campanhas-totais", () => supabase.rpc("donation_campaign_totals"), SLOW_TTL_MS),
    // Eventos de apoio (confra etc.) que a organização marcou para aparecer na Início, com logo e cor.
    shareResult(share, "inicio-eventos", () => supabase
      .from("donation_campaigns")
      .select("id, kind, title, description, logo_id, theme_id, min_amount, goal_amount, event_date, event_time, location")
      .eq("active", true)
      .eq("is_general", false)
      .eq("show_on_home", true)
      .order("created_at", { ascending: false })
      .limit(3), SLOW_TTL_MS),
    // O que a própria pessoa já pagou, pra o card dizer "você já pagou".
    supabase.from("donation_intents").select("campaign_id, amount, paid_at").eq("profile_id", profile.id).eq("status", "paid"),
  ]);
  const [{ data: upcomingRachasRaw, error: upcomingError }, { data: avisos }, { data: birthdayProfiles }, { data: recentFinal }] =
    await Promise.all([
      shareResult(share, `inicio-rachas:${community}:${today}`, () => supabase
        .from("events")
        .select("id, date, time, location, team_size, status, official_list_open, price_per_player, pix_payment_enabled, max_players, newcomer_reserved_spots, newcomer_setter_spots, is_pre_torneio, is_mini_torneio, registration_opens_at, first_batch_spots, second_batch_opens_at, special_rank_bonus, invite_only, payment_deadline")
        .eq("community", community)
        .gte("date", today)
        .neq("status", "finished")
        .neq("status", "cancelled")
        .order("date", { ascending: true })
        .order("time", { ascending: true })
        .limit(6)),
      shareResult(share, `inicio-aviso:${community}`, () => supabase
        .from("announcements")
        .select("id, title, body, image_url, created_at, profiles(full_name)")
        .eq("community", community)
        .order("created_at", { ascending: false })
        .limit(1), SLOW_TTL_MS),
      shareResult(share, `inicio-membros:${community}`, () => supabase.rpc("member_birthdays").select("id, full_name, birthdate, avatar_url").eq("status", "approved").contains("communities", [community]).then(({ data, error }) => ({ data: data as BirthdayProfile[] | null, error })), SLOW_TTL_MS),
      // Card do time campeão do pré-torneio -- some sozinho 48h depois da
      // final ser decidida (ver hoursAgoIso acima).
      shareResult(share, `inicio-final:${community}`, () => supabase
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
        .maybeSingle(), SLOW_TTL_MS),
    ]);
  // Banco sem resposta não é "nenhum racha marcado".
  assertRead(upcomingError);
  // Garantidos do Lote 2 já estão na lista, mas não gastam o Lote 1: o limite visível sobe.
  const lote2HeldByEvent = await getLote2HeldByEvent(supabase, (upcomingRachasRaw ?? []).filter((event) => event.first_batch_spots != null).map((event) => event.id));
  // O racha fechado dos classificados tem destaque próprio, fora dos cards comuns.
  const inviteRacha = (upcomingRachasRaw ?? []).find((event) => event.invite_only) ?? null;
  const upcomingRachas = (upcomingRachasRaw ?? []).filter((event) => !event.invite_only).map((event) => withLote2Held(event, lote2HeldByEvent.get(event.id) ?? 0));
  const [{ data: myPendingOffer }, { data: myExemption }, copaSummary, { data: donationCampaign }, { data: donationTotals }, { data: homeEventRows }, { data: myDonationRows }] = await personalData;
  const myDonations = groupMyDonations(myDonationRows);
  const donationRaised = donationCampaign
    ? Number(((donationTotals ?? []) as { campaign_id: string; total: number }[]).find((row) => row.campaign_id === donationCampaign.id)?.total ?? 0)
    : 0;
  const isPaymentExempt = Boolean(myExemption);
  const myPendingOfferEvent = myPendingOffer?.events as unknown as
    | { pix_payment_enabled: boolean; price_per_player: string | null }
    | null;

  const proximoRacha = upcomingRachas?.[0] ?? null;
  const listOpen = Boolean(proximoRacha && isRegistrationOpen(proximoRacha.registration_opens_at, proximoRacha.official_list_open));
  // Abertura da temporada: a faixa e o selo valem até o primeiro racha do ano acontecer.
  // Quem testa o visual já vê antes da virada; a tela de boas-vindas só abre em janeiro.
  const seasonOpening = isSeasonOpening(today);
  const seasonStarted = seasonOpening
    ? (await shareResult(share, `temporada-comecou:${community}`, () => supabase
        .from("events").select("id").eq("community", community).eq("status", "finished").gte("date", `${SEASON_YEAR}-01-01`).limit(1), SLOW_TTL_MS)).data?.length !== 0
    : !THEME_2027_TESTERS.has(profile.id);
  const seasonOpener = !seasonStarted && proximoRacha?.date.startsWith(String(SEASON_YEAR)) ? proximoRacha : null;

  // Mostra o segundo racha marcado com o mesmo card do primeiro, tanto antes
  // quanto depois de as inscrições abrirem (assim ninguém confunde os dois).
  const secondaryCandidates = (upcomingRachas ?? [])
    .slice(1)
    .filter((event) => event.registration_opens_at || event.official_list_open);
  const secondaryRacha = secondaryCandidates.find((event) => event.is_pre_torneio) ?? secondaryCandidates[0] ?? null;

  // Confirmados e situação da pessoa nos dois rachas mostrados: uma leitura só,
  // contada aqui, em vez de uma consulta por número.
  const shownEventIds = [proximoRacha?.id, secondaryRacha?.id].filter((id): id is string => Boolean(id));
  const loadSpots = async () => {
    if (!shownEventIds.length) return () => ({ status: undefined, paid: false, confirmed: 0, newcomers: 0, setters: 0, newcomerSetters: 0 });
    const [{ data: confirmedRows }, { data: mine }, { data: payments }] = await Promise.all([
      shareResult(share, `inicio-vagas:${shownEventIds.join()}`, () => supabase.from("attendance").select("event_id, uses_newcomer_spot, uses_setter_spot").in("event_id", shownEventIds).eq("status", "confirmed")),
      supabase.from("attendance").select("event_id, status").in("event_id", shownEventIds).eq("profile_id", profile.id),
      supabase.from("payments").select("event_id, paid").in("event_id", shownEventIds).eq("profile_id", profile.id),
    ]);
    return (eventId: string | undefined) => {
      const confirmed = (confirmedRows ?? []).filter((row) => row.event_id === eventId);
      return {
        status: (mine ?? []).find((row) => row.event_id === eventId)?.status as string | undefined,
        paid: Boolean((payments ?? []).find((row) => row.event_id === eventId)?.paid),
        confirmed: confirmed.length,
        newcomers: confirmed.filter((row) => row.uses_newcomer_spot).length,
        setters: confirmed.filter((row) => row.uses_setter_spot).length,
        newcomerSetters: confirmed.filter((row) => row.uses_setter_spot && row.uses_newcomer_spot).length,
      };
    };
  };
  type Spots = ReturnType<Awaited<ReturnType<typeof loadSpots>>>;

  // O card grande do racha fechado é só de quem tem vaga ou está na reserva
  // dele (e de quem perdeu a vaga por falta de pagamento, para ficar sabendo).
  const loadInviteViewer = async () => {
    if (!inviteRacha) return { show: false, mustPay: false };
    const [{ data: mine }, { data: payment }] = await Promise.all([
      supabase.from("attendance").select("status, unpaid_removed_at").eq("event_id", inviteRacha.id).eq("profile_id", profile.id).maybeSingle(),
      supabase.from("payments").select("paid").eq("event_id", inviteRacha.id).eq("profile_id", profile.id).maybeSingle(),
    ]);
    const show = mine?.status === "confirmed" || mine?.status === "interested" || Boolean(mine?.unpaid_removed_at);
    return { show, mustPay: mine?.status === "confirmed" && !payment?.paid && Number(inviteRacha.price_per_player) > 0 };
  };

  const secondaryStateFrom = (event: NonNullable<typeof secondaryRacha>, { status, paid, confirmed: confirmedTotal, newcomers, setters, newcomerSetters }: Spots) => {
    const batchFull = isBlockedByBatch(event, confirmedTotal, setters, Boolean(profile.is_setter));
    const full =
      batchFull ||
      (event.max_players != null &&
      isListFullFor({
        capacity: event.max_players,
        newcomerReserved: event.newcomer_reserved_spots ?? 0,
        newcomerSetterSpots: event.newcomer_setter_spots ?? 0,
        confirmed: confirmedTotal,
        setters,
        newcomers,
        newcomerSetters,
        isSetter: Boolean(profile.is_setter),
        isGuest: profile.status === "guest",
      }));
    return {
      status,
      paid,
      confirmedCount: confirmedTotal,
      setterCount: setters,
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
    spotsOf,
    { count: reserveCount },
    { count: interessadosCount },
    { data: declineRows },
    inviteViewer,
  ] = await Promise.all([
    loadChampion(),
    loadSpots(),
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
    loadInviteViewer(),
  ]);
  const {
    status: myStatus,
    paid: paymentDone,
    confirmed: confirmedCount,
    newcomers: newcomerConfirmedCount,
    setters: setterConfirmedCount,
    newcomerSetters: newcomerSetterConfirmedCount,
  } = spotsOf(proximoRacha?.id);
  const secondaryState = secondaryRacha ? secondaryStateFrom(secondaryRacha, spotsOf(secondaryRacha.id)) : null;
  const memberCapacity =
    proximoRacha?.max_players != null ? Math.max(0, proximoRacha.max_players - (proximoRacha.newcomer_reserved_spots ?? 0)) : null;
  const regularConfirmedCount = Math.max(0, confirmedCount - newcomerConfirmedCount);
  const nextBatchFull =
    proximoRacha != null && isBlockedByBatch(proximoRacha, confirmedCount, setterConfirmedCount, Boolean(profile.is_setter));
  const isFull =
    nextBatchFull ||
    (proximoRacha?.max_players != null &&
    isListFullFor({
      capacity: proximoRacha.max_players,
      newcomerReserved: proximoRacha.newcomer_reserved_spots ?? 0,
      newcomerSetterSpots: proximoRacha.newcomer_setter_spots ?? 0,
      confirmed: confirmedCount,
      setters: setterConfirmedCount,
      newcomers: newcomerConfirmedCount,
      newcomerSetters: newcomerSetterConfirmedCount,
      isSetter: Boolean(profile.is_setter),
      isGuest: profile.status === "guest",
    }));

  const canRespondToNextEvent =
    profile.status === "approved" ||
    (profile.status === "guest" && profile.guest_for_event_id === proximoRacha?.id);
  const ultimoAviso = avisos?.[0] ?? null;
  const avisoAuthor = ultimoAviso
    ? (ultimoAviso.profiles as unknown as { full_name: string } | null)?.full_name
    : null;
  const avisoIsNew = ultimoAviso ? isRecent(ultimoAviso.created_at, 3) : false;
  const monthBirthdays = birthdaysThisMonth(birthdayProfiles ?? []);
  const todayBirthdays = monthBirthdays.filter((item) => item.isToday);
  const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const birthdayItem: NewsItem | null = monthBirthdays.length
    ? {
        key: "birthdays",
        icon: <Cake className="h-[18px] w-[18px]" />,
        title: todayBirthdays.length ? `Hoje é aniversário de ${todayBirthdays.map((item) => item.full_name).join(" e ")}` : "Aniversariantes do mês",
        detail: todayBirthdays.length ? "Toque para ver o mês todo" : `${monthBirthdays.length} ${monthBirthdays.length === 1 ? "pessoa" : "pessoas"}`,
        content: <BirthdaysCard profiles={birthdayProfiles ?? []} embedded />,
      }
    : null;

  const approvedIds = new Set((birthdayProfiles ?? []).map((item) => item.id));
  const [surveyPending, feedbackDone] = await newsFlags;
  const copaDrawLive = copaSummary ? copaDrawIsLive(copaSummary.draw) : false;
  const copaDrawPath = `${COPA_PATH}/sorteio`;
  // Sorteio concluído: a Copa vira o "racha" em destaque, no lugar do aviso pequeno.
  const copaDay = copaSummary?.draw.finished ? await getCopaDayHome(supabase, copaSummary.cup, profile.id).catch(() => null) : null;

  // Evento com data já passada sai da Início (continua na aba Apoiar até a organização encerrar).
  const todayKey = todayStringInFortaleza();
  const homeEvents = ((homeEventRows ?? []) as HomeEvent[]).filter((event) => !event.event_date || event.event_date >= todayKey);

  const highlights: (NewsItem | null | false)[] = [
    !feedbackDone && { key: "avaliacao", href: "/avaliacao", icon: <Star className="h-[18px] w-[18px]" />, title: "Pesquisa de satisfação", detail: "1 a 2 min · vale Moedas VPA" },
    surveyPending && { key: "survey", href: "/pesquisa", icon: <Scale className="h-[18px] w-[18px]" />, title: "Pesquisa dos times", detail: "Dê sua opinião" },
    {
      key: "aviso",
      href: "/avisos",
      icon: <Megaphone className="h-[18px] w-[18px]" />,
      title: ultimoAviso?.title ?? "Avisos",
      detail: ultimoAviso ? `${avisoAuthor ?? "VPA"} · ${relativeDate(ultimoAviso.created_at)}` : "Nenhum aviso ainda",
      badge: avisoIsNew ? "NOVO" : undefined,
    },
    todayBirthdays.length > 0 && birthdayItem,
    recentChampion && {
      key: "champion",
      href: "/torneios-vpa",
      icon: <Trophy className="h-[18px] w-[18px]" />,
      title: `${recentChampion.teamName} é campeão do Pré-Torneio!`,
      detail: recentChampion.players.map((player) => player.fullName.split(" ")[0]).join(", "),
    },
    donationCampaign && {
      key: "donation",
      href: "/apoiar",
      icon: <HandHeart className="h-[18px] w-[18px]" />,
      title: donationCampaign.title,
      detail: `${money(donationRaised)} arrecadados · Apoiar`,
    },
    profile.status === "approved" && !profile.nickname_badge && { key: "nickname", href: "/perfil/dados", icon: <Sparkles className="h-[18px] w-[18px]" />, title: "Escolha seu apelido", detail: "Ele aparece do lado do seu nome" },
  ];
  const news = highlights.filter((item): item is NewsItem => Boolean(item)).slice(0, 3);
  // Sem aniversário hoje, o mês continua a um toque, no fim da lista.
  if (birthdayItem && !news.some((item) => item.key === "birthdays")) news.push(birthdayItem);

  return (
    <div className="space-y-3">
      {isChristmasSeason(today) && (
        <>
          <ChristmasGreeting year={Number(today.slice(0, 4))} firstName={(profile.full_name ?? "").split(" ")[0]} />
          <ChristmasDecor />
        </>
      )}

      {approved && seasonOpening && (
        <SeasonWelcome firstName={(profile.full_name ?? "").split(" ")[0]} opener={seasonOpener ? seasonOpenerNote(seasonOpener) : null} />
      )}

      {/* No PC (visual 2027): duas colunas -- racha e atalhos à esquerda, novidades e números à direita. */}
      <div className="inicio-cards space-y-3 pc:grid pc:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] pc:items-start pc:gap-5 pc:space-y-0">
      <div className="min-w-0 space-y-3">
      {copaSummary && copaDrawLive && (
        <CopaDrawLiveCard href={copaDrawPath} name={copaSummary.cup.name} started={copaSummary.draw.revealed > 0} />
      )}

      {approved && seasonOpener && <SeasonCard href={`/racha/${seasonOpener.id}`} countdown={seasonCountdown(seasonOpener, today)} />}

      {approved && canSeeYearRecap(profile.id, today) && (
        <Suspense fallback={null}>
          <YearRecapSection supabase={supabase} profileId={profile.id} />
        </Suspense>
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

      {approved && (
        <Suspense fallback={null}>
          <AbsenceSection profileId={profile.id} absencePromise={absencePromise} />
        </Suspense>
      )}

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

      {approved && (
        <Suspense fallback={null}>
          <PushInviteSection profileId={profile.id} eventIds={(upcomingRachasRaw ?? []).map((event) => event.id)} />
        </Suspense>
      )}

      {/* Fica no topo só enquanto falta pagar; depois desce para não tampar o racha aberto. */}
      {inviteRacha && inviteViewer.mustPay && <ClassifiedRachaCard event={inviteRacha} viewerId={profile.id} />}

      {/* Com a lista aberta, a vaga vem primeiro e o recorde desce. */}
      {approved && !listOpen && <Suspense fallback={null}><HallNewsSection supabase={supabase} community={community} today={today} /></Suspense>}

      {proximoRacha ? (
        <HomeRachaCard
          highlighted
          seasonOpener={Boolean(seasonOpener)}
          event={proximoRacha}
          myStatus={myStatus}
          paid={paymentDone}
          confirmedCount={confirmedCount}
          setterConfirmedCount={setterConfirmedCount}
          canRespond={canRespondToNextEvent}
          isPaymentExempt={isPaymentExempt}
          isFull={isFull}
          isOrganizer={profile.is_organizer}
          viewerIsSetter={Boolean(profile.is_setter)}
          action={setAttendance}
          pixAction={joinInterest}
        />
      ) : copaDay || inviteViewer.show ? null : (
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

      {approved && listOpen && <Suspense fallback={null}><HallNewsSection supabase={supabase} community={community} today={today} /></Suspense>}

      {approved && (
        <Suspense fallback={<div className="skeleton-shimmer h-60 rounded-3xl" aria-hidden="true" />}>
          <HomeShortcutsSection supabase={supabase} profile={profile} seasonPromise={seasonPromise} approvedIds={approvedIds} />
        </Suspense>
      )}

      {secondaryRacha && secondaryState && (
        <HomeRachaCard
          event={secondaryRacha}
          myStatus={secondaryState.status}
          paid={secondaryState.paid}
          confirmedCount={secondaryState.confirmedCount}
          setterConfirmedCount={secondaryState.setterCount}
          canRespond={secondaryState.canRespond}
          isPaymentExempt={isPaymentExempt}
          isFull={secondaryState.isFull}
          isOrganizer={profile.is_organizer}
          viewerIsSetter={Boolean(profile.is_setter)}
          action={setAttendance}
          pixAction={joinInterest}
        />
      )}

      {inviteRacha && inviteViewer.show && !inviteViewer.mustPay && <ClassifiedRachaCard event={inviteRacha} viewerId={profile.id} />}

      {homeEvents.map((event) => (
        <HomeEventCard key={event.id} event={event} mine={myDonations.get(event.id) ?? null} raised={Number(((donationTotals ?? []) as { campaign_id: string; total: number }[]).find((row) => row.campaign_id === event.id)?.total ?? 0)} />
      ))}
      </div>

      <div className="min-w-0 space-y-3">
      <HomeNews items={news} />

      {approved && (
        <Suspense fallback={null}>
          <HomeStatsSection supabase={supabase} community={community} people={birthdayProfiles ?? []} seasonPromise={seasonPromise} viewerId={profile.id} />
        </Suspense>
      )}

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
      </div>
      </div>
    </div>
  );
}

type SeasonScores = Awaited<ReturnType<typeof sharedSeasonRanking>>;
type Supabase = Awaited<ReturnType<typeof createClient>>;
type Viewer = Awaited<ReturnType<typeof requireProfile>>;

/** Missões, posição no Índice VPA e Loja: chegam logo depois do card do racha. */
/** Retrospectiva do ano: card no Início, que abre sozinho na primeira vez. */
async function YearRecapSection({ supabase, profileId }: { supabase: Supabase; profileId: string }) {
  const recap = await getYearRecap(supabase, profileId);
  return recap ? <YearRecapLauncher data={recap.data} autoOpen={!recap.seen} /> : null;
}

async function HomeShortcutsSection({ supabase, profile, seasonPromise, approvedIds }: {
  supabase: Supabase;
  profile: Viewer;
  seasonPromise: Promise<SeasonScores | null>;
  approvedIds: Set<string>;
}) {
  const [seasonScores, rankBoosts, coins, missions] = await Promise.all([
    // Sem o ranking, o card só mostra "—" na posição.
    seasonPromise.catch(() => null),
    sharedActiveBoosts(supabase),
    getCoinBalance(supabase, profile.id).catch(() => null),
    // Se a leitura falhar, o Início só fica sem o mini card das missões.
    getCoinSettings(supabase).then(async (settings) => ({ settings, status: await getMissionStatus(supabase, profile, settings) })).catch(() => null),
  ]);
  const rankedSeason = seasonScores
    ? [...seasonScores.values()]
        .filter((item) => item.eligible && approvedIds.has(item.profileId))
        .sort((a, b) => boostedIndex(b.averageIndex, rankBoosts.get(b.profileId)) - boostedIndex(a.averageIndex, rankBoosts.get(a.profileId)) || b.totalWins - a.totalWins)
    : [];
  const myRankIndex = rankedSeason.findIndex((item) => item.profileId === profile.id);
  return (
    <HomeShortcuts
      position={myRankIndex >= 0 ? myRankIndex + 1 : null}
      coins={coins}
      showStore={canSeeStore(profile)}
      mission={missions ? { played: missions.status.monthPlayed, goal: missions.settings.month_goal } : null}
      avatarUrl={profile.avatar_url}
      fullName={profile.full_name}
    />
  );
}

/** Faltas seguidas, pro aviso de quem está perto do limite do regulamento. */
async function AbsenceSection({ profileId, absencePromise }: { profileId: string; absencePromise: Promise<Map<string, number> | null> }) {
  const streak = (await absencePromise)?.get(profileId) ?? 0;
  return streak >= ATTENDANCE_ALERT_THRESHOLD ? <AbsenceWarningBanner streak={streak} /> : null;
}

/** "VPA em números": usa o ranking já carregado acima. Falhou, a seção some. */
async function HomeStatsSection({ supabase, community, people, seasonPromise, viewerId }: {
  supabase: Supabase;
  community: Awaited<ReturnType<typeof getActiveCommunity>>;
  people: Parameters<typeof getHomeStats>[2];
  seasonPromise: Promise<SeasonScores | null>;
  viewerId: string;
}) {
  const seasonScores = await seasonPromise.catch(() => null);
  const stats = await getHomeStats(supabase, community, people, seasonScores, viewerId, todayStringInFortaleza()).catch(() => null);
  return stats ? <HomeStatsCard stats={stats} /> : null;
}

/** Recorde que caiu no último racha: fica uma semana no Início. Falhou, só não aparece. */
async function HallNewsSection({ supabase, community, today }: { supabase: Supabase; community: Awaited<ReturnType<typeof getActiveCommunity>>; today: string }) {
  const hall = await sharedHall(supabase, community).catch(() => null);
  const news = hall ? hallNews(hall, today) : [];
  return hall && news.length > 0 ? <HallNewsCard hall={hall} news={news} /> : null;
}
