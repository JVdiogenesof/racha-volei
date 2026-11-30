"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Bloco recolhível que se abre sozinho quando o endereço aponta para ele
 * (ex.: o aviso de pagamento confirmado leva para "#minha-vaga").
 */
export function HashDetails({ hash, className, children }: { hash: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const open = () => {
      if (window.location.hash !== `#${hash}` || !ref.current) return;
      ref.current.open = true;
      ref.current.scrollIntoView({ block: "start" });
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [hash]);

  return (
    <details ref={ref} className={className}>
      {children}
    </details>
  );
}
