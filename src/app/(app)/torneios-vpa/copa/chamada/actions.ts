"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizer } from "@/lib/auth";
import { COPA_PATH } from "@/lib/copaVpa";

export type ArrivalResult = { ok: true } | { ok: false; error: string };

/** Marca ou desmarca a chegada de um jogador. Devolve objeto para o erro aparecer em produção. */
export async function setCupArrival(cupId: string, profileId: string, arrived: boolean): Promise<ArrivalResult> {
  await requireOrganizer();
  if (!cupId || !profileId) return { ok: false, error: "Jogador não informado." };
  const supabase = await createClient();
  const { error } = arrived
    ? await supabase
        .from("cup_checkins")
        .upsert({ cup_id: cupId, profile_id: profileId }, { onConflict: "cup_id,profile_id", ignoreDuplicates: true })
    : await supabase.from("cup_checkins").delete().eq("cup_id", cupId).eq("profile_id", profileId);
  if (error) {
    console.error("[copa-chamada]", error.message);
    return { ok: false, error: "Não foi possível salvar a chamada. Tente de novo." };
  }
  revalidatePath(`${COPA_PATH}/jogos`);
  return { ok: true };
}
