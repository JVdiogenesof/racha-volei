import Link from "@/components/AppLink";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Cabeçalho padrão das telas internas: etiqueta pequena em roxo, título forte
 * e uma frase de apoio. Segue o mesmo desenho da aba Rachas.
 */
export function PageHeader({ eyebrow = "Quadra", title, description, icon, aside, backHref, backLabel = "Voltar" }: {
  backHref?: string;
  backLabel?: string;
  eyebrow?: string;
  title: string;
  description?: string;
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
      <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        {icon && (
          <span className="mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-fuchsia-500/25 to-violet-600/25 text-purple-200 ring-1 ring-inset ring-purple-300/20">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-purple-300">{eyebrow}</p>
          <h1 className="mt-0.5 text-2xl font-black leading-tight text-white">{title}</h1>
          {description && <p className="mt-1 max-w-xl text-[13px] leading-5 text-white/55">{description}</p>}
        </div>
      </div>
      {aside}
      </div>
    </header>
  );
}
