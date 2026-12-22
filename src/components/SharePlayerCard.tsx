"use client";

import { actionErrorMessage } from "@/lib/userError";

import { useState } from "react";
import { Download, Loader2, Share2 } from "lucide-react";
import { ProfileHero } from "./ProfileHero";
import type { Badge } from "@/lib/badges";
import { useToast } from "./Toast";
import { saveImageBlob, shareImageOrSave } from "@/lib/clientImageShare";

type Props = {
  fullName: string;
  avatarUrl: string | null;
  nickname: string | null;
  stats: {
    attendance: number;
    wins: number;
    mvp: number;
    performance: number | null;
  };
  rankings: {
    attendance: number | null;
    wins: number | null;
    mvp: number | null;
    performance: number | null;
  };
  /** Desempenho recente em uma frase. */
  recordLine?: string | null;
  avatarFrame: string | null;
  banner: string | null;
  effect: string | null;
  isSetter: boolean;
  featuredBadges: Badge[];
};

async function fetchCardImage() {
  const response = await fetch("/perfil/cartao/imagem", { cache: "no-store" });
  if (!response.ok) throw new Error((await response.text()) || "Não foi possível gerar seu cartão.");
  return response.blob();
}

function rankLabel(position: number | null) {
  return position ? `#${position}` : "—";
}

export function SharePlayerCard({
  fullName,
  avatarUrl,
  nickname,
  stats,
  rankings,
  recordLine,
  avatarFrame,
  banner,
  effect,
  isSetter,
  featuredBadges,
}: Props) {
  const [busyAction, setBusyAction] = useState<"share" | "download" | null>(null);
  const { showToast, showError } = useToast();

  async function handleShare() {
    setBusyAction("share");
    try {
      const blob = await fetchCardImage();
      const result = await shareImageOrSave({
        blob,
        filename: "meu-cartao-volei-por-amor.png",
        title: "Meu cartão Vôlei Por Amor",
        text: "Meu cartão no Vôlei Por Amor! 🏐💜",
      });
      if (result === "saved") showToast("Cartão salvo no aparelho! Agora é só compartilhar.");
    } catch (error) {
      showError(actionErrorMessage(error, "Não foi possível compartilhar seu cartão."));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDownload() {
    setBusyAction("download");
    try {
      saveImageBlob(await fetchCardImage(), "meu-cartao-volei-por-amor.png");
      showToast("Seu cartão foi salvo no aparelho!");
    } catch (error) {
      showError(actionErrorMessage(error, "Não foi possível baixar seu cartão."));
    } finally {
      setBusyAction(null);
    }
  }

  const statItems = [
    { label: "Presenças", value: stats.attendance, rank: rankings.attendance },
    { label: "Vitórias", value: stats.wins, rank: rankings.wins },
    { label: "Destaques", value: stats.mvp, rank: rankings.mvp },
    { label: "Aproveit.", value: stats.performance === null ? "—" : `${stats.performance}%`, rank: rankings.performance },
  ];

  return (
    <ProfileHero
      fullName={fullName}
      avatarUrl={avatarUrl}
      avatarFrame={avatarFrame}
      banner={banner}
      effect={effect}
      nickname={nickname}
      isSetter={isSetter}
      badges={featuredBadges}
      showEmptyBadgeSlots
      eyebrow="Meu cartão VPA"
    >
      <div className="mt-4 grid grid-cols-4 gap-1.5">
        {statItems.map((item) => (
          <div key={item.label} className="rounded-xl border border-white/10 bg-white/[0.07] px-1.5 py-2 text-center">
            <span className="tema-destaque block text-lg font-black leading-none text-white">{item.value}</span>
            <span className="mt-1 block text-[10px] font-bold text-purple-200">{rankLabel(item.rank)}</span>
            <span className="mt-0.5 block truncate text-[10px] text-white/50">{item.label}</span>
          </div>
        ))}
      </div>

      {recordLine && <p className="mt-2 text-center text-xs font-semibold leading-snug text-white/65">{recordLine}</p>}

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <button type="button" onClick={handleShare} disabled={busyAction !== null} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-black text-[#3b1975] hover:bg-purple-50 disabled:opacity-60">
          {busyAction === "share" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
          Compartilhar cartão
        </button>
        <button type="button" onClick={handleDownload} disabled={busyAction !== null} aria-label="Salvar cartão na galeria" title="Salvar na galeria" className="inline-flex min-h-11 w-12 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white hover:bg-white/10 disabled:opacity-60">
          {busyAction === "download" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        </button>
      </div>
    </ProfileHero>
  );
}
