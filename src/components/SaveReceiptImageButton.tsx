"use client";

import { actionErrorMessage } from "@/lib/userError";

import { useState } from "react";
import { Download, Loader2, Share2 } from "lucide-react";
import { useToast } from "./Toast";
import { shareImageOrSave } from "@/lib/clientImageShare";

/**
 * Gera a imagem da "Minha vaga" e abre o compartilhar do celular (ou baixa, no computador).
 * `story` é o ingresso em pé, sem valor nem código do Pix; sem ele, sai o comprovante completo.
 */
export function SaveReceiptImageButton({ eventId, story = false }: { eventId: string; story?: boolean }) {
  const [busy, setBusy] = useState(false);
  const { showToast, showError } = useToast();

  async function handleClick() {
    setBusy(true);
    try {
      const response = await fetch(`/racha/${eventId}/minha-vaga/imagem${story ? "?formato=story" : ""}`, { cache: "no-store" });
      if (!response.ok) throw new Error((await response.text()) || "Não foi possível gerar a imagem.");
      const result = await shareImageOrSave({
        blob: await response.blob(),
        filename: story ? "minha-vaga-story.png" : "minha-vaga-volei-por-amor.png",
        title: "Minha vaga — Vôlei Por Amor",
        text: "Vaga garantida no racha! 🏐💜",
      });
      if (result === "saved") showToast("Imagem salva no aparelho!");
    } catch (error) {
      showError(actionErrorMessage(error, "Não foi possível gerar a imagem."));
    } finally {
      setBusy(false);
    }
  }

  if (story) {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#c6f432] px-4 text-base font-black text-[#17131f] hover:bg-[#d6fb5f] disabled:opacity-70"
      >
        {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Share2 className="h-5 w-5" aria-hidden />}
        {busy ? "Gerando..." : "Postar no story"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-emerald-200/30 bg-emerald-400/15 px-3 text-xs font-bold text-emerald-50 hover:bg-emerald-400/25 disabled:opacity-60"
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Download className="h-3.5 w-3.5" aria-hidden />}
      {busy ? "Gerando..." : "Salvar comprovante"}
    </button>
  );
}
