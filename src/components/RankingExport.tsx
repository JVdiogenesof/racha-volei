"use client";

import { useMemo, useState } from "react";
import { Check, Copy, MessageCircle, Share2 } from "lucide-react";
import type { RankingEntry } from "./Leaderboard";
import { useToast } from "./Toast";

const MEDALS = ["🥇", "🥈", "🥉"];
const SIZES = [
  { id: "10", label: "Top 10", limit: 10 },
  { id: "20", label: "Top 20", limit: 20 },
  { id: "all", label: "Todos", limit: Infinity },
] as const;

type SizeId = (typeof SIZES)[number]["id"];

function todayLabel() {
  return new Date().toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Monta o texto pronto para colar no WhatsApp (negrito com *asteriscos*). */
export function buildRankingText({ title, eyebrow, unit, ranking, limit }: { title: string; eyebrow: string; unit: string; ranking: RankingEntry[]; limit: number }) {
  const ranked = ranking.filter((entry) => entry.ranked !== false);
  const shown = ranked.slice(0, limit);
  const lines = [`🏐 *Vôlei Por Amor*`, `🏆 *Ranking · ${title}*`, `${eyebrow} · atualizado em ${todayLabel()}`, ""];
  shown.forEach((entry, index) => {
    // Vírgula decimal, como se escreve no Brasil.
    const value = (entry.displayValue ?? `${entry.count} ${unit}`).replace(/(\d)\.(\d)/g, "$1,$2");
    const place = index < 3 ? MEDALS[index] : `${index + 1}º`;
    lines.push(`${place} ${entry.fullName} — ${value}${entry.boost ? " ⚡" : ""}`);
  });
  if (!shown.length) lines.push("Ainda não há ninguém no ranking.");
  const waiting = ranking.filter((entry) => entry.ranked === false);
  if (waiting.length && limit === Infinity) {
    lines.push("", "⏳ *Em classificação*", waiting.map((entry) => entry.fullName).join(", "));
  }
  if (ranked.length > shown.length) lines.push("", `… e mais ${ranked.length - shown.length} no app.`);
  if (shown.some((entry) => entry.boost)) lines.push("", "⚡ = bônus de Moedas VPA ativo");
  return lines.join("\n");
}

export function RankingExport({ title, eyebrow, unit, ranking }: { title: string; eyebrow: string; unit: string; ranking: RankingEntry[] }) {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState<SizeId>("10");
  const [copied, setCopied] = useState(false);
  const limit = SIZES.find((item) => item.id === size)!.limit;
  const text = useMemo(() => buildRankingText({ title, eyebrow, unit, ranking, limit }), [title, eyebrow, unit, ranking, limit]);

  function copy() {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(true);
        showToast("Ranking copiado! Agora é só colar no grupo do zap.");
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => showToast("Não foi possível copiar. Toque no texto, selecione tudo e copie."));
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03]">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left text-sm font-bold text-white/85 hover:text-white"
      >
        <span className="flex items-center gap-2">
          <Share2 className="h-4 w-4 text-green-300" strokeWidth={2.25} />
          Exportar lista para o zap
        </span>
        <span className="text-xs font-semibold text-white/40">{open ? "fechar" : "abrir"}</span>
      </button>
      {open && (
        <div className="space-y-2.5 border-t border-white/10 p-3">
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Quantas pessoas na lista">
            {SIZES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSize(item.id)}
                aria-pressed={size === item.id}
                className={`min-h-10 rounded-xl text-xs font-bold transition ${size === item.id ? "bg-brand-purple text-white" : "border border-white/15 text-white/65 hover:bg-white/5"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <textarea
            readOnly
            value={text}
            rows={Math.min(16, text.split("\n").length + 1)}
            onFocus={(event) => event.currentTarget.select()}
            aria-label="Texto da lista"
            className="w-full resize-none rounded-xl border border-white/10 bg-black/30 p-3 text-xs leading-relaxed text-white/85"
          />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={copy} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-white/20 text-sm font-bold text-white hover:bg-white/5">
              {copied ? <Check className="h-4 w-4 text-green-400" strokeWidth={2.5} /> : <Copy className="h-4 w-4" />}
              {copied ? "Copiado!" : "Copiar"}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(text)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-green-500 text-sm font-black text-white hover:bg-green-400"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
