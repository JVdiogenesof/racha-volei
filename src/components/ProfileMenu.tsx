import Link from "@/components/AppLink";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export type ProfileMenuItem = {
  href: string;
  icon: ReactNode;
  title: string;
  detail: string;
  /** Valor à direita (ex.: saldo de moedas). */
  value?: string;
  /** Selo de novidade ao lado do nome. */
  badge?: string;
};

/** Grupo de linhas do "Meu perfil": cada uma abre a própria tela. */
export function ProfileMenu({ title, items }: { title: string; items: ProfileMenuItem[] }) {
  if (!items.length) return null;
  return (
    <section aria-label={title}>
      <h2 className="px-1 pb-1.5 pt-1 text-[11px] font-black uppercase tracking-[0.14em] text-white/40">{title}</h2>
      <ul className="divide-y divide-white/8 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035]">
        {items.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="flex min-h-14 items-center gap-3 px-3 py-2 hover:bg-white/5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/8 text-purple-200">{item.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-sm font-bold text-white">
                  {item.title}
                  {item.badge && <span className="shrink-0 rounded-full bg-amber-300 px-1.5 py-0.5 text-[9px] font-black text-amber-950">{item.badge}</span>}
                </span>
                <span className="block truncate text-xs text-white/45">{item.detail}</span>
              </span>
              {item.value && <span className="shrink-0 text-sm font-black tabular-nums text-amber-200">{item.value}</span>}
              <ChevronRight className="h-4 w-4 shrink-0 text-white/30" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
