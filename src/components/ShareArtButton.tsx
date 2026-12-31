"use client";

import { Download, Loader2, Share2 } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/Toast";
import { saveImageBlob, shareImageOrSave } from "@/lib/clientImageShare";
import { actionErrorMessage } from "@/lib/userError";

/** Compartilhar ou salvar uma arte gerada pelo site, dado o endereço da imagem. */
export function ShareArtButton({ url, filename, title, text }: { url: string; filename: string; title: string; text: string }) {
  const [busy, setBusy] = useState<"share" | "save" | null>(null);
  const { showToast, showError } = useToast();

  async function run(mode: "share" | "save") {
    setBusy(mode);
    try {
      const response = await fetch(url, { cache: "no-store" });
      const blob = await response.blob();
      if (!response.ok || !blob.type.startsWith("image/")) throw new Error("Não foi possível gerar a arte. Tente de novo.");
      let saved = mode === "save";
      if (saved) saveImageBlob(blob, filename);
      else saved = (await shareImageOrSave({ blob, filename, title, text })) === "saved";
      if (saved) showToast("Arte salva no aparelho!");
    } catch (error) {
      showError(actionErrorMessage(error, "Não foi possível gerar a arte."));
    } finally {
      setBusy(null);
    }
  }

  const base = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-sm font-black text-white disabled:opacity-60";
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <button type="button" onClick={() => run("share")} disabled={busy !== null} className={`${base} bg-emerald-500`}>
        {busy === "share" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />} Compartilhar arte
      </button>
      <button type="button" onClick={() => run("save")} disabled={busy !== null} className={`${base} border border-white/15 bg-white/5`}>
        {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Salvar na galeria
      </button>
    </div>
  );
}
