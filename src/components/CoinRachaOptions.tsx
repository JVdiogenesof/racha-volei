import Link from "@/components/AppLink";
import { createClient } from "@/lib/supabase/server";
import { COIN_PATH, countHeldFreeRachas, getCoinBalance, getCoinSettings } from "@/lib/coins";
import { activateBoost, cancelBoost, redeemFreeRacha } from "@/app/(app)/perfil/moedas/actions";
import { CoinRachaPanel } from "./CoinRachaPanel";
import { OpensAtGate } from "./OpensAtGate";
import { canSeeStore } from "@/lib/store";

/** Na tela do racha: entrar com racha grátis e ativar o bônus de ranking. */
export async function CoinRachaOptions({
  eventId,
  profileId,
  canUseFreeRacha,
  confirmed,
  blockedByFullList,
  opensAt = null,
}: {
  eventId: string;
  profileId: string;
  /** Racha com Pix, inscrição aberta, ainda sem pagamento e pessoa não isenta. */
  canUseFreeRacha: boolean;
  confirmed: boolean;
  /** Lista cheia e sem oferta de vaga para esta pessoa. */
  blockedByFullList: boolean;
  /** Inscrições ainda fechadas: o racha grátis só aparece nesta hora. */
  opensAt?: string | null;
}) {
  const supabase = await createClient();
  // Qualquer falha aqui só esconde o quadro das moedas: o resto da lista segue normal.
  const data = await Promise.all([
    getCoinSettings(supabase),
    getCoinBalance(supabase, profileId),
    countHeldFreeRachas(supabase, profileId),
    supabase.rpc("coin_next_ranking_event"),
    supabase.from("coin_entries").select("id").eq("profile_id", profileId).eq("event_id", eventId).eq("kind", "rank_boost").is("voided_at", null).limit(1),
  ]).catch(() => null);
  if (!data || data[1] === null) return null;

  const [settings, balance, held, { data: nextRows }, { data: boostRows }] = data;
  const next = (Array.isArray(nextRows) ? nextRows[0] : nextRows) as { id: string | null; special_rank_bonus?: boolean } | null | undefined;
  const boostActive = Boolean(boostRows?.length);
  const isNextRanking = next?.id === eventId;
  const showFree = canUseFreeRacha && (held > 0 || balance! >= settings.free_racha_cost);
  // Racha especial não aceita o bônus comprado: o 1º e o 2º lugar já ganham o dele.
  const showBoost = isNextRanking && (boostActive || (!next?.special_rank_bonus && balance! >= settings.boost_cost));
  if (!showFree && !showBoost) return null;

  const panel = (
    <div className="space-y-2">
      <CoinRachaPanel
        eventId={eventId}
        balance={balance!}
        freeOpensAt={showBoost ? opensAt : null}
        free={showFree ? { held, cost: settings.free_racha_cost, confirmed, blockedByFullList } : null}
        boost={showBoost ? { active: boostActive, cost: settings.boost_cost, percent: settings.boost_percent } : null}
        redeemAction={redeemFreeRacha}
        activateAction={activateBoost}
        cancelBoostAction={cancelBoost}
      />
      <Link href={COIN_PATH} className="block text-right text-[11px] font-semibold text-amber-200/80 hover:underline">
        {canSeeStore({ id: profileId }) ? "Abrir a Loja VPA" : "Ver minhas moedas"}
      </Link>
    </div>
  );
  return opensAt && !showBoost ? <OpensAtGate at={opensAt} eventId={eventId}>{panel}</OpensAtGate> : panel;
}
