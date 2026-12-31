import Link from "@/components/AppLink";
import { CheckCircle2, ChevronRight, Clock, MapPin, Sparkles, Star, ThumbsUp, Trophy, Users, Zap } from "lucide-react";
import { InterestButton } from "./InterestButton";
import { ConfirmedCounter } from "./ConfirmedCounter";
import { BatchStatus } from "./BatchStatus";
import { OpensAtGate } from "./OpensAtGate";
import { RegistrationOpensNotice } from "./RegistrationOpensNotice";
import { joinMode, type JoinStatus } from "./RachaHowToJoin";
import { formatBatchOpening, isRegistrationOpen, waitingForSecondBatch } from "@/lib/registrationSchedule";
import { formatRegistrationOpening, rachaDayParts } from "@/lib/rachaDates";
import { LigaBadge } from "@/components/LigaBadge";

export type HomeRachaEvent = {
  id: string;
  date: string;
  time: string | null;
  location: string | null;
  team_size: number;
  status: string;
  official_list_open: boolean;
  price_per_player: string | number | null;
  pix_payment_enabled: boolean;
  max_players: number | null;
  is_pre_torneio: boolean;
  is_mini_torneio: boolean;
  special_rank_bonus?: boolean;
  registration_opens_at: string | null;
  first_batch_spots: number | null;
  second_batch_opens_at: string | null;
};

