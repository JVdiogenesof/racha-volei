import type { SupabaseClient } from "@supabase/supabase-js";

type Contact = { id: string; phone: string | null; birthdate: string | null };

/**
 * Telefone e nascimento de outras pessoas: o banco só entrega para a
 * organização, pela função organizer_contacts (a tabela profiles não mostra
 * essas duas colunas direto).
 */
export async function getContacts(supabase: SupabaseClient, ids: string[]) {
  if (!ids.length) return new Map<string, Contact>();
  const { data, error } = await supabase.rpc("organizer_contacts", { p_ids: [...new Set(ids)] });
  if (error) throw new Error(error.message);
  return new Map(((data ?? []) as Contact[]).map((row) => [row.id, row]));
}

export async function withContacts<T extends { id: string }>(supabase: SupabaseClient, people: T[]) {
  const contacts = await getContacts(supabase, people.map((person) => person.id));
  return people.map((person) => ({ ...person, phone: contacts.get(person.id)?.phone ?? null, birthdate: contacts.get(person.id)?.birthdate ?? null }));
}
