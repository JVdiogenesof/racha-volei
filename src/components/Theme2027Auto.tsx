"use client";

import { useEffect } from "react";

/**
 * Liga o visual 2027 para quem já pode ver (ver lib/theme2027) e deixa guardado
 * no aparelho para abrir direto com ele. "off" é de quem desligou em /tema-novo.
 * Com `enabled` falso, garante o visual antigo.
 */
export function Theme2027Auto({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    try {
      if (!enabled) {
        if (localStorage.getItem("vpa-tema") === "2027") localStorage.removeItem("vpa-tema");
        document.documentElement.classList.remove("tema-2027");
        return;
      }
      if (localStorage.getItem("vpa-tema") === "off") return;
      localStorage.setItem("vpa-tema", "2027");
    } catch {}
    document.documentElement.classList.add("tema-2027");
  }, [enabled]);
  return null;
}
