"use client";

import { useEffect, useState } from "react";
import { Apresentacao } from "./Apresentacao";

const SEEN_KEY = "vpa-apresentacao-ao-entrar";

/**
 * Mostra a apresentação logo na entrada do app, uma vez em cada aparelho, para
 * quem quer conferir como o novato a vê. O layout decide para quem aparece.
 */
export function ApresentacaoAoEntrar() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- só o aparelho sabe se já foi vista
      if (!window.localStorage.getItem(SEEN_KEY)) setOpen(true);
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
