import Link from "@/components/AppLink";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Cabeçalho padrão das telas internas: etiqueta verde-limão, título grande
 * e uma frase de apoio. Estilo mosaico, como a aba Rachas.
 */
export function PageHeader({ eyebrow, title, description, aside, backHref, backLabel = "Voltar" }: {
  backHref?: string;
  backLabel?: string;
  eyebrow?: string;
  title: string;
  description?: string;
  /** Mantido por quem chama; o estilo mosaico não mostra ícone no título. */
  icon?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <header>
      {backHref && (
        <Link href={backHref} className="mb-3 inline-flex min-h-8 items-center gap-1.5 text-xs font-bold text-purple-200 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> {backLabel}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          {eyebrow && <p className="mb-1 inline-block rounded-lg bg-[#c6f432] px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.1em] text-[#1b0b47]">{eyebrow}</p>}
          <h1 className="mz-titulo break-words text-[2.5rem] text-white">{title}</h1>
          {description && <p className="mt-1 max-w-xl text-[13px] font-semibold leading-5 text-white/65">{description}</p>}
        </div>
        {aside}
      </div>
    </header>
  );
}
