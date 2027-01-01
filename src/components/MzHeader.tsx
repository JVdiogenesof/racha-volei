import type { ReactNode } from "react";

/** Título grande das telas no estilo mosaico, com uma etiqueta curta ao lado. */
export function MzHeader({ title, tag, children }: { title: string; tag?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h1 className="mz-titulo text-[2.75rem] text-white">{title}</h1>
      {tag && <span className="rounded-xl bg-[#c6f432] px-3 py-1.5 text-xs font-black text-[#1b0b47]">{tag}</span>}
      {children && <div className="flex w-full flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
