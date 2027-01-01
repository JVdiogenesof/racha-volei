import { CoinRachaOptions } from "@/components/CoinRachaOptions";
import { paymentDeadlineLabel, paymentDueAt } from "@/lib/inviteRacha";
import Link from "@/components/AppLink";
import { Fragment, type ReactNode } from "react";
import { mergeConfirmedSetterSpots } from "@/lib/eventSetters";
import { canSeePlayerNotes } from "@/lib/noteVisibility";
import { notFound } from "next/navigation";
import { Check, X, Rocket, Undo2, ArrowLeftRight, Star, Phone, CircleDollarSign, ChevronDown, ChevronRight, Settings2, Volleyball, AlarmClock, ArrowRight, Award, Crown, PlayCircle, Swords, Trophy, UsersRound, type LucideIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getAllRatings, getRatingWeights } from "@/lib/ratings";
import { finalScoresForPlayer, overallScore } from "@/lib/scoring";
import { Avatar } from "@/components/Avatar";
import { ActionForm } from "@/components/ActionForm";
import { RemoveAttendanceButton } from "@/components/RemoveAttendanceButton";
import { AddDirectToConfirmedForm } from "@/components/AddDirectToConfirmedForm";
import { QuickInviteReserveForm } from "@/components/QuickInviteReserveForm";
import { EndGuestAccessButton } from "@/components/EndGuestAccessButton";
import { ShareWhatsAppButton } from "@/components/ShareWhatsAppButton";
import { InterestButton } from "@/components/InterestButton";
import { CancelAttendanceButton } from "@/components/CancelAttendanceButton";
import { SetterBadge } from "@/components/SetterBadge";
import { CopyPixButton } from "@/components/CopyPixButton";
import { ConfirmedCounter } from "@/components/ConfirmedCounter";
import { ShareConfirmedListArtButton } from "@/components/ShareConfirmedListArtButton";
import { GuestRatingEditor } from "@/components/GuestRatingEditor";
import { rachaDayParts } from "@/lib/rachaDates";
import { PhotoSheet } from "@/components/PhotoSheet";
import { OrganizerListDock } from "@/components/OrganizerListDock";
import { RachaListTabs } from "@/components/RachaListTabs";
import { RachaHowToJoin, joinMode, type JoinStatus } from "@/components/RachaHowToJoin";
import { PIX_KEY } from "@/lib/payment";
import { isListFullFor, setterSpotsFor } from "@/lib/rachaSpots";
import { acceptSpotOffer, cancelPixAttendance, completePixRefund, declineSpotOffer, demoteToInterested, grantPreTournamentException, joinAsExempt, lockGuaranteedSpot, setGuaranteedSpotBatch, organizerResolvePixAttendance, organizerTransferPixSpot, promoteToConfirmed, releaseGuaranteedSpot, removeAttendance, revokePreTournamentException, joinInterest, setAttendance, setEventSetterRole, setOfficialListOpen, setPaymentStatus, payWithBalance, organizerRemoveWithBalance } from "./actions";
import { SpotOfferBanner } from "@/components/SpotOfferBanner";
import { inviteToEvent, endGuestAccess } from "@/app/(app)/admin/reserva/actions";
import { getActiveCommunity } from "@/lib/community";
import { batchBlockReason, formatBatchOpening, isRegistrationOpen, isSecondBatchOpen, lote1SetterHold, lote1SetterLimit, publicCapacityNow, withLote2Held } from "@/lib/registrationSchedule";
import { getLote2HeldByEvent } from "@/lib/lote2Held";
import { BatchStatus } from "@/components/BatchStatus";
import { RegistrationCountdown } from "@/components/RegistrationCountdown";
import { reconcileWithinBudget } from "@/lib/mercadoPagoSettle";
import { assertRead } from "@/lib/busy";
import { canShare, readEventList, shareResult } from "@/lib/sharedLists";
import { OpensAtGate } from "@/components/OpensAtGate";
import { PaymentReceiptCard } from "@/components/PaymentReceiptCard";
import { PixReservationButton } from "@/components/PixReservationButton";
import { PaymentConfirmedBanner } from "@/components/PaymentConfirmedBanner";
import { VagaTicketSummary, type VagaTicketData } from "@/components/VagaTicket";
import { ConfirmActionButton } from "@/components/ConfirmActionButton";
import { BalanceRachaPanel } from "@/components/BalanceRachaPanel";
import { ForfeitPixSpotButton } from "@/components/ForfeitPixSpotButton";
import { ToastFromQuery } from "@/components/ToastFromQuery";
import { HashDetails } from "@/components/HashDetails";
import { FinishEventCelebration } from "@/components/FinishEventCelebration";
import { NeonCard } from "@/components/NeonCard";
import { RachaLevelBadge } from "@/components/RachaLevelBadge";
import { getRachaLevel } from "@/lib/rachaLevel";
import { withContacts } from "@/lib/contacts";
import { getEventSummary } from "@/lib/eventSummary";
import { EVENT_STATUS_LABELS } from "@/lib/eventStatus";
import { teamFormatLabel } from "@/lib/rachaFormat";
import { COPA_ENABLED } from "@/lib/copaFlag";
import { COPA_PATH } from "@/lib/copaVpa";
import { finishEvent, startEvent } from "../actions";
import { AddToCalendar } from "@/components/AddToCalendar";

/** "qui 19/11 às 20:00:51": quando a pessoa entrou na lista e confirmou (horário de Fortaleza). */
function confirmedAtLabel(iso: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Fortaleza",
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  );
  return `${String(parts.weekday).replace(".", "")} ${parts.day}/${parts.month} às ${parts.hour}:${parts.minute}:${parts.second}`;
}


