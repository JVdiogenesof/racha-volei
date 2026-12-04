"use client";

import { useEffect, useState } from "react";
import { PlayCircle } from "lucide-react";
import { Apresentacao } from "./Apresentacao";

const SEEN_KEY = "vpa-apresentacao-vista";

/**
 * Para quem acabou de chegar: a apresentação abre antes do formulário de
 * cadastro. Depois de vista, não volta sozinha neste aparelho.
 */
export function ApresentacaoCadastro() {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    try {
      // Quem acabou de ver a apresentação da plataforma no login não vê outra em seguida.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- só o aparelho sabe se já foi vista
      if (window.localStorage.getItem(SEEN_KEY) || window.localStorage.getItem("vpa-plataforma-vista")) setOpen(false);
    } catch {}
  }, []);

  function finish() {
    try { window.localStorage.setItem(SEEN_KEY, "1"); } catch {}
    setOpen(false);
    window.scrollTo(0, 0);
  }

  if (open) return <Apresentacao finishLabel="Fazer meu cadastro" onFinish={finish} />;
  return (
    <button type="button" onClick={() => setOpen(true)} className="mb-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-fuchsia-300/35 bg-fuchsia-400/10 text-sm font-bold text-fuchsia-100 hover:bg-fuchsia-400/20">
      <PlayCircle className="h-4 w-4" /> Rever a apresentação do racha
    </button>
  );
}
