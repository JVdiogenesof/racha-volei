"use client";

import { useState, type ReactNode } from "react";
import { ShoppingBag, Target, TrendingUp } from "lucide-react";
import type { CoinTab } from "@/lib/coins";

const TABS = [
  ["comprar", "Comprar", ShoppingBag],
  ["missoes", "Missões", Target],
  ["ganhar", "Como ganhar", TrendingUp],
] as const;

/** Separa a tela das moedas em três assuntos, um de cada vez. */
export function CoinsTabs({ initial, panels }: { initial: CoinTab; panels: Record<CoinTab, ReactNode> }) {
  const [tab, setTab] = useState<CoinTab>(initial);
  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Moedas VPA" className="sticky top-2 z-20 grid grid-cols-3 gap-1 rounded-2xl bg-[#2b1763] p-1.5 shadow-lg shadow-black/30">
        {TABS.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`aba-${id}`}
            aria-selected={tab === id}
            aria-controls={`painel-${id}`}
            onClick={() => setTab(id)}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-black transition ${tab === id ? "bg-[#c6f432] text-[#1b0b47]" : "text-white/70 hover:bg-white/5"}`}
          >
            <Icon className="h-4 w-4" aria-hidden /> {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`painel-${tab}`} aria-labelledby={`aba-${tab}`} className="space-y-3">
        {panels[tab]}
      </div>
    </div>
  );
}
