import "server-only";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { getActiveCommunity } from "@/lib/community";
import { setterSpotsFor } from "@/lib/rachaSpots";
import { batchPhase, isRegistrationOpen, lote1SetterHold } from "@/lib/registrationSchedule";
import { todayStringInFortaleza } from "@/lib/today";

export const dynamic = "force-dynamic";

/** O widget da tela de início mostra no máximo os rachas da semana. */
const LIMIT = 3;

type Situation = "em_breve" | "aberta" | "lote1_cheio" | "so_levantador" | "completa" | "classificados" | "rolando";

type EventRow = {
  id: string;
  date: string;
  time: string | null;
  status: string;
  official_list_open: boolean;
  registration_opens_at: string | null;
  second_batch_opens_at: string | null;
  invite_only: boolean;
};

type SpotCounts = {
  confirmed_total: number;
  confirmed_setters: number;
  reserved_total: number;
  reserved_setters: number;
  capacity: number;
  first_batch_spots: number | null;
};

/** Mesmas regras do card do Início, vistas por quem não é organizador. */
function situationOf(event: EventRow, spots: SpotCounts): Situation {
  if (event.status === "in_progress") return "rolando";
  if (event.invite_only) return "classificados";
  if (!isRegistrationOpen(event.registration_opens_at, event.official_list_open)) return "em_breve";
  // Vaga com Pix em andamento já está segura.
  const taken = spots.confirmed_total + spots.reserved_total;
  const setters = spots.confirmed_setters + spots.reserved_setters;
  if (taken >= spots.capacity) return "completa";
  if (spots.first_batch_spots != null && event.second_batch_opens_at) {
    const phase = batchPhase(
      event.second_batch_opens_at,
      Math.min(spots.first_batch_spots, spots.capacity),
      taken,
      undefined,
      null,
      lote1SetterHold(spots.capacity, setters),
    );
    if (phase === "first_full") return "lote1_cheio";
    if (phase === "first_open") return "aberta";
  }
  return taken + Math.max(0, setterSpotsFor(spots.capacity) - setters) >= spots.capacity ? "so_levantador" : "aberta";
}

/**
 * Público, sem login: alimenta o widget da tela de início do celular.
 * Devolve só data, horário, abertura da lista, situação e número de
 * confirmados. O total de vagas fica de fora (só organizadores veem), assim
 * como nomes, notas, local e pagamentos. A resposta fica 1 minuto guardada na
 * Vercel: muitos celulares consultando viram uma leitura só no banco.
 */
export async function GET() {
  const failure = () => Response.json({ error: "Indisponível agora." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return failure();
  const supabase = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: events, error } = await supabase
    .from("events")
    .select("id, date, time, status, official_list_open, registration_opens_at, second_batch_opens_at, invite_only")
    .eq("community", await getActiveCommunity())
    .gte("date", todayStringInFortaleza())
    .neq("status", "finished")
    .neq("status", "cancelled")
    .order("date", { ascending: true })
    .order("time", { ascending: true })
    .limit(LIMIT)
    .returns<EventRow[]>();
  if (error) {
    console.error("[proximos-rachas]", error.message);
    return failure();
  }

  const counts = await Promise.all((events ?? []).map((event) => supabase.rpc("event_spot_counts", { p_event_id: event.id })));
  const failed = counts.find((result) => result.error || !result.data?.[0]);
  if (failed) {
    console.error("[proximos-rachas]", failed.error?.message ?? "racha sem contagem");
    return failure();
  }

  const rachas = (events ?? []).map((event, index) => {
    const spots = counts[index].data![0] as SpotCounts;
    return {
      id: event.id,
      data: event.date,
      hora: event.time?.slice(0, 5) ?? null,
      situacao: situationOf(event, spots),
      confirmados: spots.confirmed_total,
      abreEm: event.registration_opens_at,
      lote2AbreEm: spots.first_batch_spots != null ? event.second_batch_opens_at : null,
    };
  });

  return Response.json({ rachas }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=60" } });
}