const PRIMARY_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-sm font-black text-[#4c1d95] shadow-lg shadow-black/20 hover:bg-purple-50";

/**
 * Card de um racha na tela de início. Os dois rachas marcados usam este mesmo
 * card: o dia aparece grande e claro, e o horário de abertura das inscrições é
 * só um aviso (sem contagem regressiva).
 */
export function HomeRachaCard({
  event,
  myStatus,
  paid,
  confirmedCount,
  setterConfirmedCount,
  canRespond,
  isPaymentExempt,
  isFull,
  isOrganizer,
  viewerIsSetter = false,
  highlighted = false,
  seasonOpener = false,
  action,
  pixAction,
}: {
  event: HomeRachaEvent;
  myStatus: string | undefined;
  paid: boolean;
  confirmedCount: number;
  setterConfirmedCount: number;
  canRespond: boolean;
  isPaymentExempt: boolean;
  isFull: boolean;
  isOrganizer: boolean;
  viewerIsSetter?: boolean;
  /** O próximo racha: no visual 2027, só ele tem o neon forte no Início. */
  highlighted?: boolean;
  /** O primeiro racha do ano ganha um selo. */
  seasonOpener?: boolean;
  action: (formData: FormData) => Promise<void> | void;
  pixAction?: (formData: FormData) => Promise<void> | void;
}) {
  const registrationOpen = isRegistrationOpen(event.registration_opens_at, event.official_list_open);
  const isInProgress = event.status === "in_progress";
  const preTorneio = event.is_pre_torneio;
  const day = rachaDayParts(event.date);
  const price = event.price_per_player ? Number(event.price_per_player) : null;
  const mode = joinMode({ price, pixAuto: event.pix_payment_enabled, exempt: isPaymentExempt });
  const status: JoinStatus = myStatus === "confirmed" || myStatus === "interested" || myStatus === "declined" ? myStatus : "none";
  const confirmUrl = `/racha/${event.id}/confirmar`;
  // Racha com Pix automático: esses botões já abrem o pagamento na tela da lista.
  const payUrl = `${confirmUrl}?pagar=1`;

  // Lote 1 encerrado e Lote 2 ainda fechado: o card avisa que o próximo é o Lote 2.
  const secondBatchLabel = registrationOpen ? waitingForSecondBatch(event, confirmedCount, setterConfirmedCount) : null;
  // Selo só quando há algo fora do normal; "inscrições abertas" o botão já diz.
  const phase = isInProgress
    ? { label: "Rolando agora", className: "bg-red-400/25 text-red-100", dot: "bg-red-300" }
    : registrationOpen && !secondBatchLabel && event.max_players != null && confirmedCount >= event.max_players
      ? { label: "Lista fechada", className: "bg-rose-400/25 text-rose-100", dot: "bg-rose-300" }
      : null;

  // A situação da pessoa em uma frase.
  const mustPay = mode !== "free" && !paid;
  const myLine: { text: string; dot: string } = !canRespond
    ? { text: "Você está acompanhando este racha.", dot: "bg-white/50" }
    : status === "confirmed"
      ? mustPay
        ? { text: "Sua vaga está reservada. Falta pagar.", dot: "bg-amber-300" }
        : { text: "Você está na lista.", dot: "bg-emerald-300" }
      : status === "interested"
        ? isFull
          ? { text: "Você está na fila de espera. Não pague agora.", dot: "bg-amber-300" }
          : { text: mode === "free" ? "Pedido enviado. A organização confirma." : "Você marcou interesse. Falta pagar.", dot: "bg-amber-300" }
        : status === "declined"
          ? { text: "Você marcou que não vai.", dot: "bg-white/50" }
          : isFull
            ? {
                text: !viewerIsSetter && event.max_players != null && confirmedCount < event.max_players && !secondBatchLabel
                  ? "A vaga que sobrou é só para levantador. Dá para entrar na fila."
                  : "A lista está cheia. Dá para entrar na fila.",
                dot: "bg-amber-300",
              }
            : { text: "Você ainda não está na lista.", dot: "bg-white/50" };
  const rachaUrl = `/racha/${event.id}`;
  const confirmedAndDone = canRespond && status === "confirmed" && !mustPay;

  // Inscrições abertas: antes da hora já vai pronto, e o OpensAtGate troca na tela sem recarregar.
  const openContent = (
    <>
      <ConfirmedCounter
        eventId={event.id}
        maxPlayers={event.max_players}
        firstBatchSpots={event.first_batch_spots}
        secondBatchOpensAt={event.second_batch_opens_at}
        opensAt={event.registration_opens_at}
        initialConfirmedCount={confirmedCount}
        initialSetterCount={setterConfirmedCount}
        compact
        showFullCapacity={isOrganizer}
        hideSetterSpots={!isOrganizer && !viewerIsSetter}
      />
      <BatchStatus brief eventId={event.id} maxPlayers={event.max_players} firstBatchSpots={event.first_batch_spots} secondBatchOpensAt={event.second_batch_opens_at} registrationOpensAt={event.registration_opens_at} confirmedCount={confirmedCount} setterCount={setterConfirmedCount} showNumbers={isOrganizer} />
      <p className="flex items-start gap-2 text-sm font-bold leading-snug text-white">
        <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${myLine.dot}`} />
        {myLine.text}
      </p>
      {confirmedAndDone ? (
        <Link href={rachaUrl} className={`${PRIMARY_BUTTON} w-full`}>
          <Zap className="h-4 w-4" strokeWidth={2.75} />
          Abrir racha
        </Link>
      ) : (
        <div className="grid grid-cols-[1fr_auto] gap-2">
          {!canRespond ? (
            <Link href={rachaUrl} className={PRIMARY_BUTTON}>
              <Users className="h-4 w-4" strokeWidth={2.25} />
              Acompanhar
            </Link>
          ) : status === "confirmed" ? (
            <Link href={mode === "pix" ? payUrl : confirmUrl} className={PRIMARY_BUTTON}>
              <ThumbsUp className="h-4 w-4" strokeWidth={2.5} />
              {mode === "pix" ? "Pagar o Pix da vaga" : "Ver como pagar"}
            </Link>
          ) : status === "interested" ? (
            <Link href={mode === "pix" && !isFull ? payUrl : confirmUrl} className={PRIMARY_BUTTON}>
              <ThumbsUp className="h-4 w-4" strokeWidth={2.5} />
              {/* No Pix automático, quem só está interessado ainda não pagou esta vaga, mesmo com um pagamento antigo de quando desistiu. */}
              {mode === "pix" && !isFull ? "Pagar o Pix da vaga" : mode === "manual" && !paid && !isFull ? "Ver como pagar" : "Ver minha vaga"}
            </Link>
          ) : isPaymentExempt ? (
            <Link href={confirmUrl} className={PRIMARY_BUTTON}>
              <CheckCircle2 className="h-4 w-4" strokeWidth={2.5} />
              Entrar na lista
            </Link>
          ) : (
            <InterestButton
              eventId={event.id}
              price={price}
              isFull={isFull}
              secondBatchOpensLabel={isFull && event.first_batch_spots != null && event.second_batch_opens_at ? formatBatchOpening(event.second_batch_opens_at) : null}
              pixPaymentEnabled={event.pix_payment_enabled}
              action={action}
              pixAction={pixAction}
              className={`${PRIMARY_BUTTON} w-full disabled:opacity-60`}
            />
          )}
          <Link href={rachaUrl} className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl bg-white/15 px-3.5 text-center text-sm font-bold text-white hover:bg-white/20">
            Ver racha
            <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
          </Link>
        </div>
      )}
    </>
  );

  return (
    <section className={`copa-frame rounded-3xl ${highlighted ? "copa-destaque" : ""} ${preTorneio ? "theme-gold" : event.is_mini_torneio ? "theme-liga" : ""}`} aria-label={`Racha de ${day.weekdayLong}, ${day.dayMonthLong}`}>
      <div className={`copa-hero ${preTorneio ? "theme-gold" : event.is_mini_torneio ? "theme-liga" : "theme-ranking"} copa-shine rounded-[22px]`}>
        <span aria-hidden className="copa-orb -left-10 -top-12 h-40 w-40 bg-fuchsia-400" />
        <span aria-hidden className="copa-orb copa-orb-slow -bottom-16 -right-10 h-44 w-44 bg-violet-500" />

        <div className="relative z-10 space-y-2.5 p-3.5">
          <Link href={rachaUrl} className="flex items-center gap-3">
            <div className="shrink-0 overflow-hidden rounded-2xl bg-white text-center text-[#3b1a7a] shadow-lg shadow-black/25">
              <p className="bg-fuchsia-500 px-3.5 py-0.5 text-[10px] font-black uppercase tracking-[0.16em] text-white">{day.monthShort}</p>
              <p className="px-3.5 pt-0.5 text-[32px] font-black leading-none">{day.day}</p>
              <p className="px-3.5 pb-1.5 text-[10px] font-black uppercase tracking-wide">{day.weekdayShort}</p>
            </div>
            <div className="min-w-0 flex-1">
              <p className="copa-title break-words text-[24px] font-black uppercase leading-none">{day.weekdayLong}</p>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] font-bold text-white">
                {event.time && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-purple-100" strokeWidth={2.5} />
                    {event.time.slice(0, 5)}
                  </span>
                )}
                {event.location && (
                  <span className="inline-flex items-start gap-1 font-medium text-purple-50">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-100" strokeWidth={2.5} />
                    <span className="break-words">{event.location}</span>
                  </span>
                )}
              </p>
            </div>
          </Link>

          {(phase || seasonOpener || preTorneio || event.is_mini_torneio || event.special_rank_bonus) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {phase && (
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wide ${phase.className}`}>
                  <span className={`h-1.5 w-1.5 animate-pulse rounded-full ${phase.dot}`} /> {phase.label}
                </span>
              )}
              {seasonOpener && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#c6f432] px-2 py-0.5 text-[11px] font-black text-[#17131f]">
                  <Sparkles className="h-3 w-3" strokeWidth={2.75} />
                  1º racha de {event.date.slice(0, 4)}
                </span>
              )}
              {event.special_rank_bonus && (
                <span className="inline-flex items-center gap-1 rounded-full bg-fuchsia-500/40 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-white">
                  <Star className="h-3 w-3" strokeWidth={2.75} />
                  Especial · +5% no ranking
                </span>
              )}
              {preTorneio && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/90 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-amber-950">
                  <Trophy className="h-3 w-3" strokeWidth={2.75} />
                  Pré-torneio
                </span>
              )}
              {event.is_mini_torneio && <LigaBadge />}
            </div>
          )}

          {!registrationOpen && event.registration_opens_at ? (
            <OpensAtGate
              at={event.registration_opens_at}
              before={
                <>
                  <RegistrationOpensNotice label={formatRegistrationOpening(event.registration_opens_at)} />
                  <Link href={rachaUrl} className="inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-xl bg-white/15 px-3 text-sm font-bold text-white hover:bg-white/20">
                    Ver racha
                    <ChevronRight className="h-4 w-4" strokeWidth={2.25} />
                  </Link>
                </>
              }
            >
              {openContent}
            </OpensAtGate>
          ) : (
            openContent
          )}
        </div>
      </div>
    </section>
  );
}
