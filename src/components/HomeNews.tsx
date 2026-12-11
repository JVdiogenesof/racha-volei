import Link from "@/components/AppLink";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export type NewsItem = {
  key: string;
  icon: ReactNode;
  title: string;
  detail?: string;
  badge?: string;
} & ({ href: string; content?: never } | { content: ReactNode; href?: never });

function Face({ item, expandable }: { item: NewsItem; expandable: boolean }) {
  return (
    <>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center text-purple-200">{item.icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="min-w-0 truncate text-sm font-bold text-white">{item.title}</span>
          {item.badge && <span className="shrink-0 rounded-full bg-brand-purple/40 px-1.5 py-0.5 text-[9px] font-black text-purple-100">{item.badge}</span>}
        </span>
        {item.detail && <span className="block truncate text-xs text-white/45">{item.detail}</span>}
      </span>
      {expandable ? <ChevronDown className="h-4 w-4 shrink-0 text-white/30 transition group-open:rotate-180" /> : <ChevronRight className="h-4 w-4 shrink-0 text-white/30" />}
    </>
  );
}

/** "Novidades" da tela de início: linhas pequenas, uma embaixo da outra. */
export function HomeNews({ items }: { items: NewsItem[] }) {
  if (!items.length) return null;
  return (
    <section aria-label="Novidades">
      <h2 className="px-1 pb-1.5 pt-1 text-[11px] font-black uppercase tracking-[0.14em] text-white/40">Novidades</h2>
      <div className="divide-y divide-white/8 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035]">
        {items.map((item) =>
          item.href !== undefined ? (
            <Link key={item.key} href={item.href} className="flex min-h-14 items-center gap-2.5 px-3 py-2 hover:bg-white/5">
              <Face item={item} expandable={false} />
            </Link>
          ) : (
            <details key={item.key} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2.5 px-3 py-2 hover:bg-white/5 [&::-webkit-details-marker]:hidden">
                <Face item={item} expandable />
              </summary>
              <div className="border-t border-white/8">{item.content}</div>
            </details>
          ),
        )}
      </div>
    </section>
  );
}
