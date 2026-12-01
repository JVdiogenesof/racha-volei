/**
 * Missões das Moedas VPA. Quem paga é o banco
 * (supabase/migrations/20261201060000_missoes_moedas.sql); aqui só se mostra o andamento.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CoinSettings } from "./coins";
import { fetchAll } from "./fetchAll";
import { getPresentProfileIdsByEvent } from "./presence";
import { todayStringInFortaleza } from "./today";

export type MissionStatus = {
  /** "dezembro" */
  monthName: string;
  /** Rachas jogados neste mês que contam para a missão. */
  monthPlayed: number;
  monthDone: boolean;
  /** Fins de semana completos já pagos neste mês. */
  weekends: number;
  profileDone: boolean;
  /** O que falta para o perfil ficar completo. */
  profileMissing: { label: string; href: string }[];
};

type ProfileFields = { id: string; avatar_url: string | null; phone: string | null; birthdate: string | null };

export async function getMissionStatus(supabase: SupabaseClient, profile: ProfileFields, settings: CoinSettings): Promise<MissionStatus> {
  const month = todayStringInFortaleza().slice(0, 7);
  const [year, number] = month.split("-").map(Number);
  const nextMonth = number === 12 ? `${year + 1}-01-01` : `${year}-${String(number + 1).padStart(2, "0")}-01`;
  const from = settings.missions_start > `${month}-01` ? settings.missions_start : `${month}-01`;

  const [{ data: events }, { data: entries }, { count: ratings }] = await Promise.all([
    supabase.from("events").select("id").eq("community", "court").eq("status", "finished").gte("date", from).lt("date", nextMonth),
    fetchAll((start, end) =>
      supabase.from("coin_entries").select("kind, ref").eq("profile_id", profile.id).in("kind", ["mission_weekend", "profile_complete"]).is("voided_at", null).order("id").range(start, end)),
    supabase.from("self_ratings").select("id", { count: "exact", head: true }).eq("profile_id", profile.id),
  ]);
  const present = await getPresentProfileIdsByEvent(supabase, (events ?? []).map((event) => event.id as string));
  const monthPlayed = [...present.values()].filter((ids) => ids.has(profile.id)).length;

  const profileMissing = [
    ...(profile.avatar_url ? [] : [{ label: "foto", href: "/perfil/visual" }]),
    ...(profile.phone && profile.birthdate ? [] : [{ label: "telefone e nascimento", href: "/perfil/dados" }]),
    ...((ratings ?? 0) >= 6 ? [] : [{ label: "autoavaliação", href: "/perfil/autoavaliacao" }]),
  ];

  return {
    monthName: new Date(`${month}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", timeZone: "America/Fortaleza" }),
    monthPlayed,
    monthDone: monthPlayed >= settings.month_goal,
    weekends: (entries ?? []).filter((row) => row.kind === "mission_weekend" && String(row.ref).startsWith(`weekend:${month}`)).length,
    profileDone: (entries ?? []).some((row) => row.kind === "profile_complete") || profileMissing.length === 0,
    profileMissing,
  };
}
