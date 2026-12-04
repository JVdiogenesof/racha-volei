"use client";

import { useEffect, useState } from "react";
import { PlayCircle } from "lucide-react";
import { ApresentacaoPlataforma } from "./ApresentacaoPlataforma";

const SEEN_KEY = "vpa-plataforma-vista";

/**
 * Na tela de login: a apresentação da plataforma abre na primeira visita do
 * aparelho; depois fica só o botão para rever.
 */
export function ApresentacaoLogin() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let seen = false;
    try { seen = Boolean(window.localStorage.getItem(SEEN_KEY)); } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só o aparelho sabe se já foi vista
    if (!seen) setOpen(true);
  }, []);

  function finish() {
    try { window.localStorage.setItem(SEEN_KEY, "1"); } catch {}
    setOpen(false);
  }

  return (
    <>
      {open && <ApresentacaoPlataforma onFinish={finish} />}
      <button type="button" onClick={() => setOpen(true)} className="mx-auto mb-3 flex min-h-10 items-center justify-center gap-2 rounded-full border border-white/25 bg-[#160536]/55 px-4 text-xs font-bold text-white backdrop-blur hover:bg-[#160536]/75">
        <PlayCircle className="h-4 w-4 text-fuchsia-200" /> Conheça a plataforma VPA
      </button>
    </>
  );
}
