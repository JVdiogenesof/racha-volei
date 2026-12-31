import Link from "@/components/AppLink";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";

export function EmptyState({ icon, title, description, actionHref, actionLabel, compact = false }: {
  icon: ReactNode;
  title: string;
  description: string;
  actionHref?: string;
  actionLabel?: string;
  compact?: boolean;
}) {
  return <div className={`empty-state rounded-3xl bg-[#2b1763] text-center ${compact ? "px-4 py-6" : "px-5 py-9"}`}>
    <span className="empty-state-icon mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#c6f432] text-[#1b0b47]">{icon}</span>
    <h3 className="mz-titulo mt-3 text-2xl text-white">{title}</h3>
    <p className="mx-auto mt-1 max-w-sm text-xs font-semibold leading-5 text-white/65">{description}</p>
    {actionHref && actionLabel && <Link href={actionHref} className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#c6f432] px-4 text-xs font-black text-[#1b0b47]">{actionLabel}<ArrowRight className="h-3.5 w-3.5" /></Link>}
  </div>;
}
