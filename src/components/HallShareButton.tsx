"use client";

import { useState, type ReactNode } from "react";
import { Loader2, Share2 } from "lucide-react";
import { useToast } from "@/components/Toast";
import { shareImageOrSave } from "@/lib/clientImageShare";
import { actionErrorMessage } from "@/lib/userError";

/** Gera a arte do recorde para story e abre o compartilhar do aparelho. */
export function HallShareButton({ query, filename, className, children }: { query: string; filename: string; className: string; children: ReactNode }) {
  const [busy, setBusy] = useState(false);
  const { showToast, showError } = useToast();

  async function share() {
    setBusy(true);
    try {
      const response = await fetch(`/hall-da-fama/imagem?${query}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível gerar a arte.");
      const result = await shareImageOrSave({ blob: await response.blob(), filename: `hall-da-fama-${filename}.png`, title: "Hall da fama VPA", text: "Hall da fama do Vôlei por Amor 🏐" });
      if (result === "saved") showToast("A arte foi salva no aparelho. Agora é só enviar ou postar.");
    } catch (error) {
      showError(actionErrorMessage(error, "Não foi possível compartilhar a arte."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" onClick={share} disabled={busy} className={`mz-botao ${className} !text-[#1b0b47] disabled:opacity-60`}>
      {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Share2 className="h-5 w-5" aria-hidden />}
      {children}
    </button>
  );
}
