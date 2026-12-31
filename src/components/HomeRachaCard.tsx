import Link from "@/components/AppLink";
import { CheckCircle2, ChevronRight, Sparkles, Star, ThumbsUp, Trophy, Users, Zap } from "lucide-react";
import { InterestButton } from "./InterestButton";
import { ConfirmedCounter } from "./ConfirmedCounter";
import { BatchStatus } from "./BatchStatus";
import { OpensAtGate } from "./OpensAtGate";
import { RegistrationOpensNotice } from "./RegistrationOpensNotice";
import { joinMode, type JoinStatus } from "./RachaHowToJoin";
import { formatBatchOpening, isRegistrationOpen, waitingForSecondBatch } from "@/lib/registrationSchedule";
import { formatRegistrationOpening, rachaDayParts } from "@/lib/rachaDates";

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

const PRIMARY_BUTTON = "mz-botao text-[15px]";
const SECOND_BUTTON = "mz-botao mz-botao-claro px-3.5 text-sm";
const TAG = "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black";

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
    ? { label: "Rolando agora" }
    : registrationOpen && !secondBatchLabel && event.max_players != null && confirmedCount >= event.max_players
      ? { label: "Lista fechada" }
      : null;

  // A situação da pessoa em uma frase.
  const mustPay = mode !== "free" && !paid;
  const myLine: { text: string } = !canRespond
    ? { text: "Você está acompanhando este racha." }
    : status === "confirmed"
      ? mustPay
        ? { text: "Sua vaga está reservada. Falta pagar." }
        : { text: "Você está na lista." }
      : status === "interested"
        ? isFull
          ? { text: "Você está na fila de espera. Não pague agora." }
          : { text: mode === "free" ? "Pedido enviado. A organização confirma." : "Você marcou interesse. Falta pagar." }
        : status === "declined"
          ? { text: "Você marcou que não vai." }
          : isFull
            ? {
                text: !viewerIsSetter && event.max_players != null && confirmedCount < event.max_players && !secondBatchLabel
                  ? "A vaga que sobrou é só para levantador. Dá para entrar na fila."
                  : "A lista está cheia. Dá para entrar na fila."
              }
            : { text: "Você ainda não está na lista." };
  const rachaUrl = `/racha/${event.id}`;
  const confirmedAndDone = canRespond && status === "confirmed" && !mustPay;

  // Cor do bloco: amarelo pede atenção (falta pagar ou fila), azul é lista sem vaga.
  const waiting = canRespond && ((status === "confirmed" && mustPay) || status === "interested");
  const tone = waiting ? "mz-amarelo" : status === "none" && isFull ? "mz-azul" : preTorneio ? "mz-amarelo" : "mz-lima";

  // Inscrições abertas: antes da hora já vai pronto, e o OpensAtGate troca na tela sem recarregar.
  const openContent = (
    <>
      <div className="mz-escuro space-y-2 rounded-2xl p-3">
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
      </div>
      <p className="flex items-start gap-2 text-[15px] font-extrabold leading-snug">{myLine.text}</p>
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
          <Link href={rachaUrl} className={SECOND_BUTTON}>
            Ver racha
            <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
          </Link>
        </div>
      )}
    </>
  );

  return (
    <section className={`mz-bloco ${tone} ${highlighted ? "shadow-xl shadow-black/30" : ""}`} aria-label={`Racha de ${day.weekdayLong}, ${day.dayMonthLong}`}>
      <div className="space-y-2.5 p-3.5">
        {(phase || seasonOpener || preTorneio || event.is_mini_torneio || event.special_rank_bonus) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {phase && <span className={`${TAG} mz-escuro`}>{phase.label}</span>}
            {seasonOpener && (
              <span className={`${TAG} bg-[#1b0b47] text-[#c6f432]`}>
                <Sparkles className="h-3 w-3" strokeWidth={2.75} />
                1º racha de {event.date.slice(0, 4)}
              </span>
            )}
            {event.special_rank_bonus && (
              <span className={`${TAG} mz-roxo`}>
                <Star className="h-3 w-3" strokeWidth={2.75} />
                Especial · +5% no ranking
              </span>
            )}
            {preTorneio && (
              <span className={`${TAG} mz-escuro`}>
                <Trophy className="h-3 w-3" strokeWidth={2.75} />
                Pré-torneio
              </span>
            )}
            {event.is_mini_torneio && <span className={`${TAG} mz-roxo`}>Liga VPA</span>}
          </div>
        )}

        <Link href={rachaUrl} className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="mz-titulo break-words text-[clamp(2.1rem,11vw,3.4rem)]">{day.weekdayLong}</p>
            {event.time && <p className="mz-titulo text-[26px]">{event.time.slice(0, 5).replace(":00", "h").replace(":", "h")}</p>}
            {event.location && <p className="mt-0.5 break-words text-sm font-bold">{event.location}</p>}
          </div>
          <div className="shrink-0 text-center">
            <p className="mz-titulo text-[clamp(4rem,22vw,6.5rem)] leading-[1.05]">{day.day}</p>
            <p className="mz-titulo -mt-1 text-lg">{day.monthShort}</p>
          </div>
        </Link>

        {!registrationOpen && event.registration_opens_at ? (
          <OpensAtGate
            at={event.registration_opens_at}
            before={
              <>
                <div className="mz-escuro rounded-2xl">
                  <RegistrationOpensNotice label={formatRegistrationOpening(event.registration_opens_at)} />
                </div>
                <Link href={rachaUrl} className={`${PRIMARY_BUTTON} w-full`}>
                  Ver o racha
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
    </section>
  );
}
