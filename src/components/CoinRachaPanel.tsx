import { Gift, TrendingUp } from "lucide-react";
import { ConfirmActionButton } from "./ConfirmActionButton";

type Action = (formData: FormData) => Promise<string | void>;

const button = "inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-black disabled:opacity-60 sm:w-auto";

/** Quadro das moedas dentro da lista do racha. */
export function CoinRachaPanel({
  eventId,
  balance,
  specialRacha = false,
  free,
  boost,
  redeemAction,
  activateAction,
  cancelBoostAction,
}: {
  eventId: string;
  balance: number;
  /** Racha especial: avisa que o bônus comprado não soma com o do 1º e 2º lugar. */
  specialRacha?: boolean;
  free: { held: number; cost: number; confirmed: boolean; blockedByFullList: boolean } | null;
  boost: { active: boolean; cost: number; percent: number } | null;
  redeemAction: Action;
  activateAction: Action;
  cancelBoostAction: Action;
}) {
  return (
    <section aria-label="Moedas VPA neste racha" className="rounded-2xl border border-amber-300/35 bg-gradient-to-br from-[#3a2285]/80 to-[#160b3a] p-3">
      <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.12em] text-amber-200">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/moeda-vpa-icone.png" alt="" width={24} height={24} className="h-6 w-6" />
        Moedas VPA · saldo {balance}
      </p>

      {free && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl bg-black/25 p-3">
          <Gift className="h-5 w-5 shrink-0 text-emerald-300" />
          <p className="min-w-0 flex-1 basis-40 text-sm font-bold leading-snug text-white">
            {free.held > 0 ? `Você tem ${free.held} racha${free.held > 1 ? "s" : ""} grátis guardado${free.held > 1 ? "s" : ""}` : "Você já pode entrar de graça"}
            {free.blockedByFullList && <span className="block text-xs font-semibold text-white/60">A lista está cheia. Dá para usar se abrir uma vaga.</span>}
          </p>
          {!free.blockedByFullList && (
            <ConfirmActionButton
              action={redeemAction}
              fields={{ eventId }}
              confirmMessage={`${free.held > 0 ? "Usar seu racha grátis" : `Usar ${free.cost} moedas num racha grátis`}${free.confirmed ? " para pagar sua vaga" : " e confirmar sua vaga"} neste racha?`}
              successMessage="Racha grátis usado! Você está confirmado(a)."
              className={`${button} bg-emerald-400 text-emerald-950`}
            >
              {free.held > 0 ? (free.confirmed ? "Pagar com racha grátis" : "Entrar com racha grátis") : `${free.confirmed ? "Pagar" : "Entrar"} grátis (${free.cost} moedas)`}
            </ConfirmActionButton>
          )}
        </div>
      )}

      {boost && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-black/25 p-3">
          <TrendingUp className="h-5 w-5 shrink-0 text-fuchsia-300" />
          <p className="min-w-0 flex-1 basis-40 text-sm font-bold leading-snug text-white">
            {boost.active ? `Bônus de +${boost.percent}% ativado` : `Bônus de +${boost.percent}% no ranking`}
            <span className="block text-xs font-semibold text-white/60">
              {boost.active ? "Vale se você jogar este racha." : "Só vale se você jogar; se não for, as moedas voltam."}
              {specialRacha && " Neste racha especial, o 1º e o 2º já ganham 5%, e os bônus não somam."}
            </span>
          </p>
          {boost.active ? (
            <ConfirmActionButton action={cancelBoostAction} fields={{ eventId }} confirmMessage="Cancelar o bônus e receber as moedas de volta?" successMessage="Bônus cancelado." className={`${button} border border-white/20 text-white/80`}>
              Cancelar bônus
            </ConfirmActionButton>
          ) : (
            <ConfirmActionButton action={activateAction} fields={{}} confirmMessage={`Usar ${boost.cost} moedas e ativar o bônus para este racha?`} successMessage="Bônus ativado!" className={`${button} bg-fuchsia-400 text-fuchsia-950`}>
              Ativar ({boost.cost} moedas)
            </ConfirmActionButton>
          )}
        </div>
      )}
    </section>
  );
}
