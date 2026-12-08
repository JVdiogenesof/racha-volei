import { notFound } from "next/navigation";
import { ClipboardCheck } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizer } from "@/lib/auth";
import { getPresentProfileIdsByEvent } from "@/lib/presence";
import { getCoinSettings } from "@/lib/coins";
import { PunctualList } from "@/components/PunctualList";
import { setPunctual, setArrivalTime } from "./actions";

type Person = { id: string; full_name: string; avatar_url: string | null; avatar_frame: string | null; status: string };

/** Chamada do racha: a organização marca quem chegou no horário. */
export default async function ChamadaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const organizer = await requireOrganizer("lists");
  const supabase = await createClient();
  const [{ data: event }, settings, { data: marked }] = await Promise.all([
    supabase.from("events").select("id, date, time").eq("id", id).maybeSingle(),
    getCoinSettings(supabase),
    supabase.from("event_punctual").select("profile_id, arrived_at, late").eq("event_id", id),
  ]);
  if (!event) notFound();
  // Mesma presença que paga as moedas do racha: lista ou times.
  const present = [...((await getPresentProfileIdsByEvent(supabase, [id])).get(id) ?? [])];
  const people = present.length
    ? ((await supabase.from("profiles").select("id, full_name, avatar_url, avatar_frame, status").in("id", present).in("status", ["approved", "guest"]).order("full_name")).data ?? []) as Person[]
    : [];
  const day = new Date(`${event.date}T12:00:00-03:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "America/Fortaleza" });

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <PageHeader eyebrow={day} title="Chamada" description={`Toque em quem chegou: o sistema guarda a hora. Até ${settings.punctual_grace_minutes} minutos depois do início${event.time ? ` (${String(event.time).slice(0, 5)})` : ""} conta como no horário e ganha ${settings.punctual_reward} moedas quando o racha é encerrado; depois disso é atraso e não ganha. Novatos entram na chamada, mas ainda não ganham moedas.`} icon={<ClipboardCheck className="h-5 w-5" />} backHref={`/racha/${id}/confirmar`} backLabel="Voltar para o racha" />
      {event.date < settings.missions_start ? (
        <p className="rounded-2xl border border-white/10 p-4 text-sm text-white/55">A chamada vale para rachas a partir de {settings.missions_start.split("-").reverse().join("/")}.</p>
      ) : (
        <PunctualList
          eventId={id}
          viewerId={organizer.id}
          players={people.map((person) => ({ id: person.id, name: person.full_name, avatar: person.avatar_url, frame: person.avatar_frame, newcomer: person.status === "guest" }))}
          initial={Object.fromEntries((marked ?? []).map((row) => [row.profile_id as string, { at: (row.arrived_at as string | null) ?? null, late: Boolean(row.late) }]))}
          action={setPunctual}
          adjustAction={setArrivalTime}
        />
      )}
    </div>
  );
}
