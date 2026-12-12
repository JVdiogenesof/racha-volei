import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllIn } from "@/lib/fetchAll";

/**
 * Presença de verdade, pra ranking/histórico: só conta quem estava
 * confirmado (ou já tinha entrado num time -- cobre substituição de última
 * hora feita direto no time, sem passar pela confirmação) num racha que já
 * foi encerrado pelo organizador. Alguém que confirma e depois sai antes do
 * racha nunca chega a contar, e ninguém conta presença num racha que ainda
 * nem aconteceu.
 */
export function getPresentProfileIdsByEvent(
  supabase: SupabaseClient,
  finishedEventIds: string[],
): Promise<Map<string, Set<string>>> {
  // Ranking, temporada e faltas pedem a mesma lista na mesma tela: vai ao banco uma vez.
  return loadPresence(supabase, [...finishedEventIds].sort().join(","));
}

type EventTeamsGeneration = {
  id: string;
  event_id: string;
  teams: { id: string; team_members: { id: string; profile_id: string }[] }[];
};

/**
 * Todas as gerações de times dos rachas pedidos, já com os times e quem está em
 * cada um: uma ida ao banco em vez de três seguidas (gerações → times →
 * jogadores). Mais recente primeiro dentro de cada racha.
 */
const loadEventTeams = cache(async (supabase: SupabaseClient, key: string) => {
  const eventIds = key ? key.split(",") : [];
  if (!eventIds.length) return { data: [] as EventTeamsGeneration[], error: null };
  return fetchAllIn<EventTeamsGeneration>(eventIds, (ids, from, to) =>
    supabase
      .from("team_generations")
      .select("id, event_id, teams(id, team_members(id, profile_id))")
      .in("event_id", ids)
      .order("generated_at", { ascending: false })
      .order("id")
      .range(from, to) as unknown as PromiseLike<{ data: EventTeamsGeneration[] | null; error: { message: string } | null }>);
});

const byMemberId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Quem jogou em cada time dos rachas pedidos (todas as gerações, não só a
 * última). Times que não vierem por aqui são buscados direto, como antes.
 */
export async function getProfileIdsByTeam(
  supabase: SupabaseClient,
  eventIds: string[],
): Promise<{ byTeam: Map<string, string[]>; fill: (teamIds: string[]) => Promise<{ message: string } | null> }> {
  const { data, error } = await loadEventTeams(supabase, [...eventIds].sort().join(","));
  const byTeam = new Map<string, string[]>();
  if (!error) {
    for (const generation of data ?? []) {
      for (const team of generation.teams ?? []) {
        byTeam.set(team.id, [...(team.team_members ?? [])].sort(byMemberId).map((member) => member.profile_id));
      }
    }
  }
  const fill = async (teamIds: string[]) => {
    const missing = [...new Set(teamIds)].filter((id) => !byTeam.has(id));
    if (!missing.length) return null;
    const { data: memberRows, error: memberError } = await fetchAllIn(missing, (ids, from, to) =>
      supabase.from("team_members").select("team_id, profile_id").in("team_id", ids).order("id").range(from, to));
    if (memberError) return memberError;
    for (const member of memberRows ?? []) {
      const list = byTeam.get(member.team_id) ?? [];
      list.push(member.profile_id);
      byTeam.set(member.team_id, list);
    }
    return null;
  };
  return { byTeam, fill };
}

const loadPresence = cache(async (supabase: SupabaseClient, key: string): Promise<Map<string, Set<string>>> => {
  const finishedEventIds = key ? key.split(",") : [];
  const present = new Map<string, Set<string>>();
  if (!finishedEventIds.length) return present;

  const addPresent = (eventId: string, profileId: string) => {
    if (!present.has(eventId)) present.set(eventId, new Set());
    present.get(eventId)!.add(profileId);
  };

  const [{ data: attendanceRows }, { data: generations, error: generationsError }] = await Promise.all([
    fetchAllIn(finishedEventIds, (ids, from, to) =>
      supabase.from("attendance").select("event_id, profile_id").eq("status", "confirmed").in("event_id", ids).order("id").range(from, to)),
    loadEventTeams(supabase, key),
  ]);

  for (const a of attendanceRows ?? []) addPresent(a.event_id, a.profile_id);
  if (generationsError) return present;

  // Só a geração mais recente de cada racha conta -- times regenerados
  // depois substituem os anteriores, igual em todo o resto do site.
  const latestByEvent = new Map<string, EventTeamsGeneration>();
  for (const g of generations ?? []) {
    if (!latestByEvent.has(g.event_id)) latestByEvent.set(g.event_id, g);
  }
  for (const [eventId, generation] of latestByEvent) {
    for (const team of generation.teams ?? []) {
      for (const member of team.team_members ?? []) addPresent(eventId, member.profile_id);
    }
  }

  return present;
});
