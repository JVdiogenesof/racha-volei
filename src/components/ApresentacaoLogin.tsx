"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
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
    // A apresentação cobriu a entrada animada do login: ao fechar, ela toca de novo.
    document.querySelector("main")?.getAnimations({ subtree: true }).forEach((animacao) => { animacao.currentTime = 0; animacao.play(); });
    setOpen(false);
  }

  return (
    <>
      {/* Direto no body: os blocos animados do login prendem telas "fixed" dentro deles. */}
      {open && createPortal(<ApresentacaoPlataforma onFinish={finish} />, document.body)}
      <button type="button" onClick={() => setOpen(true)} className="mx-auto my-1 flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold text-white hover:text-[#c6f432]">
        <PlayCircle className="h-[1.125rem] w-[1.125rem] text-[#c6f432]" /> Conheça a plataforma VPA
      </button>
    </>
  );
}
