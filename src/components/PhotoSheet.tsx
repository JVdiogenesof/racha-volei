"use client";

import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/** Uma pessoa da lista: a foto abre um painel por baixo com os dados e as ações dela. */
export function PhotoSheet({ label, face, children }: { label: string; face: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={label} aria-haspopup="dialog" className="flex w-full min-w-0 flex-col items-center gap-1 rounded-2xl active:scale-95">
        {face}
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#1b0b47]/75 sm:items-center sm:p-4" onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-label={label} className="relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[2rem] bg-[#2b1763] p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-white shadow-2xl sm:rounded-[2rem]">
            <button type="button" onClick={() => setOpen(false)} aria-label="Fechar" className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#1b0b47]">
              <X className="h-5 w-5" strokeWidth={2.75} />
            </button>
            {children}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
