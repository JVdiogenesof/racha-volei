"use client";

import { actionErrorMessage } from "@/lib/userError";

import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, X } from "lucide-react";
import { useToast } from "./Toast";
import { useBodyPortalReady } from "./FloatingDock";

type Selected = { teamMemberId: string; teamId: string; fullName: string };

type SwapContextValue = {
  selected: Selected | null;
  pending: boolean;
  tap: (player: Selected) => void;
};

const SwapContext = createContext<SwapContextValue | null>(null);

/**
 * Troca de jogadores entre times com dois toques: toca em um jogador (fica
 * marcado) e depois em alguém de outro time — os dois trocam de lugar.
 * Tocar de novo no marcado desmarca; tocar em alguém do mesmo time muda a
 * marcação. As outras ações (mover, substituir, remover) ficam em "Mais opções"
 * na barra que aparece enquanto há alguém marcado.
 */
export function TeamSwapBoard({
  enabled = true,
  eventId,
  swapAction,
  moreOptions,
  children,
}: {
  enabled?: boolean;
  eventId: string;
  swapAction: (formData: FormData) => Promise<void> | void;
  /** Menu de ações extras do jogador marcado (mover, substituir, remover). */
  moreOptions: Record<string, ReactNode>;
  children: ReactNode;
}) {
  const [selected, setSelected] = useState<Selected | null>(null);
  const [pending, startTransition] = useTransition();
  const { showToast, showError } = useToast();
  const router = useRouter();
  const ready = useBodyPortalReady();

  function tap(player: Selected) {
    if (pending) return;
    if (!selected || selected.teamId === player.teamId) {
      setSelected(selected?.teamMemberId === player.teamMemberId ? null : player);
      return;
    }
    const first = selected;
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set("eventId", eventId);
        formData.set("teamMemberId", first.teamMemberId);
        formData.set("swapWithTeamMemberId", player.teamMemberId);
        await swapAction(formData);
        setSelected(null);
        showToast(`${first.fullName} e ${player.fullName} trocaram de time!`);
        router.refresh();
      } catch (err) {
        showError(actionErrorMessage(err, "Não foi possível trocar os jogadores."));
      }
    });
  }

  if (!enabled) return <>{children}</>;

  return (
    <SwapContext.Provider value={{ selected, pending, tap }}>
      {children}
      {ready &&
        selected &&
        createPortal(
          <div className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem)] z-50 flex justify-center px-4">
            <div className="flex w-full max-w-md flex-col gap-2 rounded-2xl border border-purple-300/30 bg-[#171122]/95 p-3 shadow-2xl shadow-black/60 backdrop-blur-xl">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 shrink-0 text-purple-300" />
                <p className="min-w-0 flex-1 text-sm text-white">
                  {pending ? "Trocando..." : (
                    <>
                      <span className="font-semibold">{selected.fullName}</span>
                      <span className="text-white/60"> — toque em quem vai trocar com ele(a)</span>
                    </>
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  disabled={pending}
                  aria-label="Cancelar troca"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/60 hover:bg-white/10 disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {!pending && moreOptions[selected.teamMemberId]}
            </div>
          </div>,
          document.body,
        )}
    </SwapContext.Provider>
  );
}

/** Linha de jogador que pode ser tocada para trocar. */
export function SwapPlayerRow({
  teamMemberId,
  teamId,
  fullName,
  children,
}: {
  teamMemberId: string;
  teamId: string;
  fullName: string;
  children: ReactNode;
}) {
  const context = useContext(SwapContext);
  if (!context) return <>{children}</>;
  const { selected, pending, tap } = context;
  const isSelected = selected?.teamMemberId === teamMemberId;
  const isTarget = Boolean(selected) && !isSelected && selected?.teamId !== teamId;

  return (
    <button
      type="button"
      onClick={() => tap({ teamMemberId, teamId, fullName })}
      disabled={pending}
      aria-pressed={isSelected}
      aria-label={isSelected ? `${fullName} marcado(a) para troca` : isTarget ? `Trocar com ${fullName}` : `Marcar ${fullName} para troca`}
      className={`-mx-2 flex w-[calc(100%+1rem)] min-w-0 items-center gap-2 rounded-lg px-2 py-1 text-left transition-colors disabled:cursor-wait ${
        isSelected
          ? "bg-purple-500/25 ring-2 ring-purple-300/70"
          : isTarget
            ? "bg-white/[0.03] hover:bg-purple-500/15 active:bg-purple-500/25"
            : "hover:bg-white/5 active:bg-white/10"
      }`}
    >
      {children}
    </button>
  );
}
