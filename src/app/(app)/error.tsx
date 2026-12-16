"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { actionErrorMessage } from "@/lib/userError";
import { reportError } from "@/lib/reportError";

// Tela de erro das páginas: mostra o motivo em vez de "Application error" com código.
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
    reportError("tela", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-amber-300/25 bg-amber-500/[0.06] p-5 text-center">
      <AlertTriangle className="mx-auto h-8 w-8 text-amber-300" />
      <h1 className="mt-3 text-lg font-black text-white">Não deu para abrir esta página</h1>
      <p className="mt-2 text-sm leading-relaxed text-white/75">
        {actionErrorMessage(error, "Algo deu errado ao carregar. Tente de novo em alguns segundos.")}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-purple-500 font-bold text-white hover:bg-purple-400"
      >
        <RotateCcw className="h-4 w-4" /> Tentar de novo
      </button>
    </div>
  );
}
