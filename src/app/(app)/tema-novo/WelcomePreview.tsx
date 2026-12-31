"use client";

import { useState } from "react";
import { SeasonWelcomeScreen } from "@/components/SeasonWelcome";

/** Mostra a tela de boas-vindas sem marcar como vista. */
export function WelcomePreview({ firstName, opener }: { firstName: string; opener: { title: string; detail: string } | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="w-full rounded-2xl border border-white/15 py-3 font-bold">
        Ver a tela de boas-vindas
      </button>
      {open && <SeasonWelcomeScreen firstName={firstName} opener={opener} onClose={() => setOpen(false)} />}
    </>
  );
}
