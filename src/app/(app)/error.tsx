"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { usePathname } from "next/navigation";
import { BUSY_MESSAGE } from "@/lib/busy";
import { actionErrorMessage } from "@/lib/userError";
import { reportError } from "@/lib/reportError";

// Tentativas sozinhas seguidas na mesma tela. Fica fora do componente porque ele
// é montado de novo a cada falha.
const MAX_AUTO_RETRIES = 6;
const RESET_AFTER_MS = 2 * 60_000;
let auto = { path: "", count: 0, at: 0 };

// Tela de erro das páginas: mostra o motivo em vez de "Application error" com código.
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const pathname = usePathname();
  const message = actionErrorMessage(error, "Algo deu errado ao carregar. Tente de novo em alguns segundos.");
  const busy = message === BUSY_MESSAGE;

  useEffect(() => {
    console.error(error);
    // Banco cheio: gravar o erro no próprio banco só aumentaria a fila.
    if (!busy) reportError("tela", error);
  }, [busy, error]);

  // Banco cheio: volta sozinha, cada vez mais devagar e cada aparelho num momento.
  useEffect(() => {
    if (!busy) return;
    if (auto.path !== pathname || Date.now() - auto.at > RESET_AFTER_MS) auto = { path: pathname, count: 0, at: Date.now() };
    if (auto.count >= MAX_AUTO_RETRIES) return;
    const timer = window.setTimeout(() => {
      auto = { path: pathname, count: auto.count + 1, at: Date.now() };
      retry();
    }, 2_500 * (auto.count + 1) + Math.random() * 3_000);
    return () => window.clearTimeout(timer);
  }, [busy, error, pathname, retry]);

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-amber-300/25 bg-amber-500/[0.06] p-5 text-center">
      <AlertTriangle className="mx-auto h-8 w-8 text-amber-300" />
      <h1 className="mt-3 text-lg font-black text-white">{busy ? "Só um instante" : "Não deu para abrir esta página"}</h1>
      <p className="mt-2 text-sm leading-relaxed text-white/75">
        {message}
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-purple-500 font-bold text-white hover:bg-purple-400"
      >
        <RotateCcw className="h-4 w-4" /> Tentar de novo
      </button>
    </div>
  );
}
