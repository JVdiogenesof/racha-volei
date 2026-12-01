import "server-only";
import { after } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import type { AchievementTier, AchievementTrack } from "./achievements";

const PAID_TIERS: ReadonlySet<AchievementTier> = new Set<AchievementTier>(["gold", "platinum", "diamond", "ruby", "legend"]);

/**
 * Credita as moedas das conquistas do Ouro para cima. Quem calcula as conquistas
 * é o app, então só o servidor (chave de serviço) pode pedir o crédito; o banco
 * ignora o que já existia no lançamento e o que já foi pago.
 */
export function payAchievementCoins(profile: { id: string; status: string }, tracks: AchievementTrack[]) {
  if (profile.status !== "approved") return;
  const levels = tracks
    // Maestro vem do cadastro (ser levantador), não é conquista jogada.
    .filter((track) => track.id !== "maestro")
    .flatMap((track) => track.levels.filter((level) => level.unlocked && PAID_TIERS.has(level.tier)).map((level) => level.id));
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!levels.length || !key) return;
  after(async () => {
    const supabase = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { autoRefreshToken: false, persistSession: false } });
    const { error } = await supabase.rpc("coin_award_achievements", { p_profile: profile.id, p_levels: levels });
    if (error) console.error("moedas das conquistas:", error.message);
  });
}
