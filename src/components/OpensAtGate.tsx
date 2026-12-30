"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useLiveSpots } from "@/lib/useLiveSpots";

/** setTimeout não aceita atrasos acima de ~24 dias. */
const MAX_DELAY_MS = 2_000_000_000;

/**
 * Troca o que aparece na hora da abertura sem ir ao servidor: as duas versões já
 * vieram prontas na tela. Antes, todos os aparelhos recarregavam a tela inteira
 * no mesmo segundo. Quem barra inscrição fora da hora continua sendo o banco.
 */
export function OpensAtGate({
  at,
  eventId = null,
  before = null,
  children,
}: {
  at: string;
  /** Com o id, usa o relógio do servidor (o contador ao vivo já o traz). */
  eventId?: string | null;
  before?: ReactNode;
  children: ReactNode;
}) {
  const clockOffset = useLiveSpots(eventId)?.clockOffset ?? 0;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open) return;
    const delay = Math.max(0, new Date(at).getTime() - (Date.now() + clockOffset));
    if (!(delay <= MAX_DELAY_MS)) return;
    const timer = window.setTimeout(() => setOpen(true), delay);
    return () => window.clearTimeout(timer);
  }, [at, clockOffset, open]);

  return <>{open ? children : before}</>;
}
