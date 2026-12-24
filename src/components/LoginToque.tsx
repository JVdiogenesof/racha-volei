"use client";

import { useEffect, useState } from "react";

type Onda = { id: number; x: number; y: number };

/** Ondas verde-limão onde a pessoa toca, em qualquer parte da tela de login. Não atrapalha os botões. */
export function LoginToque({ className }: { className: string }) {
  const [ondas, setOndas] = useState<Onda[]>([]);

  useEffect(() => {
    let id = 0;
    const tocar = (event: PointerEvent) => {
      if ((event.target as Element | null)?.closest?.("[role=dialog]")) return;
      const onda = { id: ++id, x: event.clientX, y: event.clientY };
      setOndas((lista) => [...lista.slice(-4), onda]);
    };
    window.addEventListener("pointerdown", tocar, { passive: true });
    return () => window.removeEventListener("pointerdown", tocar);
  }, []);

  return (
    <div aria-hidden="true">
      {ondas.map((onda) => (
        <span
          key={onda.id}
          className={className}
          style={{ left: onda.x, top: onda.y }}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget && !event.pseudoElement) setOndas((lista) => lista.filter((item) => item.id !== onda.id));
          }}
        />
      ))}
    </div>
  );
}
