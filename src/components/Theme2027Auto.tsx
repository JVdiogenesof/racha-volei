"use client";

import { useEffect } from "react";

/**
 * Visual 2027 em teste: liga sozinho na conta de quem pode ver (hoje só o JV)
 * e fica guardado no aparelho para já abrir com o visual novo; em /tema-novo
 * dá para desligar ("off"). Em qualquer outra conta, garante o visual atual
 * (caso o aparelho tenha sido usado antes por quem testa).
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
