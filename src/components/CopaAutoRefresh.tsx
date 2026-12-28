"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { copaSignature } from "@/lib/copaSignature";

/**
 * Placar ao vivo: confere direto no banco a cada poucos segundos, com a tela
 * visível, e só recarrega a página quando algo mudou. Antes cada celular pedia
 * a página inteira ao servidor a cada 8 segundos, mudando ou não.
 */
export function CopaAutoRefresh({ cupId, shown, seconds = 8 }: { cupId: string; shown: string; seconds?: number }) {
  const router = useRouter();
  const current = useRef(shown);
  useEffect(() => {
    current.current = shown;
  }, [shown]);

  useEffect(() => {
    let stopped = false;
    let loading = false;
    const check = async () => {
      if (loading || document.visibilityState !== "visible") return;
      loading = true;
      try {
        const { createClient } = await import("@/lib/supabase/client");
        const supabase = createClient();
        const [matches, checkins, members] = await Promise.all([
          supabase.from("cup_matches").select("id, team_a_id, team_b_id, score_a, score_b, scheduled_at").eq("cup_id", cupId),
          supabase.from("cup_checkins").select("profile_id").eq("cup_id", cupId),
          supabase.from("cup_team_members").select("profile_id").eq("cup_id", cupId).not("revealed_at", "is", null),
        ]);
        if (stopped || matches.error || checkins.error || members.error) return;
        const latest = copaSignature({ matches: matches.data, checkins: checkins.data, members: members.data });
        if (latest !== current.current) router.refresh();
      } catch {
        // Sinal ruim: tenta de novo na próxima conferência.
      } finally {
        loading = false;
      }
    };
    const id = window.setInterval(check, seconds * 1000);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [cupId, router, seconds]);
  return null;
}
