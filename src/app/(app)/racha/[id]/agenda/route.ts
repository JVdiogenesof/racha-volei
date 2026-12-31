import { createClient } from "@/lib/supabase/server";
import { icsFile } from "@/lib/calendarLink";
import { calendarLocation } from "@/lib/places";

export const dynamic = "force-dynamic";

/** Arquivo de agenda (.ics) do racha: o iPhone abre direto na tela "Adicionar evento". */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const supabase = await createClient();
  const { data: event } = await supabase.from("events").select("id, date, time, location").eq("id", id).maybeSingle();
  if (!event?.time) return new Response("Racha sem horário definido", { status: 404 });
  return new Response(icsFile({ id: event.id, date: event.date, time: event.time, location: calendarLocation(event.location) }), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="racha-${event.date}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
