import type { SupabaseClient } from "@supabase/supabase-js";

export type EventPlayer = { profileId: string; fullName: string; avatarUrl: string | null };

type Person = { full_name: string; avatar_url: string | null } | null;

/** Quem jogou o racha: confirmados e quem está nos times da última geração (mesma regra do ranking). */
export async function getEventPlayers(supabase: SupabaseClient, eventId: string): Promise<EventPlayer[]> {
  const [{ data: confirmed }, { data: generation }] = await Promise.all([
    supabase.from("attendance").select("profile_id, profiles(full_name, avatar_url)").eq("event_id", eventId).eq("status", "confirmed"),
    supabase
      .from("team_generations")
      .select("teams(team_members(profile_id, profiles(full_name, avatar_url)))")
      .eq("event_id", eventId)
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const teams = (generation?.teams ?? []) as unknown as { team_members: { profile_id: string; profiles: unknown }[] }[];
  const players = new Map<string, EventPlayer>();
  for (const row of [...(confirmed ?? []), ...teams.flatMap((team) => team.team_members)]) {
    const person = row.profiles as unknown as Person;
    players.set(row.profile_id, { profileId: row.profile_id, fullName: person?.full_name ?? "Jogador", avatarUrl: person?.avatar_url ?? null });
  }
  return [...players.values()].sort((a, b) => a.fullName.localeCompare(b.fullName, "pt-BR"));
}
