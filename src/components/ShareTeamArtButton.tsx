"use client";

import { actionErrorMessage } from "@/lib/userError";

import { Image as ImageIcon, Loader2, Share2, Trophy } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/Toast";
import { shareImageOrSave } from "@/lib/clientImageShare";

export function ShareTeamArtButton({ eventId, teamId, teamName, mode, iconOnly = false }: { eventId: string; teamId: string; teamName: string; mode: "escalacao" | "resultado"; iconOnly?: boolean }) {
  const [busy, setBusy] = useState(false);
  const { showToast, showError } = useToast();
  const label = mode === "resultado" ? "Arte do resultado" : "Arte da escalação";

  async function handle() {
    setBusy(true);
    try {
      const response = await fetch(`/racha/${eventId}/times/arte/${teamId}?modo=${mode}`, { cache: "no-store" });
      if (!response.ok) throw new Error((await response.text()) || "Não foi possível gerar a arte.");
      const blob = await response.blob();
      if (!blob.type.startsWith("image/")) throw new Error("A arte voltou em um formato inválido.");
      const result = await shareImageOrSave({ blob, filename: `time-${teamName.toLowerCase().replace(/\s+/g, "-")}-${mode}.png`, title: `Time ${teamName}`, text: `Time ${teamName} 🏐💜` });
      if (result === "saved") showToast("Arte salva no aparelho!");
    } catch (error) {
      showError(actionErrorMessage(error, "Não foi possível gerar a arte."));
    } finally {
      setBusy(false);
    }
  }

  if (iconOnly) {
    const Icon = mode === "resultado" ? Trophy : Share2;
    return (
      <button type="button" onClick={handle} disabled={busy} aria-label={`${label} do time ${teamName}`} title={label} className="flex h-9 w-7 shrink-0 items-center justify-center rounded-lg text-white/85 hover:bg-white/15 disabled:opacity-60">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
      </button>
    );
  }

  return (
    <button type="button" onClick={handle} disabled={busy} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-2.5 text-xs font-bold text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-60">
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />}
      {label}
    </button>
  );
}
