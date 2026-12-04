"use client";

import { useEffect, useState } from "react";
import { ApresentacaoPlataforma } from "./ApresentacaoPlataforma";

// Mesma chave da tela de login: quem já viu lá não vê de novo aqui.
const SEEN_KEY = "vpa-plataforma-vista";

/**
 * Para quem já está logado: a apresentação da plataforma abre na entrada do
 * app uma única vez em cada aparelho.
 */
export function ApresentacaoAoEntrar() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let seen = false;
    try { seen = Boolean(window.localStorage.getItem(SEEN_KEY)); } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só o aparelho sabe se já foi vista
    if (!seen) setOpen(true);
  }, []);

  if (!open) return null;
  return (
    <ApresentacaoPlataforma
      finishLabel="Entrar no app"
      onFinish={() => {
        try { window.localStorage.setItem(SEEN_KEY, "1"); } catch {}
        setOpen(false);
      }}
    />
  );
}
