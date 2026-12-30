"use client";

import { useEffect, useState } from "react";

// A biblioteca do banco é grande (~70 KB) e o contador só precisa dela para
// conferir os números: baixa depois que a tela já apareceu, não antes.
let clientPromise: Promise<ReturnType<typeof import("@/lib/supabase/client").createClient>> | null = null;
function liveClient() {
  clientPromise ??= import("@/lib/supabase/client").then(({ createClient }) => createClient());
  // Se o download falhar (sinal ruim), a próxima conferência tenta de novo.
  clientPromise.catch(() => { clientPromise = null; });
  return clientPromise;
}

export type LiveSpots = {
  confirmed: number;
  confirmedSetters: number;
  /** Vagas seguradas por um Pix em andamento (reserva de 5 minutos). */
  reserved: number;
  reservedSetters: number;
  capacity: number | null;
  firstBatchSpots: number | null;
  secondBatchOpensAt: string | null;
  /** Diferença entre o relógio do servidor e o do aparelho. */
  clockOffset: number;
};

const POLL_MS = 6000;
/** Inscrições ainda fechadas: nada muda na lista, então quase não confere. */
const BEFORE_OPENING_POLL_MS = 45_000;
/** Na abertura, cada aparelho faz a primeira conferência num momento diferente. */
const OPENING_SPREAD_MS = 3_000;
/** Lista cheia e parada há um tempo: confere mais devagar. Qualquer mudança volta ao ritmo normal. */
const CALM_POLL_MS = 12_000;
const CALM_AFTER_MS = 2 * 60_000;

type Entry = {
  data: LiveSpots | null;
  listeners: Set<(data: LiveSpots) => void>;
  timer: number | undefined;
  loading: boolean;
  /** Quando os números mudaram pela última vez. */
  changedAt: number;
  opensAt: number;
};

// Um só polling por racha, mesmo com vários componentes na tela.
const entries = new Map<string, Entry>();

async function load(eventId: string, entry: Entry) {
  if (entry.loading) return;
  entry.loading = true;
  try {
    const { data, error } = await (await liveClient()).rpc("event_spot_counts", { p_event_id: eventId });
    const row = Array.isArray(data) ? data[0] : data;
    if (error || !row) return;
    const previous = entry.data;
    entry.data = {
      confirmed: row.confirmed_total,
      confirmedSetters: row.confirmed_setters,
      reserved: row.reserved_total,
      reservedSetters: row.reserved_setters,
      capacity: row.capacity,
      firstBatchSpots: row.first_batch_spots,
      secondBatchOpensAt: row.second_batch_opens_at,
      clockOffset: new Date(row.server_now).getTime() - Date.now(),
    };
    if (!previous || COUNTED.some((key) => previous[key] !== entry.data![key])) entry.changedAt = Date.now();
    for (const listener of entry.listeners) listener(entry.data);
  } catch {
    // mantém o último valor bom; tenta de novo no próximo ciclo
  } finally {
    entry.loading = false;
  }
}

const COUNTED = ["confirmed", "confirmedSetters", "reserved", "reservedSetters", "capacity", "firstBatchSpots", "secondBatchOpensAt"] as const;

function nextDelay({ data, changedAt, opensAt }: Entry) {
  const untilOpening = opensAt - (Date.now() + (data?.clockOffset ?? 0));
  if (untilOpening > 0) return Math.min(BEFORE_OPENING_POLL_MS, untilOpening + Math.random() * OPENING_SPREAD_MS);
  const full = data?.capacity != null && data.reserved === 0 && data.confirmed >= data.capacity;
  return full && Date.now() - changedAt > CALM_AFTER_MS ? CALM_POLL_MS : POLL_MS;
}

function schedule(eventId: string, entry: Entry) {
  window.clearTimeout(entry.timer);
  entry.timer = window.setTimeout(async () => {
    if (!document.hidden) await load(eventId, entry);
    if (entry.listeners.size) schedule(eventId, entry);
  }, nextDelay(entry));
}

function wake(eventId: string) {
  const entry = entries.get(eventId);
  if (!entry || document.hidden) return;
  void load(eventId, entry);
  schedule(eventId, entry);
}

/**
 * Vagas do racha ao vivo: lê a cada 6s com a tela aberta (12s com a lista cheia e parada) e na hora em que o
 * app volta do segundo plano, da rede ou do banco (voltar do app do banco).
 * Antes da abertura (opensAt) confere só a cada 45s.
 */
export function useLiveSpots(eventId: string | null, opensAt: string | null = null): LiveSpots | null {
  const [data, setData] = useState<LiveSpots | null>(() => (eventId ? (entries.get(eventId)?.data ?? null) : null));

  useEffect(() => {
    if (!eventId) return;
    let entry = entries.get(eventId);
    if (!entry) {
      entry = { data: null, listeners: new Set(), timer: undefined, loading: false, changedAt: Date.now(), opensAt: 0 };
      entries.set(eventId, entry);
    }
    if (opensAt) entry.opensAt = new Date(opensAt).getTime() || 0;
    const listener = (next: LiveSpots) => setData(next);
    entry.listeners.add(listener);
    // Acabou de abrir com todo mundo na tela: espalha a primeira conferência.
    const sinceOpening = Date.now() - entry.opensAt;
    const first = sinceOpening >= 0 && sinceOpening < 5_000 ? window.setTimeout(() => wake(eventId), Math.random() * OPENING_SPREAD_MS) : undefined;
    if (first === undefined) void load(eventId, entry);
    schedule(eventId, entry);

    const onWake = () => wake(eventId);
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    window.addEventListener("online", onWake);
    window.addEventListener("pageshow", onWake);
    return () => {
      window.clearTimeout(first);
      entry.listeners.delete(listener);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("online", onWake);
      window.removeEventListener("pageshow", onWake);
      if (!entry.listeners.size) {
        window.clearTimeout(entry.timer);
        entries.delete(eventId);
      }
    };
  }, [eventId, opensAt]);

  return data;
}