export default async function ConfirmarPresencaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pagar?: string; criado?: string }>;
}) {
  const { id } = await params;
  const autoStartPayment = (await searchParams).pagar === "1";
  const profile = await requireProfile();
  const supabase = await createClient();
  const selectedCommunity = await getActiveCommunity();
  // Confere Pix recém-pagos antes de montar a lista (não depende só do webhook).
  // Para o jogador, uma leitura das próprias cobranças responde tudo (Pix aberto,
  // comprovante) e só vai ao Mercado Pago quem tem Pix sem baixa.
  const readMyIntents = () =>
    supabase
      .from("event_payment_intents")
      .select("status, reservation_expires_at, provider_order_id, provider_payment_id, paid_at")
      .eq("event_id", id)
      .eq("profile_id", profile.id);
  let { data: myIntents } = await readMyIntents();
  const hasUnsettledPix = (myIntents ?? []).some((intent) => intent.provider_order_id && (intent.status === "pending" || intent.status === "expired"));
  if (profile.is_organizer || hasUnsettledPix) {
    await reconcileWithinBudget(id, profile.is_organizer ? undefined : profile.id);
    ({ data: myIntents } = await readMyIntents());
  }
  const share = canShare(profile);

  const [{ data: event, error: eventError }, { data: attendanceList, error: listError }, ratingsData, { data: paymentRows }, { data: setterOverrideRows }, { data: lockedRows }, { data: qualificationExceptions }, { data: qualifiedPlayers }] =
    await Promise.all([
      shareResult(share, `racha:${id}`, () => supabase
        .from("events")
        .select("id, date, time, location, status, official_list_open, price_per_player, pix_payment_enabled, max_players, team_size, num_teams, newcomer_reserved_spots, newcomer_setter_spots, community, registration_opens_at, is_pre_torneio, is_mini_torneio, first_batch_spots, second_batch_opens_at, special_rank_bonus, invite_only, payment_deadline")
        .eq("id", id)
        .maybeSingle()),
      readEventList(supabase, share, id, profile.id),
      profile.is_organizer
        ? Promise.all([getAllRatings(supabase), getRatingWeights(supabase)])
        : Promise.resolve(null),
      profile.is_organizer
        ? supabase.from("payments").select("profile_id, paid, payment_source").eq("event_id", id)
        : Promise.resolve({ data: null }),
      shareResult(share, `levantadores:${id}`, () => supabase.from("event_setter_overrides").select("profile_id, is_setter").eq("event_id", id)),
      supabase.from("event_locked_players").select("profile_id, note, batch, profiles!event_locked_players_profile_id_fkey(full_name, avatar_url)").eq("event_id", id).order("locked_at", { ascending: true }),
      profile.is_organizer
        ? supabase.from("pre_tournament_eligibility_exceptions").select("profile_id, reason, profiles!pre_tournament_eligibility_exceptions_profile_id_fkey(full_name)").eq("event_id", id)
        : Promise.resolve({ data: null }),
      profile.is_organizer
        ? supabase.from("tournament_reserved_players").select("profile_id, profiles!tournament_reserved_players_profile_id_profiles_id_fk(full_name)").eq("community", selectedCommunity)
        : Promise.resolve({ data: null }),
    ]);

  // Banco sem resposta não é "racha não encontrado" nem lista vazia.
  assertRead(eventError, listError);

  // A lista completa já foi lida acima: a situação da pessoa sai dela.
  const myAttendance = (attendanceList ?? []).find((row) => row.profile_id === profile.id) ?? null;

  // Daqui pra baixo tudo depende só do racha lido acima: vai ao banco de uma vez
  // só, em vez de um grupo esperando o outro.
  const spotsRead = Promise.all([
    supabase
      .from("spot_offers")
      .select("profile_id, expires_at, profiles(full_name)")
      .eq("event_id", id)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString())
      .maybeSingle(),
    // RLS só deixa a gente ver os detalhes da oferta de quem é organizador
    // ou o próprio dono dela -- esse RPC é só um booleano, pra qualquer
    // interessado saber que a vaga está reservada pra outra pessoa agora,
    // sem revelar pra quem.
    shareResult(share, `oferta:${id}`, () => supabase.rpc("has_active_spot_offer", { p_event_id: id })),
    // Sem lotes não há o que segurar (withLote2Held ignora o número).
    getLote2HeldByEvent(supabase, event?.first_batch_spots != null ? [id] : []),
  ]);

  const organizerRead = profile.is_organizer
    ? Promise.all([
        supabase.from("profiles").select("id, full_name").eq("status", "approved").contains("communities", [selectedCommunity]).order("full_name"),
        supabase.from("reserve_list").select("id, full_name").contains("communities", [selectedCommunity]).order("full_name"),
        supabase
          .from("profiles")
          .select("id, full_name, avatar_url")
          .eq("status", "guest")
          .eq("guest_for_event_id", id)
          .order("full_name")
          .then(async (result) => ({ ...result, data: result.data && (await withContacts(supabase, result.data)) })),
      ])
    : Promise.resolve([{ data: null }, { data: null }, { data: null }] as const);

  const paymentsRead = Promise.all([
    supabase.from("payments").select("paid, payment_source, paid_at, amount").eq("event_id", id).eq("profile_id", profile.id).maybeSingle(),
    profile.is_organizer
      ? supabase.from("event_payment_intents").select("id, amount, profile_id, profiles!event_payment_intents_profile_id_fkey(full_name)").eq("event_id", id).eq("status", "refund_requested").order("cancelled_at", { ascending: true })
      : Promise.resolve({ data: null }),
    // Pix que venceu sem confirmar sozinho -- às vezes a pessoa pagou mesmo
    // assim (direto na chave fixa, sem o código copia e cola daquela cobrança
    // específica), e só avisa a organização por fora do app. Mostrar aqui
    // evita depender desse aviso chegar.
    profile.is_organizer
      ? supabase
          .from("event_payment_intents")
          .select("id, amount, profile_id, created_at, profiles!event_payment_intents_profile_id_fkey(full_name, avatar_url)")
          .eq("event_id", id)
          .eq("status", "expired")
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: null }),
    supabase.from("payment_exempt_profiles").select("profile_id").eq("profile_id", profile.id).maybeSingle(),
  ]);

  const eventIsOpen = Boolean(event?.official_list_open);
  const lateRead = Promise.all([
    eventIsOpen ? getRachaLevel(supabase, id) : Promise.resolve(null),
    profile.is_organizer && event?.status === "in_progress" ? getEventSummary(supabase, id) : Promise.resolve(null),
    COPA_ENABLED ? supabase.from("cup_qualifiers").select("cups(name)").eq("event_id", id).maybeSingle() : Promise.resolve({ data: null }),
    COPA_ENABLED ? supabase.from("cups").select("name").eq("final_event_id", id).limit(1).maybeSingle() : Promise.resolve({ data: null }),
    // Racha especial encerrado: mostra quem ficou com o bônus (o banco calcula pelos jogos).
    event?.special_rank_bonus && event.status === "finished"
      ? supabase.rpc("special_racha_winners", { p_event_id: id })
      : Promise.resolve({ data: null }),
  ]);

  const [
    [{ data: pendingSpotOffer }, { data: hasActiveSpotOffer }, lote2HeldByEvent],
    [{ data: approvedProfiles }, { data: reserveEntries }, { data: guestProfiles }],
    [{ data: myPayment }, { data: refundRequests }, { data: expiredPixAttempts }, { data: myExemption }],
    [rachaLevel, finishSummary, { data: cupQualifier }, { data: cupFinal }, { data: winnerRows }],
  ] = await Promise.all([spotsRead, organizerRead, paymentsRead, lateRead]);
  const myPendingOffer = pendingSpotOffer?.profile_id === profile.id ? pendingSpotOffer : null;

  if (!event) notFound();
  if (event.community !== selectedCommunity) notFound();
  // Reserva em aberto: reabre o código Pix sozinho quando a pessoa volta do app
  // do banco, mesmo que o celular tenha recarregado a tela.
  const readAt = new Date().getTime();
  const hasOpenReservation = (myIntents ?? []).some((intent) => intent.status === "pending" && new Date(intent.reservation_expires_at).getTime() > readAt);
  // Código do Pix pago, para o comprovante "Minha vaga".
  const myPaidIntent =
    (myIntents ?? []).filter((intent) => intent.status === "paid").sort((a, b) => (b.paid_at ?? "").localeCompare(a.paid_at ?? ""))[0] ?? null;
  const isPaymentExempt = Boolean(myExemption);

  // Dispara o banner de "pagamento confirmado" só se o pagamento (Pix, saldo ou
  // moedas) foi concluído há pouco -- cobre tanto quem vê a confirmação acontecer na hora (polling do
  // PixReservationButton) quanto quem paga por fora e só volta depois.
  // Passado esse tempo, a mensagem permanente "Você está confirmado(a)" dá
  // conta do recado sem precisar do banner temporário.
  const RECENT_PAYMENT_WINDOW_MS = 3 * 60 * 1000;
  const recentlyPaidAt =
    myPayment?.paid && ["pix", "balance", "coin"].includes(myPayment.payment_source ?? "") && myPayment.paid_at &&
    new Date().getTime() - new Date(myPayment.paid_at).getTime() < RECENT_PAYMENT_WINDOW_MS
      ? myPayment.paid_at
      : null;

  const eventFinished = event.status === "finished";
  const eventCancelled = event.status === "cancelled";
  const listOpen = event.official_list_open;
  const registrationOpen = isRegistrationOpen(event.registration_opens_at, event.official_list_open);
  // Ainda fechada, com hora marcada: os botões já vão prontos e aparecem na hora
  // (OpensAtGate), sem todo mundo recarregar a tela junto.
  const opensLaterAt = !registrationOpen && !eventFinished && !eventCancelled ? event.registration_opens_at : null;
  const canJoinNowOrSoon = registrationOpen || Boolean(opensLaterAt);
  const atOpening = (content: ReactNode) => (opensLaterAt ? <OpensAtGate at={opensLaterAt} eventId={id}>{content}</OpensAtGate> : content);
  const dateLabel = new Date(`${event.date}T00:00:00`).toLocaleDateString("pt-BR");
  // Mesma regra do banco (event_cancellation_deadline): racha de sábado até 10h do próprio
  // sábado; os demais até 20h (horário de Fortaleza) do dia anterior.
  const pixCancellationDeadline = new Date(`${event.date}T20:00:00-03:00`);
  pixCancellationDeadline.setDate(pixCancellationDeadline.getDate() - 1);
  const pixDeadlineHour = new Date(`${event.date}T12:00:00-03:00`).getUTCDay() === 6 ? 10 : 20;
  if (pixDeadlineHour === 10) {
    pixCancellationDeadline.setTime(new Date(`${event.date}T10:00:00-03:00`).getTime());
  }
  const isBeforePixCancellationDeadline = new Date() < pixCancellationDeadline;

  const confirmados = attendanceList?.filter((a) => a.status === "confirmed") ?? [];
  const confirmedProfileIds = new Set(confirmados.map((a) => a.profile_id));
  // Um por pessoa (a tentativa mais recente, já que a consulta veio ordenada
  // por created_at desc) -- e só quem ainda não foi confirmado por outro
  // caminho, senão ficaria mostrando gente já resolvida.
  const pendingExpiredPix = (() => {
    const seen = new Set<string>();
    const result: NonNullable<typeof expiredPixAttempts> = [];
    for (const attempt of expiredPixAttempts ?? []) {
      if (seen.has(attempt.profile_id) || confirmedProfileIds.has(attempt.profile_id)) continue;
      seen.add(attempt.profile_id);
      result.push(attempt);
    }
    return result;
  })();
  const newcomerConfirmedCount = confirmados.filter((attendance) => attendance.uses_newcomer_spot).length;
  const regularConfirmedCount = confirmados.length - newcomerConfirmedCount;
  const eventCapacity = event.max_players ?? event.num_teams * event.team_size;
  const setterCapacity = setterSpotsFor(eventCapacity);
  const setterConfirmedCount = confirmados.filter((attendance) => attendance.uses_setter_spot).length;
  const memberCapacity = Math.max(0, eventCapacity - event.newcomer_reserved_spots);
  const regularSlotsRemaining = Math.max(
    0,
    memberCapacity - regularConfirmedCount,
  );
  // A marcação manual de levantador neste racha vale mais que o perfil.
  const amSetter = (setterOverrideRows ?? []).find((row) => row.profile_id === profile.id)?.is_setter ?? Boolean(profile.is_setter);
  // Garantidos do Lote 2 já estão na lista, mas não gastam o Lote 1.
  const batchEvent = withLote2Held(event, lote2HeldByEvent.get(id) ?? 0);
  const publicCapacity = publicCapacityNow(batchEvent);
  const batchActive = publicCapacity < eventCapacity;
  // Levantador com vaga de levantador sobrando não é barrado pelo lote.
  const batchBlock = batchActive ? batchBlockReason({ ...batchEvent, max_players: eventCapacity }, confirmados.length, setterConfirmedCount, amSetter) : null;
  const batchFull = batchBlock !== null;
  const batchSettersFull = batchBlock === "setters_full";
  const lote1Hold = batchActive ? lote1SetterHold(eventCapacity, setterConfirmedCount) : 0;
  const isFull = batchFull || isListFullFor({
    capacity: eventCapacity,
    newcomerReserved: event.newcomer_reserved_spots,
    newcomerSetterSpots: event.newcomer_setter_spots ?? 0,
    confirmed: confirmados.length,
    setters: setterConfirmedCount,
    newcomers: newcomerConfirmedCount,
    newcomerSetters: confirmados.filter((attendance) => attendance.uses_setter_spot && attendance.uses_newcomer_spot).length,
    isSetter: amSetter,
    isGuest: profile.status === "guest",
  });
  // Ainda há vaga, mas só de levantador (ou de novato): explica por que a pessoa não entra.
  const secondBatchOpensLabel = batchFull && event.second_batch_opens_at ? formatBatchOpening(event.second_batch_opens_at) : null;
  const onlyProtectedSpotsLeft = isFull && !batchFull && confirmados.length < eventCapacity;
  const setterSpotsLeft = Math.max(0, setterCapacity - setterConfirmedCount);
  const newcomerSpotsLeft = Math.max(0, event.newcomer_reserved_spots - newcomerConfirmedCount);
  const protectedSpotsMessage =
    setterSpotsLeft > 0 && newcomerSpotsLeft > 0
      ? "As vagas que restam são reservadas para levantadores e para novatos."
      : newcomerSpotsLeft > 0
        ? "As vagas que restam são reservadas para novatos."
        : "As vagas que restam são reservadas para levantadores.";
  const setterSlotsFull = amSetter && !batchActive && setterConfirmedCount >= setterCapacity;
  // A fila só vale com a lista cheia: a oferta segura a única vaga que abriu até
  // o prazo vencer ou a pessoa recusar. Com 2 ou mais vagas livres, qualquer um entra.
  const queueLockedForMe = Boolean(hasActiveSpotOffer) && !myPendingOffer && publicCapacity - lote1Hold - confirmados.length <= 1;
  const interessados = attendanceList?.filter((a) => a.status === "interested") ?? [];
  const transferCandidates = interessados.filter((attendance) => attendance.profile_id !== profile.id);
  const confirmedIds = new Set(confirmados.map((a) => a.profile_id));
  const addDirectOptions = (approvedProfiles ?? [])
    .filter((p) => !confirmedIds.has(p.id))
    .filter(() => regularSlotsRemaining > 0)
    .map((p) => ({ id: p.id, fullName: p.full_name }));
  const reserveOptions = (reserveEntries ?? []).map((p) => ({ id: p.id, fullName: p.full_name }));
  const convidados = (guestProfiles ?? []).filter((guest) => !confirmedIds.has(guest.id));
  const paidProfileIds = new Set((paymentRows ?? []).filter((payment) => payment.paid).map((payment) => payment.profile_id));
  const paymentSourceByProfile = new Map((paymentRows ?? []).filter((payment) => payment.paid).map((payment) => [payment.profile_id, payment.payment_source]));
  const paidConfirmedCount = confirmados.filter((attendance) => paidProfileIds.has(attendance.profile_id)).length;
  const setterOverrides = mergeConfirmedSetterSpots(new Map((setterOverrideRows ?? []).map((row) => [row.profile_id, row.is_setter])), confirmados);
  const lockedProfileIds = new Set((lockedRows ?? []).map((row) => row.profile_id));
  const qualificationExceptionIds = new Set((qualificationExceptions ?? []).map((row) => row.profile_id));
  // Escolher o lote só faz sentido em racha com lotes que ainda não passou para o Lote 2.
  const hasBatches = event.first_batch_spots != null && event.second_batch_opens_at != null;
  const lote2Open = hasBatches && isSecondBatchOpen(event.second_batch_opens_at);
  const lockedInLote2 = (lockedRows ?? []).filter((row) => row.batch === 2).length;
  const lockedInLote1 = (lockedRows ?? []).length - lockedInLote2;
  const guaranteedOptions = (approvedProfiles ?? [])
    .filter((person) => !confirmedIds.has(person.id) && !lockedProfileIds.has(person.id))
    .map((person) => ({ id: person.id, fullName: person.full_name }));
  const qualifiedOptions = (qualifiedPlayers ?? [])
    .filter((person) => !qualificationExceptionIds.has(person.profile_id))
    .map((person) => ({
      id: person.profile_id,
      fullName: (person.profiles as unknown as { full_name: string } | null)?.full_name ?? "Jogador classificado",
    }));
  const myLockedSpot = lockedProfileIds.has(profile.id);

  const isInProgress = event.status === "in_progress";
  const statusInfo = EVENT_STATUS_LABELS[event.status];
  // O que o organizador precisa conferir fica junto, com a contagem à vista.
  const refundCount = (refundRequests ?? []).length;
  const pendingCount = refundCount + pendingExpiredPix.length;
  const pendingSummary = [
    refundCount ? `${refundCount} ${refundCount === 1 ? "reembolso" : "reembolsos"}` : null,
    pendingExpiredPix.length ? `${pendingExpiredPix.length} Pix para conferir` : null,
  ].filter(Boolean).join(" · ");
  const myPosition = confirmados.findIndex((item) => item.profile_id === profile.id) + 1;
  const cupQualifierName = (cupQualifier?.cups as unknown as { name: string } | null)?.name ?? null;
  const finishLeaders = finishSummary?.bestWinCount
    ? finishSummary.players.filter((player) => player.wins === finishSummary.bestWinCount).map((player) => player.fullName)
    : [];

  const nameById = new Map(confirmados.map((item) => [item.profile_id as string, (item.profiles as unknown as { full_name: string } | null)?.full_name ?? "Jogador"]));
  const specialWinners = ((winnerRows ?? []) as { profile_id: string; place: number }[])
    .map((row) => ({ name: nameById.get(row.profile_id) ?? "Jogador", place: row.place }))
    .sort((a, b) => a.place - b.place || a.name.localeCompare(b.name, "pt-BR"));

  function isSetterForEvent(attendance: (typeof confirmados)[number]) {
    const profileRow = attendance.profiles as unknown as { is_setter: boolean } | null;
    return setterOverrides.get(attendance.profile_id) ?? profileRow?.is_setter ?? false;
  }

  function overallFor(profileId: string) {
    if (!ratingsData || !canSeePlayerNotes(profile)) return null;
    const [{ selfByProfile, organizerByProfile }, weights] = ratingsData;
    const scores = finalScoresForPlayer(
      selfByProfile.get(profileId) ?? {},
      organizerByProfile.get(profileId) ?? {},
      weights.selfWeight,
      weights.organizerWeight,
    );
    return overallScore(scores);
  }

  function ratingDetailsFor(profileId: string) {
    if (!ratingsData) return { provisional: false, initialRatings: {} };
    const [{ selfByProfile, organizerByProfile }] = ratingsData;
    const organizerRatings = organizerByProfile.get(profileId) ?? {};
    const provisional = Object.keys(organizerRatings).length === 0;
    return {
      provisional,
      initialRatings: provisional ? (selfByProfile.get(profileId) ?? {}) : organizerRatings,
    };
  }

  const confirmadosOrdenados = ratingsData && canSeePlayerNotes(profile)
    ? [...confirmados].sort((a, b) => (overallFor(b.profile_id) ?? 0) - (overallFor(a.profile_id) ?? 0))
    : confirmados;

  // Antes de o Lote 2 abrir, a organização vê a lista dividida: primeiro quem usa
  // o Lote 1, depois os garantidos do Lote 2 (que ainda não gastam o Lote 1).
  const lote2ProfileIds = new Set((lockedRows ?? []).filter((row) => row.batch === 2).map((row) => row.profile_id));
  const splitConfirmedByBatch = profile.is_organizer && hasBatches && !lote2Open && confirmados.some((a) => lote2ProfileIds.has(a.profile_id));
  const confirmadosPorLote = splitConfirmedByBatch
    ? [
        ...confirmadosOrdenados.filter((a) => !lote2ProfileIds.has(a.profile_id)),
        ...confirmadosOrdenados.filter((a) => lote2ProfileIds.has(a.profile_id)),
      ]
    : confirmadosOrdenados;
  const lote1ListCount = confirmadosPorLote.filter((a) => !lote2ProfileIds.has(a.profile_id)).length;

  const shareText = [
    `🏐 Lista de presença do racha de ${dateLabel} — confirmados (${confirmados.length}):`,
    "",
    ...confirmados.map((a, i) => {
      const p = a.profiles as unknown as { full_name: string; is_setter: boolean; status: string } | null;
      const name = p?.full_name ?? "?";
      const isSetter = isSetterForEvent(a);
      const labels = [isSetter ? "🏐 levantador(a)" : null, p?.status === "guest" ? "*CONVIDADO*" : null].filter(Boolean);
      return `${i + 1}. ${isSetter ? `*${name}*` : name}${labels.length > 0 ? ` · ${labels.join(" · ")}` : ""}`;
    }),
  ].join("\n");

  const myStatus = myAttendance?.status;
  // Saldo da própria pessoa: só aparece quando cobre o valor e há como usar agora.
  const price = Number(event.price_per_player ?? 0);
  const { data: balanceData } = event.community === "court" && event.pix_payment_enabled && price > 0
    ? await supabase.rpc("my_player_balance")
    : { data: 0 };
  const myBalance = Number(balanceData ?? 0);
  const canPayWithBalance = price > 0 && myBalance >= price && !isPaymentExempt && !hasOpenReservation &&
    event.status !== "finished" && event.status !== "cancelled" && event.status !== "in_progress" &&
    (myStatus === "confirmed"
      ? !myPayment?.paid
      : Boolean(myPendingOffer) || (canJoinNowOrSoon && !event.invite_only && !isFull));
  const canRespond =
    profile.status === "approved" ||
    (profile.status === "guest" && profile.guest_for_event_id === id);
  // Racha dos classificados: a lista é pública, mas só entra quem já está nela ou na reserva.
  const canSeeConfirmados = listOpen || profile.is_organizer || event.invite_only;
  const reservePosition = event.invite_only ? interessados.findIndex((item) => item.profile_id === profile.id) + 1 : 0;

  const myTicket: VagaTicketData = {
    playerName: profile.full_name,
    date: event.date,
    time: event.time,
    location: event.location,
    position: canSeeConfirmados ? myPosition || null : null,
    total: event.max_players ?? confirmados.length,
    paid: Boolean(myPayment?.paid),
  };

  const dayParts = rachaDayParts(event.date);
  const weekday = dayParts.weekdayLong;
  const waiting = (myStatus === "confirmed" && !myPayment?.paid && Boolean(event.price_per_player)) || myStatus === "interested";
  const tone = eventCancelled || eventFinished ? "mz-azul" : waiting ? "mz-amarelo" : myStatus !== "confirmed" && isFull ? "mz-azul" : "mz-lima";
  const TAG = "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black";

  return (
    <div className={`mx-auto max-w-3xl space-y-3 ${profile.is_organizer ? "pb-40" : ""}`}>
      <ToastFromQuery param="criado" message="Racha criado com sucesso!" />
      <PaymentConfirmedBanner dedupeKey={recentlyPaidAt} eventId={id} ticket={myStatus === "confirmed" ? myTicket : null} />

      {myPendingOffer && (
        <SpotOfferBanner
          eventId={id}
          expiresAt={myPendingOffer.expires_at}
          needsPixPayment={event.pix_payment_enabled && Boolean(event.price_per_player)}
          price={event.price_per_player ? Number(event.price_per_player) : null}
          acceptAction={acceptSpotOffer}
          declineAction={declineSpotOffer}
          setAttendanceAction={setAttendance}
        />
      )}

      {/* Data do racha e "sua vaga": tudo sobre a situação de quem está vendo fica neste bloco. */}
      <section className={`mz-bloco ${tone}`} aria-label="Sua vaga">
        <div className="space-y-3 p-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {statusInfo && <span className={`${TAG} mz-escuro`}>{statusInfo.label}</span>}
            <span className={`${TAG} bg-[#1b0b47] text-[#c6f432]`}>{event.num_teams} times · {teamFormatLabel(event.team_size)}</span>
            {event.special_rank_bonus && <span className={`${TAG} mz-roxo`}><Star className="h-3 w-3" strokeWidth={2.5} />Especial · 1º e 2º ganham +5% no ranking</span>}
            {event.is_pre_torneio && <span className={`${TAG} mz-escuro`}><Award className="h-3 w-3" strokeWidth={2} />Pré-torneio · o campeão garante vaga</span>}
            {event.is_mini_torneio && <span className={`${TAG} mz-roxo`}>Liga VPA</span>}
            {event.invite_only && <span className={`${TAG} mz-escuro`}>Só classificados do ranking</span>}
            {rachaLevel !== null && <span className="rounded-full bg-[#1b0b47] px-2.5 py-1"><RachaLevelBadge level={rachaLevel} /></span>}
          </div>
          <div className="flex items-start justify-between gap-3">
            <h1 className="min-w-0">
              <span className="mz-titulo block break-words text-[clamp(2rem,10vw,3.4rem)]">{weekday}</span>
              <span className="mz-titulo block text-[26px]">{event.time ? event.time.slice(0, 5).replace(":00", "h").replace(":", "h") : "Horário a definir"}</span>
              <span className="mt-0.5 block break-words text-sm font-bold">
                {[event.location ?? "Local a definir", event.price_per_player ? `R$ ${Number(event.price_per_player).toFixed(2).replace(".", ",")}` : null].filter(Boolean).join(" · ")}
              </span>
            </h1>
            <p className="shrink-0 text-center">
              <span className="mz-titulo block text-[clamp(4rem,22vw,6.5rem)] leading-[1.05]">{dayParts.day}</span>
              <span className="mz-titulo -mt-1 block text-lg">{dayParts.monthShort}</span>
            </p>
          </div>
          {COPA_ENABLED && (cupQualifierName || cupFinal) && (
            <Link href={COPA_PATH} className="mz-escuro flex items-center gap-2 rounded-2xl px-3 py-2.5 text-xs font-bold">
              <Trophy className="h-4 w-4 shrink-0 text-amber-300" strokeWidth={2} />
              <span className="min-w-0 flex-1">{cupFinal ? `Final da ${cupFinal.name} · só classificados` : `Classificatória da ${cupQualifierName} · o time campeão vai pra final`}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
            </Link>
          )}
          <div className="mz-escuro space-y-3 rounded-2xl p-3.5">
            {!eventFinished && !eventCancelled && (
              <>
                <ConfirmedCounter
                  eventId={id}
                  maxPlayers={eventCapacity}
                  firstBatchSpots={batchEvent.first_batch_spots}
                  secondBatchOpensAt={event.second_batch_opens_at}
                  initialConfirmedCount={confirmados.length}
                  initialSetterCount={setterConfirmedCount}
                  opensAt={event.registration_opens_at}
                  showFullCapacity={profile.is_organizer}
                  compact
                />
                <BatchStatus
                  brief
                  eventId={id}
                  maxPlayers={eventCapacity}
                  firstBatchSpots={batchEvent.first_batch_spots}
                  secondBatchOpensAt={event.second_batch_opens_at}
                  registrationOpensAt={event.registration_opens_at}
                  confirmedCount={confirmados.length}
                  setterCount={setterConfirmedCount}
                  showNumbers={profile.is_organizer}
                />
              </>
            )}

            {!registrationOpen && event.registration_opens_at && !eventFinished && !eventCancelled && (
              <RegistrationCountdown opensAt={event.registration_opens_at} compact />
            )}

            {myStatus === "confirmed" && !eventCancelled ? (
              <div>
                <p className="flex items-start gap-2 text-base font-black leading-snug text-white">
                  <span className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${myPayment?.paid || !event.price_per_player ? "bg-emerald-300" : "bg-amber-300"}`} />
                  {eventFinished ? "Você participou deste racha" : "Você está na lista"}{!eventFinished && myPosition > 0 && canSeeConfirmados ? `: ${myPosition}º` : ""}
                </p>
                {myPayment?.paid && myPayment.payment_source === "exempt" && <p className="mt-1 text-xs text-white/75">Você é isento de pagamento.</p>}
                {myPayment?.paid && myPayment.payment_source === "pix" && <p className="mt-1 text-xs text-white/75">Pago pelo Pix.</p>}
                {myPayment?.paid && myPayment.payment_source === "coin" && (
                  <p className="mt-1 text-xs text-amber-100">Racha grátis com Moedas VPA. Saindo no prazo, ele volta a ficar guardado para outro racha.</p>
                )}
                {!myPayment?.paid && Boolean(event.price_per_player) && !eventFinished && (
                  <p className="mt-1 text-xs font-bold text-amber-100">
                    {event.invite_only ? "Você está classificado(a) pelo ranking. " : myLockedSpot ? "Sua vaga foi garantida pela organização. " : ""}Falta apenas concluir o pagamento{event.invite_only && event.payment_deadline ? ` até ${paymentDeadlineLabel(paymentDueAt(event.payment_deadline, myAttendance?.confirmed_at ?? null, event.date))}, senão a vaga passa para a reserva` : ""}.
                  </p>
                )}
              </div>
            ) : canRespond && canJoinNowOrSoon && !event.invite_only && !eventFinished && !eventCancelled ? atOpening(
              <RachaHowToJoin
                variant="compact"
                mode={joinMode({
                  price: event.price_per_player ? Number(event.price_per_player) : null,
                  pixAuto: Boolean(event.pix_payment_enabled),
                  exempt: isPaymentExempt,
                })}
                status={(myStatus === "interested" || myStatus === "declined" ? myStatus : "none") as JoinStatus}
                // No Pix automático, pago sem estar confirmado é um pagamento antigo de quem desistiu.
                paid={Boolean(myPayment?.paid) && !event.pix_payment_enabled}
                isFull={isFull}
              />
            ) : null}

      {!canRespond && !eventFinished && !eventCancelled ? (
        <p className="rounded-xl border border-amber-300/25 bg-amber-400/10 px-4 py-4 text-sm text-amber-100">
          Você pode acompanhar a lista. Para responder ou entrar neste racha, aguarde o convite de um organizador.
        </p>
      ) : eventCancelled ? (
        <p className="rounded-xl border border-orange-500/30 bg-orange-500/15 px-4 py-4 text-sm text-orange-300">
          Esse racha foi cancelado.
        </p>
      ) : eventFinished ? (
        myStatus === "confirmed" ? null : <p className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/70">Esse racha já terminou.</p>
      ) : myStatus === "confirmed" ? (
        <div className="space-y-2.5">
          {event.time && !isInProgress && <AddToCalendar event={{ id, date: event.date, time: event.time, location: event.location }} />}
          {canPayWithBalance && <BalanceRachaPanel eventId={id} balance={myBalance} price={price} confirmed action={payWithBalance} />}
          {myPayment?.paid && myPayment.payment_source === "balance" && (
            <p className="text-xs leading-relaxed text-white/75">Pago com saldo. Desistindo até {pixCancellationDeadline.toLocaleDateString("pt-BR")} às {pixDeadlineHour}h, o saldo volta sozinho.</p>
          )}
          {!myPayment?.paid && event.pix_payment_enabled && event.price_per_player && (
            <div className="flex">
              <div className="min-w-0 flex-1 [&>button]:w-full">
                <PixReservationButton
                  eventId={id}
                  hasInterest
                  isFull={false}
                  action={setAttendance}
                  guaranteedSpot
                  activeReservation={hasOpenReservation}
                  autoStart={autoStartPayment && !canPayWithBalance}
                  eventLabel={dateLabel}
                />
              </div>
            </div>
          )}
          {myPayment?.paid && myPayment.payment_source === "pix" ? (
            <>
              <p className="text-xs leading-relaxed text-white/75">
                {isBeforePixCancellationDeadline
                  ? `Desistindo até ${pixCancellationDeadline.toLocaleDateString("pt-BR")} às ${pixDeadlineHour}h, você pode escolher saldo ou reembolso.`
                  : "O prazo de desistência passou: saindo agora, não há saldo nem reembolso."}
              </p>
              <details className="group rounded-xl bg-black/20">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1.5 px-3 text-sm font-bold text-white/85 [&::-webkit-details-marker]:hidden">
                  Desistir ou passar a vaga
                  <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
                </summary>
                <div className="space-y-2 border-t border-white/10 p-3">
              {isBeforePixCancellationDeadline ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    <ActionForm action={cancelPixAttendance} successMessage="Desistência registrada: o valor virou saldo para outro racha.">
                      <input type="hidden" name="eventId" value={id} />
                      <input type="hidden" name="choice" value="balance" />
                      <button className="inline-flex min-h-10 items-center rounded-lg border border-emerald-200/25 bg-emerald-400/15 px-3 text-sm font-semibold text-emerald-100 hover:bg-emerald-400/25">Desistir e ficar com saldo</button>
                    </ActionForm>
                    <ActionForm action={cancelPixAttendance} successMessage="Pedido de reembolso enviado aos organizadores.">
                      <input type="hidden" name="eventId" value={id} />
                      <input type="hidden" name="choice" value="refund" />
                      <button className="inline-flex min-h-10 items-center rounded-lg border border-white/15 bg-white/5 px-3 text-sm font-semibold text-white/80 hover:bg-white/10">Pedir reembolso</button>
                    </ActionForm>
                    <ForfeitPixSpotButton eventId={id} action={cancelPixAttendance} />
                  </div>
                </>
              ) : (
                <ActionForm action={cancelPixAttendance} successMessage="Desistência registrada. Como o prazo passou, não há saldo nem reembolso: o valor fica no caixa do VPA.">
                  <input type="hidden" name="eventId" value={id} />
                  <input type="hidden" name="choice" value="balance" />
                  <button className="inline-flex min-h-10 items-center rounded-lg border border-amber-200/25 bg-amber-400/10 px-3 text-sm font-semibold text-amber-100 hover:bg-amber-400/20">Desistir do racha (prazo passou, sem saldo)</button>
                </ActionForm>
              )}
                  <p className="text-xs leading-relaxed text-white/55">
                    Quer passar sua vaga para outra pessoa? Fale com um organizador: a transferência só vale com a aprovação dele e é feita por ele no app.
                  </p>
                </div>
              </details>
            </>
          ) : (
            <CancelAttendanceButton
              eventId={id}
              action={setAttendance}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-white/12 px-3 text-sm font-bold text-white/85 hover:bg-white/20 disabled:opacity-50"
            />
          )}
        </div>
      ) : event.invite_only ? (
        <div className="space-y-2">
          <p className="rounded-xl border border-amber-300/25 bg-amber-400/10 px-4 py-4 text-sm text-amber-100">
            {reservePosition > 0
              ? `Você é o ${reservePosition}º da reserva. Se um classificado desistir, a vaga é oferecida na ordem da fila e o aviso aparece aqui.`
              : "Lista fechada: este racha é só para os classificados do ranking e a reserva."}
          </p>
          {reservePosition > 0 && (
            <ActionForm action={setAttendance} successMessage="Você saiu da reserva.">
              <input type="hidden" name="eventId" value={id} />
              <input type="hidden" name="status" value="declined" />
              <button className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-bold text-white/75 hover:bg-white/10">
                <X className="h-4 w-4" strokeWidth={2} />
                Sair da reserva
              </button>
            </ActionForm>
          )}
        </div>
      ) : atOpening( // antes da hora, o cronômetro acima já explica que o botão libera sozinho
        <div className="space-y-2">
          {batchSettersFull && (
            <p className="flex items-start gap-2 rounded-xl border border-cyan-300/25 bg-cyan-400/10 px-3.5 py-3 text-sm leading-relaxed text-cyan-100">
              <Volleyball className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" strokeWidth={2.25} />
              A cota de {lote1SetterLimit(eventCapacity)} levantadores do Lote 1 já foi preenchida e o lote lotou. Você pode entrar na fila de espera como jogador(a) normal ou esperar o Lote 2{secondBatchOpensLabel ? ` (${secondBatchOpensLabel})` : ""}, que tem vaga guardada para levantador.
            </p>
          )}
          {setterSlotsFull && (
            <p className="flex items-start gap-2 rounded-xl border border-cyan-300/25 bg-cyan-400/10 px-3.5 py-3 text-sm leading-relaxed text-cyan-100">
              <Volleyball className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" strokeWidth={2.25} />
              As {setterCapacity} vagas reservadas para levantadores já foram preenchidas. Você pode continuar e entrar como jogador comum (atacante) normalmente.
            </p>
          )}
          {onlyProtectedSpotsLeft && (
            <p className="flex items-start gap-2 rounded-xl border border-cyan-300/25 bg-cyan-400/10 px-3.5 py-3 text-sm leading-relaxed text-cyan-100">
              <Volleyball className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" strokeWidth={2.25} />
              {protectedSpotsMessage} Você pode entrar na fila de espera.
            </p>
          )}
          {queueLockedForMe && !setterSlotsFull && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-300/25 bg-amber-400/10 px-3.5 py-3 text-sm leading-relaxed text-amber-100">
              <AlarmClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" strokeWidth={2.25} />
              Essa vaga está reservada pra próxima pessoa da fila de interessados. Você só poderá pagar se ela recusar ou o prazo dela vencer.
            </p>
          )}
        {canPayWithBalance && <BalanceRachaPanel eventId={id} balance={myBalance} price={price} confirmed={false} action={payWithBalance} />}
        <div className="flex flex-col gap-2 [&_button]:w-full [&_button]:justify-center">
          {isPaymentExempt ? (
            <ActionForm action={joinAsExempt} successMessage="Você entrou na lista de confirmados (isento de pagamento).">
              <input type="hidden" name="eventId" value={id} />
              <button className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 font-bold text-white hover:bg-emerald-400">
                <Check className="h-4 w-4" strokeWidth={2.5} />
                Entrar na lista (isento)
              </button>
            </ActionForm>
          ) : event.pix_payment_enabled && event.price_per_player && (isFull || queueLockedForMe) && myStatus !== "interested" && !hasOpenReservation ? (
            // Lista cheia (ou a última vaga guardada para a fila): não há Pix
            // pra pagar, só dá pra entrar na fila de espera.
            <InterestButton
              eventId={id}
              price={Number(event.price_per_player)}
              isFull
              secondBatchOpensLabel={secondBatchOpensLabel}
              batchSettersFull={batchSettersFull}
              action={setAttendance}
            />
          ) : event.pix_payment_enabled && event.price_per_player ? (
            <PixReservationButton
              eventId={id}
              hasInterest={myStatus === "interested"}
              isFull={isFull}
              secondBatchOpensLabel={secondBatchOpensLabel}
              batchSettersFull={batchSettersFull}
              blockedReason={
                queueLockedForMe
                  ? "Essa vaga está reservada pra próxima pessoa da fila de interessados."
                  : null
              }
              action={joinInterest}
              activeReservation={hasOpenReservation}
              // Com a lista ainda fechada, o Pix não pode abrir sozinho na virada da hora.
              autoStart={autoStartPayment && registrationOpen}
              eventLabel={dateLabel}
            />
          ) : (
            <InterestButton
              eventId={id}
              price={event.price_per_player ? Number(event.price_per_player) : null}
              isFull={isFull}
              action={setAttendance}
            />
          )}
          <ActionForm action={setAttendance} successMessage="Você marcou que não vai.">
            <input type="hidden" name="eventId" value={id} />
            <input type="hidden" name="status" value="declined" />
            <button className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-bold text-white/75 hover:bg-white/10">
              <X className="h-4 w-4" strokeWidth={2} />
              Não vou
            </button>
          </ActionForm>
        </div>
        </div>
      )}

      {canRespond && canJoinNowOrSoon && !event.invite_only && !eventFinished && !eventCancelled && event.price_per_player && !event.pix_payment_enabled && myStatus !== "confirmed" && !isFull && atOpening(
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
          <p className="text-sm text-white/70">
            💰 Pagamento de <strong>R$ {Number(event.price_per_player).toFixed(2)}</strong> via Pix:{" "}
            <span className="font-medium text-white">{PIX_KEY}</span>
          </p>
          <CopyPixButton pixKey={PIX_KEY} className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-sm font-medium text-white hover:bg-white/10" />
        </div>
      )}

      {canRespond && profile.status === "approved" && !eventFinished && !eventCancelled && (!event.invite_only || myStatus === "confirmed") && (
        <CoinRachaOptions
          eventId={id}
          profileId={profile.id}
          canUseFreeRacha={
            Boolean(event.pix_payment_enabled) && Number(event.price_per_player) > 0 && canJoinNowOrSoon && !isPaymentExempt &&
            !(myStatus === "confirmed" && myPayment?.paid) && !hasOpenReservation
          }
          confirmed={myStatus === "confirmed"}
          blockedByFullList={myStatus !== "confirmed" && isFull && !myPendingOffer}
          opensAt={opensLaterAt}
        />
      )}

          </div>
        </div>
      </section>

      {myStatus === "confirmed" && !eventCancelled && (
        <HashDetails hash="minha-vaga" className="group scroll-mt-24">
          <VagaTicketSummary paid={myTicket.paid} position={myTicket.position} />
          <PaymentReceiptCard
            eventId={id}
            ticket={myTicket}
            confirmedAt={myAttendance?.confirmed_at ?? null}
            payment={myPayment ? { ...myPayment, amount: myPayment.amount != null ? Number(myPayment.amount) : null } : null}
            orderId={myPaidIntent?.provider_payment_id ?? myPaidIntent?.provider_order_id ?? null}
            usesSetterSpot={Boolean(myAttendance?.uses_setter_spot)}
            isSetter={amSetter}
          />
        </HashDetails>
      )}

      {profile.is_organizer && !eventFinished && !eventCancelled && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.035] px-3.5 py-2.5">
          <p className="min-w-0 flex-1 basis-40 text-xs leading-snug text-white/65">
            {isInProgress ? "Racha rolando." : listOpen ? "Quando a galera chegar, inicie o evento." : "Publique a lista (botão do foguete) antes de iniciar."}
          </p>
          {isInProgress ? (
            <FinishEventCelebration eventId={id} confirmedCount={confirmados.length} totalMatches={finishSummary?.totalMatches ?? 0} leaderNames={finishLeaders} action={finishEvent} />
          ) : listOpen ? (
            <ActionForm action={startEvent} successMessage="Racha iniciado!" className="shrink-0">
              <input type="hidden" name="eventId" value={id} />
              <button className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand-purple px-3 text-sm font-bold text-white hover:bg-brand-purple-dark">
                <PlayCircle className="h-4 w-4" strokeWidth={2} />
                Iniciar evento
              </button>
            </ActionForm>
          ) : null}
        </div>
      )}

      {specialWinners.length > 0 && <SpecialWinners winners={specialWinners} />}

      <nav aria-label="Áreas do racha" className="grid grid-cols-2 gap-2">
        <AreaLink href={`/racha/${id}/times`} icon={UsersRound} label="Times" tone="mz-amarelo" />
        <AreaLink href={`/racha/${id}/confrontos`} icon={Swords} label="Confrontos" tone="mz-coral" />
        {profile.is_organizer && <AreaLink href={`/racha/${id}/chamada`} icon={AlarmClock} label="Chamada: quem chegou no horário" wide />}
        {isInProgress && <AreaLink href={`/racha/${id}/resumo`} icon={Trophy} label="Jogos do dia" wide />}
      </nav>

      {eventFinished && (
        <NeonCard theme="gold" href={`/racha/${id}/resumo`} label="Como foi o racha" innerClassName="p-3.5">
          <span className="relative z-10 flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-300/20 text-amber-200"><Crown className="h-5 w-5" strokeWidth={2.25} /></span>
            <span className="min-w-0 flex-1">
              <strong className="block text-base font-black text-white">Como foi o racha</strong>
              <span className="mt-0.5 block text-xs leading-snug text-white/75">{event.is_pre_torneio || event.is_mini_torneio ? "Campeão, pódio" : "Time que mais venceu"}, destaque, placares e artes.</span>
            </span>
            <ArrowRight className="h-5 w-5 shrink-0 text-amber-200" strokeWidth={2.25} />
          </span>
        </NeonCard>
      )}

      {profile.is_organizer && pendingCount > 0 && (
        <details className="group rounded-2xl border border-amber-300/35 bg-amber-400/10">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-3.5 py-2 [&::-webkit-details-marker]:hidden">
            <Settings2 className="h-4 w-4 shrink-0 text-amber-200" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-black text-amber-50">Gestão</span>
              <span className="block text-xs text-amber-50/70">{pendingSummary}</span>
            </span>
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-300 px-1.5 text-xs font-black text-amber-950">{pendingCount}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-amber-100/60 transition group-open:rotate-180" />
          </summary>
          <div className="space-y-2 border-t border-amber-300/20 p-2">
      {profile.is_organizer && (refundRequests ?? []).length > 0 && (
        <section className="rounded-2xl border border-amber-300/25 bg-amber-400/10 p-4">
          <h2 className="text-sm font-black text-amber-100">Reembolsos Pix pendentes</h2>
          <div className="mt-3 space-y-2">
            {(refundRequests ?? []).map((request) => {
              const person = request.profiles as unknown as { full_name: string } | null;
              return <div key={request.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-black/10 px-3 py-2.5">
                <p className="text-sm text-white"><strong>{person?.full_name ?? "Jogador"}</strong> · R$ {Number(request.amount).toFixed(2)}</p>
                <ActionForm action={completePixRefund} successMessage="Reembolso registrado no caixa.">
                  <input type="hidden" name="intentId" value={request.id} />
                  <input type="hidden" name="eventId" value={id} />
                  <button className="inline-flex min-h-10 items-center rounded-lg bg-amber-300 px-3 text-sm font-bold text-amber-950 hover:bg-amber-200">Registrar reembolso enviado</button>
                </ActionForm>
              </div>;
            })}
          </div>
        </section>
      )}

      {profile.is_organizer && pendingExpiredPix.length > 0 && (
        <section className="rounded-2xl border border-amber-300/25 bg-amber-400/10 p-4">
          <h2 className="text-sm font-black text-amber-100">Pix vencidos sem confirmar</h2>
          <p className="mt-1 text-xs leading-relaxed text-amber-50/70">
            Essas pessoas geraram o Pix mas a cobrança venceu sem o pagamento ser reconhecido -- geralmente porque pagaram direto na chave Pix fixa, sem usar o código daquela cobrança. Confira seu extrato antes de confirmar.
          </p>
          <div className="mt-3 space-y-2">
            {pendingExpiredPix.map((attempt) => {
              const person = attempt.profiles as unknown as { full_name: string; avatar_url: string | null } | null;
              return (
                <div key={attempt.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-black/10 px-3 py-2.5">
                  <Avatar src={person?.avatar_url ?? null} name={person?.full_name ?? "?"} size="sm" />
                  <p className="min-w-0 flex-1 text-sm text-white">
                    <strong>{person?.full_name ?? "Jogador"}</strong> · R$ {Number(attempt.amount).toFixed(2)}
                  </p>
                  <ActionForm action={promoteToConfirmed} successMessage={`${person?.full_name ?? "Jogador"} confirmado!`}>
                    <input type="hidden" name="eventId" value={id} />
                    <input type="hidden" name="profileId" value={attempt.profile_id} />
                    <button className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-brand-purple px-3 text-sm font-bold text-white hover:bg-brand-purple-dark">
                      <Check className="h-3.5 w-3.5" strokeWidth={2} />
                      Já recebi, confirmar
                    </button>
                  </ActionForm>
                </div>
              );
            })}
          </div>
        </section>
      )}

          </div>
        </details>
      )}

      {profile.is_organizer && (
        <OrganizerListDock
          summary={`${confirmados.length} confirmados · ${interessados.length} interessados · ${listOpen ? "pública" : "privada"}`}
          peopleCount={addDirectOptions.length + reserveOptions.length + convidados.length}
          controls={
            <>
              {!eventFinished && !eventCancelled && (
                listOpen ? (
                  <ActionForm action={setOfficialListOpen} successMessage="Lista de confirmados escondida de novo.">
                    <input type="hidden" name="eventId" value={id} />
                    <input type="hidden" name="open" value="false" />
                    <button
                      type="submit"
                      aria-label="Esconder lista de confirmados"
                      title="Esconder lista de confirmados"
                      className="flex h-11 w-11 items-center justify-center rounded-full border border-white/12 bg-white/5 text-white/70 transition hover:bg-white/10 hover:text-white"
                    >
                      <Undo2 className="h-5 w-5" strokeWidth={2} />
                    </button>
                  </ActionForm>
                ) : (
                  <ActionForm action={setOfficialListOpen} successMessage="Lista de confirmados publicada!">
                    <input type="hidden" name="eventId" value={id} />
                    <input type="hidden" name="open" value="true" />
                    <button
                      type="submit"
                      aria-label="Publicar lista de confirmados"
                      title="Publicar lista de confirmados"
                      className="flex h-11 w-11 items-center justify-center rounded-full border border-indigo-300/25 bg-brand-navy text-white transition hover:bg-brand-navy-light"
                    >
                      <Rocket className="h-5 w-5" strokeWidth={2} />
                    </button>
                  </ActionForm>
                )
              )}
              {listOpen && (
                <ShareWhatsAppButton
                  text={shareText}
                  iconOnly
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-green-400/25 bg-green-500/15 text-green-300 transition hover:bg-green-500/25"
                />
              )}
              {listOpen && !eventCancelled && confirmados.length > 0 && (
                <ShareConfirmedListArtButton eventId={id} eventDate={event.date} compact />
              )}
            </>
          }
        >
          {!eventFinished && !eventCancelled && (
            <>
              <section className="rounded-xl border border-emerald-300/20 bg-emerald-400/[0.07] p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-emerald-100">Vagas garantidas</h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-emerald-100/60">Escolha as pessoas antes de abrir a lista. Elas já entram como confirmadas e só precisam concluir o Pix depois.{hasBatches && !lote2Open ? " As do Lote 2 não gastam as vagas do Lote 1." : ""}</p>
                  </div>
                  <span className="shrink-0 rounded-full border border-emerald-200/20 bg-emerald-300/10 px-2 py-1 text-xs font-bold text-emerald-100">{(lockedRows ?? []).length}/{eventCapacity}</span>
                </div>
                {hasBatches && (lockedRows ?? []).length > 0 && (
                  <p className="mt-2 text-xs font-semibold text-emerald-100/80">
                    {lockedInLote1} no Lote 1 · {lockedInLote2} no Lote 2
                    {!lote2Open && event.first_batch_spots != null ? ` · público tem ${Math.max(0, event.first_batch_spots - lockedInLote1)} no Lote 1` : ""}
                  </p>
                )}
                {guaranteedOptions.length > 0 && (
                  <ActionForm action={lockGuaranteedSpot} successMessage="Vaga garantida. A pessoa poderá pagar pelo próprio app.">
                    <input type="hidden" name="eventId" value={id} />
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <select name="profileId" required defaultValue="" className="min-h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-brand-navy px-3 text-sm text-white">
                        <option value="" disabled>Escolher pessoa</option>
                        {guaranteedOptions.map((person) => <option key={person.id} value={person.id}>{person.fullName}</option>)}
                      </select>
                      {hasBatches && !lote2Open && (
                        <select name="batch" defaultValue="1" aria-label="Lote da vaga garantida" className="min-h-10 rounded-lg border border-white/15 bg-brand-navy px-3 text-sm text-white">
                          <option value="1">Lote 1</option>
                          <option value="2">Lote 2</option>
                        </select>
                      )}
                      <input name="note" placeholder="Observação opcional" className="min-h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-brand-navy px-3 text-sm text-white placeholder:text-white/35" />
                      <button className="min-h-10 rounded-lg bg-emerald-500 px-3 text-sm font-bold text-white hover:bg-emerald-400">Garantir vaga</button>
                    </div>
                  </ActionForm>
                )}
                {(lockedRows ?? []).length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {(lockedRows ?? []).map((row) => {
                      const person = row.profiles as unknown as { full_name: string; avatar_url: string | null } | null;
                      return <li key={row.profile_id} className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/10 px-2.5 py-2">
                        <Avatar src={person?.avatar_url ?? null} name={person?.full_name ?? "Jogador"} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-white">{person?.full_name ?? "Jogador"}{hasBatches && <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${row.batch === 2 ? "bg-cyan-400/15 text-cyan-100" : "bg-white/10 text-white/60"}`}>Lote {row.batch === 2 ? 2 : 1}</span>}</p>
                          {row.note && <p className="truncate text-xs text-white/45">{row.note}</p>}
                        </div>
                        {hasBatches && !lote2Open && (
                          <ActionForm action={setGuaranteedSpotBatch} successMessage={row.batch === 2 ? "Vaga movida para o Lote 1." : "Vaga movida para o Lote 2."}>
                            <input type="hidden" name="eventId" value={id} /><input type="hidden" name="profileId" value={row.profile_id} /><input type="hidden" name="batch" value={row.batch === 2 ? "1" : "2"} />
                            <button className="min-h-9 rounded-lg border border-cyan-200/25 px-2.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-300/10">{row.batch === 2 ? "Mover p/ Lote 1" : "Mover p/ Lote 2"}</button>
                          </ActionForm>
                        )}
                        {!confirmedIds.has(row.profile_id) && (
                          <ActionForm action={promoteToConfirmed} successMessage={`${person?.full_name ?? "Jogador"} confirmado(a)!`}>
                            <input type="hidden" name="eventId" value={id} /><input type="hidden" name="profileId" value={row.profile_id} />
                            <button className="min-h-9 rounded-lg bg-emerald-500 px-2.5 text-xs font-bold text-white hover:bg-emerald-400">Confirmar</button>
                          </ActionForm>
                        )}
                        <ActionForm action={releaseGuaranteedSpot} successMessage="Vaga garantida liberada.">
                          <input type="hidden" name="eventId" value={id} /><input type="hidden" name="profileId" value={row.profile_id} />
                          <button className="min-h-9 rounded-lg border border-white/15 px-2.5 text-xs font-semibold text-white/70 hover:bg-white/10">Liberar</button>
                        </ActionForm>
                      </li>;
                    })}
                  </ul>
                )}
              </section>

              {event.is_pre_torneio && (
                <section className="rounded-xl border border-amber-300/20 bg-amber-400/[0.07] p-3.5">
                  <h3 className="font-semibold text-amber-100">Exceções de classificados</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-amber-100/60">Quem já garantiu vaga no Torneio VPA fica bloqueado deste pré-torneio. Use apenas para uma premiação autorizada, como o Vitor.</p>
                  {qualifiedOptions.length > 0 && (
                    <ActionForm action={grantPreTournamentException} successMessage="Exceção liberada para este pré-torneio.">
                      <input type="hidden" name="eventId" value={id} />
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <select name="profileId" required defaultValue="" className="min-h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-brand-navy px-3 text-sm text-white"><option value="" disabled>Escolher classificado</option>{qualifiedOptions.map((person) => <option key={person.id} value={person.id}>{person.fullName}</option>)}</select>
                        <input name="reason" defaultValue="Premiação autorizada" className="min-h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-brand-navy px-3 text-sm text-white" />
                        <button className="min-h-10 rounded-lg border border-amber-200/25 bg-amber-300/15 px-3 text-sm font-bold text-amber-100 hover:bg-amber-300/25">Liberar exceção</button>
                      </div>
                    </ActionForm>
                  )}
                  {(qualificationExceptions ?? []).length > 0 && <ul className="mt-3 space-y-2">{(qualificationExceptions ?? []).map((row) => {
                    const person = row.profiles as unknown as { full_name: string } | null;
                    return <li key={row.profile_id} className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/10 px-2.5 py-2"><p className="min-w-0 flex-1 truncate text-sm text-white"><strong>{person?.full_name ?? "Jogador"}</strong>{row.reason ? ` · ${row.reason}` : ""}</p><ActionForm action={revokePreTournamentException} successMessage="Exceção removida."><input type="hidden" name="eventId" value={id} /><input type="hidden" name="profileId" value={row.profile_id} /><button className="min-h-9 rounded-lg border border-white/15 px-2.5 text-xs font-semibold text-white/70 hover:bg-white/10">Remover</button></ActionForm></li>;
                  })}</ul>}
                </section>
              )}

              <AddDirectToConfirmedForm action={promoteToConfirmed} eventId={id} players={addDirectOptions} />
              <QuickInviteReserveForm action={inviteToEvent} eventId={id} people={reserveOptions} />
            </>
          )}

          {convidados.length > 0 && (
            <section className="rounded-xl border border-white/10 bg-white/[0.025] p-3.5">
              <h3 className="font-semibold text-white">Convidados chamados ({convidados.length})</h3>
              <p className="mt-0.5 text-xs text-white/40">Ainda não estão entre os confirmados.</p>
              <ul className="mt-3 grid gap-2">
                {convidados.map((g) => (
                  <li key={g.id} className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border border-white/10 px-3 py-2.5">
                    <Avatar src={g.avatar_url} name={g.full_name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-white">{g.full_name}</p>
                      {g.phone && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-white/40">
                          <Phone className="h-3 w-3" strokeWidth={2} />
                          {g.phone}
                        </p>
                      )}
                    </div>
                    {!eventFinished && !eventCancelled && (
                      <ActionForm action={promoteToConfirmed} successMessage={`${g.full_name} confirmado(a)!`}>
                        <input type="hidden" name="eventId" value={id} />
                        <input type="hidden" name="profileId" value={g.id} />
                        <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-brand-purple px-2.5 py-1.5 text-xs font-medium text-white hover:bg-brand-purple-dark">
                          <Check className="h-3 w-3" strokeWidth={2} />
                          Confirmar
                        </button>
                      </ActionForm>
                    )}
                    <EndGuestAccessButton profileId={g.id} fullName={g.full_name} action={endGuestAccess} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </OrganizerListDock>
      )}

      <RachaListTabs
        confirmedCount={confirmados.length}
        interestedCount={interessados.length}
        showConfirmed={canSeeConfirmados}
        confirmed={canSeeConfirmados ? (
        <section>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="font-semibold text-white">
              Confirmados ({confirmados.length})
              {!listOpen && profile.is_organizer && <span className="ml-2 text-xs font-normal text-white/40">(ainda privado)</span>}
            </h2>
            {profile.is_organizer && (
              <p className="text-xs text-white/50">
                <span className="font-semibold text-green-300">{paidConfirmedCount} pagos</span>
                {" · "}{confirmados.length - paidConfirmedCount} pendentes
              </p>
            )}
          </div>
          <ul className="mt-3 grid grid-cols-4 gap-x-1.5 gap-y-3 min-[420px]:grid-cols-5 sm:grid-cols-6">
            {confirmadosPorLote.map((a, index) => {
              const p = a.profiles as unknown as { full_name: string; avatar_url: string | null; avatar_frame: string | null; is_setter: boolean; status: string } | null;
              const overall = overallFor(a.profile_id);
              const hasPaid = paidProfileIds.has(a.profile_id);
              const paymentSource = paymentSourceByProfile.get(a.profile_id);
              const hasGuaranteedSpot = lockedProfileIds.has(a.profile_id);
              const isSetter = isSetterForEvent(a);
              const ratingDetails = ratingDetailsFor(a.profile_id);
              // É convidado de verdade (precisa de avaliação provisória) quem
              // tem status "guest" -- não quem ocupa a vaga protegida pra
              // novato. Um convidado que também é levantador ocupa a vaga
              // protegida de levantador em vez da de novato (uses_newcomer_spot
              // fica false pra ele), mas continua sendo convidado.
              const isGuest = p?.status === "guest";
              const hasProvisionalGuestRating = isGuest && ratingDetails.provisional;
              return (
                <Fragment key={a.profile_id}>
                {splitConfirmedByBatch && index === 0 && (
                  <li className="col-span-full flex items-center gap-2 pt-1">
                    <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-black text-white/80">Lote 1 · {lote1ListCount}</span>
                    <span className="text-[11px] text-white/40">entram nas vagas do Lote 1</span>
                  </li>
                )}
                {splitConfirmedByBatch && index === lote1ListCount && (
                  <li className="col-span-full flex items-center gap-2 pt-2">
                    <span className="rounded-full bg-cyan-400/15 px-2.5 py-1 text-[11px] font-black text-cyan-100">Lote 2 · {confirmadosPorLote.length - lote1ListCount}</span>
                    <span className="text-[11px] text-white/40">garantidos para o Lote 2, não gastam o Lote 1</span>
                  </li>
                )}
                <li className="min-w-0">
                <PhotoSheet
                  label={`${index + 1}º: ${p?.full_name ?? "jogador"}`}
                  face={
                    <>
                      <span className="relative">
                        <span className={`block rounded-full border-[3px] p-px ${profile.is_organizer ? (hasPaid ? "border-emerald-400" : "border-rose-500") : a.profile_id === profile.id ? "border-[#c6f432]" : "border-white/20"}`}>
                          <Avatar src={p?.avatar_url} name={p?.full_name ?? "?"} size="lg" frame={p?.avatar_frame} still />
                        </span>
                        {isSetter && <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#6d3bf0]" title="Levantador(a)"><Volleyball className="h-3.5 w-3.5" strokeWidth={2.5} /></span>}
                        {profile.is_organizer && !hasPaid ? (
                          <span className="absolute inset-x-0 -bottom-1.5 mx-auto w-max rounded-md bg-rose-600 px-1.5 text-[10px] font-black">Falta</span>
                        ) : isGuest ? (
                          <span className="absolute inset-x-0 -bottom-1.5 mx-auto w-max rounded-md bg-[#1b0b47] px-1.5 text-[10px] font-black">Convid.</span>
                        ) : null}
                      </span>
                      <span className="mt-1 max-w-full truncate text-[11px] font-extrabold">{a.profile_id === profile.id ? "Você" : (p?.full_name ?? "?").split(" ")[0]}</span>
                    </>
                  }
                >
                  <div className="flex min-w-0 items-start gap-2.5 pr-12">
                    <span className="w-5 shrink-0 pt-2 text-center text-xs font-semibold text-white/40">{index + 1}</span>
                    <Avatar src={p?.avatar_url} name={p?.full_name ?? "?"} size="sm" frame={p?.avatar_frame} />
                    <div className="min-w-0 flex-1 pt-0.5">
                      <p className={`break-words text-[15px] text-white ${isGuest ? "font-bold" : "font-semibold"}`}>{p?.full_name}{a.profile_id === profile.id && <span className="ml-1.5 text-xs font-bold text-purple-200">(você)</span>}</p>
                      {!profile.is_organizer && a.confirmed_at && (
                        <p className="mt-0.5 text-[11px] tabular-nums text-white/45">Confirmou {confirmedAtLabel(a.confirmed_at)}</p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {isGuest && (
                          <span className="inline-flex rounded-full border border-cyan-300/25 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-black tracking-wide text-cyan-200">
                            CONVIDADO
                          </span>
                        )}
                        {isSetter && <SetterBadge />}
                        {splitConfirmedByBatch && lote2ProfileIds.has(a.profile_id) && (
                          <span className="inline-flex rounded-full border border-cyan-300/25 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-black text-cyan-100">LOTE 2</span>
                        )}
                        {profile.is_organizer && (hasPaid ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                            <span className="h-2 w-2 rounded-full bg-emerald-400" />
                            {paymentSource === "balance" ? "Pago com saldo" : paymentSource === "coin" ? "Racha grátis" : paymentSource === "exempt" ? "Isento" : "Pago"}
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-black text-amber-200">
                            {hasGuaranteedSpot ? "Vaga garantida · falta pagar" : "Falta pagar"}
                          </span>
                        ))}
                        {hasProvisionalGuestRating && (
                          <span className="inline-flex rounded-full border border-amber-300/25 bg-amber-400/10 px-2 py-0.5 text-[10px] font-black tracking-wide text-amber-200">
                            NOTA PROVISÓRIA
                          </span>
                        )}
                      </div>
                    </div>
                    {overall !== null && (
                      <span className={`shrink-0 rounded-full border px-2 py-1 text-[11px] font-semibold ${hasProvisionalGuestRating ? "border-amber-300/20 bg-amber-400/10 text-amber-200" : "border-white/10 bg-white/5 text-white/55"}`}>
                        Nota {overall.toFixed(1)}
                      </span>
                    )}
                  </div>
                  {profile.is_organizer && isGuest && (
                    <GuestRatingEditor
                      eventId={id}
                      profileId={a.profile_id}
                      fullName={p?.full_name ?? "Convidado"}
                      initialRatings={ratingDetails.initialRatings}
                      provisional={ratingDetails.provisional}
                    />
                  )}
                  {profile.is_organizer && (
                    <div>
                      {a.confirmed_at && (
                        <p className="mt-2 border-t border-white/8 pt-2 text-[11px] tabular-nums text-white/50">Confirmou {confirmedAtLabel(a.confirmed_at)}</p>
                      )}
                  {profile.is_organizer && hasPaid && paymentSource === "pix" && !eventFinished && !eventCancelled && (
                    <div className="mt-1 rounded-lg border border-emerald-300/20 bg-emerald-400/5 p-2.5">
                      <p className="text-xs font-semibold text-emerald-200">Tirar {p?.full_name ?? "essa pessoa"} da lista</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-white/50">Pagou pelo Pix automático, por isso não some com o botão comum de remover -- use uma dessas opções pra manter o registro financeiro certo.</p>
                      <div className="mt-2 grid gap-2">
                        {isBeforePixCancellationDeadline ? (
                          <>
                            <ConfirmActionButton
                              action={organizerResolvePixAttendance}
                              fields={{ eventId: id, profileId: a.profile_id, choice: "balance" }}
                              confirmMessage={`Tirar ${p?.full_name ?? "essa pessoa"} da lista e guardar o valor como saldo?`}
                              successMessage="Removido(a) da lista: o valor virou saldo da pessoa."
                              className="min-h-9 w-full rounded-lg border border-emerald-300/20 bg-emerald-400/10 px-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-400/20"
                            >
                              Remover → vira saldo
                            </ConfirmActionButton>
                            <ConfirmActionButton
                              action={organizerResolvePixAttendance}
                              fields={{ eventId: id, profileId: a.profile_id, choice: "refund" }}
                              confirmMessage={`Tirar ${p?.full_name ?? "essa pessoa"} da lista e pedir o reembolso?`}
                              successMessage="Removido(a) da lista. Pedido de reembolso criado para os administradores."
                              className="min-h-9 w-full rounded-lg border border-white/15 bg-white/5 px-2 text-xs font-semibold text-white/80 hover:bg-white/10"
                            >
                              Remover → pedir reembolso
                            </ConfirmActionButton>
                          </>
                        ) : (
                          <ConfirmActionButton
                              action={organizerResolvePixAttendance}
                              fields={{ eventId: id, profileId: a.profile_id, choice: "late_cancel" }}
                              confirmMessage={`Tirar ${p?.full_name ?? "essa pessoa"} da lista? Sem saldo nem reembolso.`}
                              successMessage="Removido(a) da lista. O prazo já tinha passado, então não há saldo nem reembolso automático."
                              className="min-h-9 w-full rounded-lg border border-amber-300/25 bg-amber-400/10 px-2 text-xs font-semibold text-amber-100 hover:bg-amber-400/20"
                            >
                              Remover da lista (prazo já passou, sem saldo/reembolso)
                            </ConfirmActionButton>
                        )}
                        {transferCandidates.length > 0 && (
                          <ActionForm action={organizerTransferPixSpot} successMessage="Vaga transferida e registrada. O acerto entre as pessoas é feito fora do app." className="sm:col-span-2">
                            <input type="hidden" name="eventId" value={id} />
                            <input type="hidden" name="fromProfileId" value={a.profile_id} />
                            <div className="flex gap-2">
                              <select name="toProfileId" required defaultValue="" className="min-h-9 min-w-0 flex-1 rounded-lg border border-white/15 bg-brand-navy px-2 text-xs text-white">
                                <option value="" disabled>Transferir para interessado</option>
                                {transferCandidates.map((candidate) => {
                                  const candidateProfile = candidate.profiles as unknown as { full_name: string } | null;
                                  return <option key={candidate.profile_id} value={candidate.profile_id}>{candidateProfile?.full_name ?? "Jogador"}</option>;
                                })}
                              </select>
                              <button className="min-h-9 rounded-lg border border-purple-300/25 bg-purple-400/10 px-2 text-xs font-semibold text-purple-100 hover:bg-purple-400/20">Transferir</button>
                            </div>
                          </ActionForm>
                        )}
                      </div>
                    </div>
                  )}
                  {profile.is_organizer && !eventFinished && !eventCancelled && event.community === "court" && price > 0 && !["pix", "exempt", "coin"].includes(hasPaid ? paymentSource ?? "" : "") && (
                    <div className="mt-2">
                      <ConfirmActionButton
                        action={organizerRemoveWithBalance}
                        fields={{ eventId: id, profileId: a.profile_id }}
                        confirmMessage={hasPaid ? `Tirar ${p?.full_name ?? "essa pessoa"} da lista e guardar o valor como saldo?` : `${p?.full_name ?? "Essa pessoa"} está como "falta pagar". Confirme que o pagamento de R$ ${price.toFixed(2).replace(".", ",")} foi recebido: o valor vira saldo e a pessoa sai da lista.`}
                        successMessage="Removido(a) da lista: o valor virou saldo."
                        className="min-h-9 w-full rounded-lg border border-emerald-300/20 bg-emerald-400/10 px-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-400/20"
                      >
                        Remover → vira saldo
                      </ConfirmActionButton>
                    </div>
                  )}
                      <div className="grid grid-cols-2 gap-2 pb-0.5 pt-2">
                      {!eventFinished && !eventCancelled && (
                        <ActionForm
                          action={setEventSetterRole}
                          successMessage={isSetter ? `${p?.full_name ?? "Jogador"} não será levantador(a) neste racha.` : `${p?.full_name ?? "Jogador"} será levantador(a) neste racha.`}
                          className="min-w-0"
                        >
                          <input type="hidden" name="eventId" value={id} />
                          <input type="hidden" name="profileId" value={a.profile_id} />
                          <input type="hidden" name="isSetter" value={isSetter ? "false" : "true"} />
                          <button
                            type="submit"
                            aria-label={isSetter ? `Desmarcar ${p?.full_name ?? "jogador"} como levantador` : `Marcar ${p?.full_name ?? "jogador"} como levantador`}
                            title={isSetter ? "Desmarcar levantador neste racha" : "Marcar levantador neste racha"}
                            className={`flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition ${
                              isSetter
                                ? "border-purple-300/40 bg-purple-400/20 text-purple-100"
                                : "border-white/10 bg-white/5 text-white/55 hover:border-purple-300/30 hover:bg-purple-400/10 hover:text-purple-200"
                            }`}
                          >
                            <span>🏐</span>
                            <span>{isSetter ? "Tirar levant." : "Marcar levant."}</span>
                          </button>
                        </ActionForm>
                      )}
                      {!(hasPaid && paymentSource === "pix") && <ActionForm
                        action={setPaymentStatus}
                        successMessage={hasPaid ? `${p?.full_name ?? "Jogador"}: pagamento desmarcado.` : `${p?.full_name ?? "Jogador"}: pagamento confirmado!`}
                        className="min-w-0"
                      >
                        <input type="hidden" name="eventId" value={id} />
                        <input type="hidden" name="profileId" value={a.profile_id} />
                        <input type="hidden" name="paid" value={hasPaid ? "false" : "true"} />
                        <button
                          type="submit"
                          aria-label={hasPaid ? `Desmarcar pagamento de ${p?.full_name ?? "jogador"}` : `Marcar pagamento de ${p?.full_name ?? "jogador"}`}
                          title={hasPaid ? "Pago — clique para desmarcar" : "Pendente — clique para marcar como pago"}
                          className={`flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition ${
                            hasPaid
                              ? "border-green-400/40 bg-green-500/20 text-green-300 shadow-sm shadow-green-950/40"
                              : "border-white/10 bg-white/5 text-white/55 hover:border-green-400/30 hover:bg-green-500/10 hover:text-green-300"
                          }`}
                        >
                          <CircleDollarSign className="h-4 w-4" strokeWidth={hasPaid ? 2.5 : 2} />
                          <span>{hasPaid ? "Pago" : "Pendente"}</span>
                        </button>
                      </ActionForm>}
                      {!eventFinished && !eventCancelled && !(hasPaid && paymentSource === "pix") && (
                        <ActionForm action={demoteToInterested} successMessage="Voltou pra interessados." className="min-w-0">
                          <input type="hidden" name="eventId" value={id} />
                          <input type="hidden" name="profileId" value={a.profile_id} />
                          <button
                            type="submit"
                            aria-label="Voltar pra interessados"
                            title="Voltar pra interessados"
                            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2 text-xs font-medium text-white/60 hover:bg-white/10 hover:text-white"
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={2} />
                            <span>Interessados</span>
                          </button>
                        </ActionForm>
                      )}
                      {!(hasPaid && paymentSource === "pix") && <div className="min-w-0">
                        <RemoveAttendanceButton
                          eventId={id}
                          profileId={a.profile_id}
                          fullName={p?.full_name ?? "esse jogador"}
                          action={removeAttendance}
                          showMobileLabel
                        />
                      </div>}
                      </div>
                    </div>
                  )}
                </PhotoSheet>
                </li>
                </Fragment>
              );
            })}
            {!confirmados.length && <li className="col-span-full text-sm text-white/60">Ninguém confirmado ainda.</li>}
          </ul>
        </section>
        ) : null}
        interested={
      <section>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold text-white">Interessados ({interessados.length})</h2>
          {isFull && interessados.length > 0 && (
            <span className="rounded-full bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-200">
              Lista cheia · fila de espera
            </span>
          )}
        </div>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {interessados.map((a, index) => {
            const p = a.profiles as unknown as { full_name: string; avatar_url: string | null; avatar_frame: string | null; is_setter: boolean } | null;
            const overall = overallFor(a.profile_id);
            return (
              <li
                key={a.profile_id}
                className="flex min-w-0 items-center gap-2 rounded-lg border border-white/10 px-3 py-2.5"
              >
                {profile.is_organizer && pendingSpotOffer?.profile_id === a.profile_id ? (
                  <span
                    className="flex h-6 shrink-0 items-center gap-1 rounded-full bg-amber-400/20 px-2 text-[10px] font-bold uppercase tracking-wide text-amber-200"
                    title="Chame essa pessoa no grupo do zap -- ela tem até o prazo pra aceitar"
                  >
                    Chamar agora
                  </span>
                ) : isFull && (
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-[11px] font-bold text-amber-200"
                    title="Posição na fila de espera"
                  >
                    {index + 1}º
                  </span>
                )}
                <Avatar src={p?.avatar_url} name={p?.full_name ?? "?"} size="sm" />
                <span className="min-w-0 flex-1 break-words text-sm text-white">{p?.full_name}{a.profile_id === profile.id && <span className="ml-1.5 text-xs font-bold text-purple-200">(você)</span>}</span>
                {p?.is_setter && <SetterBadge />}
                {overall !== null && <span className="text-xs text-white/40">{overall.toFixed(1)}</span>}
                {profile.is_organizer && !eventFinished && !eventCancelled && (
                  <ActionForm action={promoteToConfirmed} successMessage={`${p?.full_name ?? "Jogador"} confirmado!`}>
                    <input type="hidden" name="eventId" value={id} />
                    <input type="hidden" name="profileId" value={a.profile_id} />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-lg bg-brand-purple px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-purple-dark"
                    >
                      <Check className="h-3 w-3" strokeWidth={2} />
                      Confirmar
                    </button>
                  </ActionForm>
                )}
                {profile.is_organizer && (
                  <RemoveAttendanceButton
                    eventId={id}
                    profileId={a.profile_id}
                    fullName={p?.full_name ?? "esse jogador"}
                    action={removeAttendance}
                  />
                )}
              </li>
            );
          })}
          {!interessados.length && <li className="text-sm text-white/60">Ninguém demonstrou interesse ainda.</li>}
        </ul>
      </section>
        }
      />

    </div>
  );
}

function SpecialWinners({ winners }: { winners: { name: string; place: number }[] }) {
  return (
    <section className="rounded-2xl border border-fuchsia-300/30 bg-fuchsia-400/10 px-3.5 py-3">
      <h2 className="flex items-center gap-2 text-sm font-black text-fuchsia-50"><Star className="h-4 w-4 text-fuchsia-200" /> Ganharam +5% no ranking</h2>
      {[1, 2].map((place) => {
        const names = winners.filter((winner) => winner.place === place).map((winner) => winner.name);
        return names.length ? (
          <p key={place} className="mt-1.5 text-xs leading-relaxed text-white/75"><strong className="text-white">{place}º lugar:</strong> {names.join(", ")}</p>
        ) : null;
      })}
      <p className="mt-1.5 text-[11px] text-white/45">Vale no ranking até o próximo racha.</p>
    </section>
  );
}

function AreaLink({ href, icon: Icon, label, wide = false, tone = "mz-azul" }: { href: string; icon: LucideIcon; label: string; wide?: boolean; tone?: string }) {
  return (
    <Link href={href} className={`mz-bloco ${tone} flex min-h-14 items-center justify-between gap-2 px-3.5 py-2 active:scale-[0.98] ${wide ? "col-span-2" : ""}`}>
      <span className="flex min-w-0 items-center gap-2"><Icon className="h-5 w-5 shrink-0" strokeWidth={2.25} /> <span className={`mz-titulo ${wide ? "text-lg" : "truncate text-xl"}`}>{label}</span></span>
      <ChevronRight className="h-4 w-4 shrink-0" strokeWidth={2.75} />
    </Link>
  );
}
