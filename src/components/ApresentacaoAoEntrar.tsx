"use client";

import { useEffect, useState } from "react";
import { Apresentacao } from "./Apresentacao";

// Dia em que todos veem a apresentação ao entrar (horário de Fortaleza).
const DIA = "2026-12-01";
const SEEN_KEY = "vpa-apresentacao-ao-entrar-" + DIA;

const hojeEmFortaleza = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());

/**
 * Mostra a apresentação logo na entrada do app, uma única vez em cada aparelho,
 * para todo mundo que entrar no dia combinado (inclusive quem já é membro).
 */
export function ApresentacaoAoEntrar() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- só o aparelho sabe se já foi vista
      if (hojeEmFortaleza() === DIA && !window.localStorage.getItem(SEEN_KEY)) setOpen(true);
    } catch {}
  }, []);

  if (!open) return null;
  return (
    <Apresentacao
      finishLabel="Entrar no app"
      onFinish={() => {
        try { window.localStorage.setItem(SEEN_KEY, "1"); } catch {}
        setOpen(false);
      }}
    />
  );
}
