import { Volleyball } from "lucide-react";

export const LIGA_NAME = "Liga VPA";

/** Selo da Liga VPA (roxo neon). O estilo fica em .liga-neon no globals.css. */
export function LigaBadge({ size = "sm", className = "" }: { size?: "sm" | "md"; className?: string }) {
  return (
    <span className={`liga-neon inline-flex items-center gap-1 rounded-full font-black uppercase tracking-[0.1em] ${size === "md" ? "px-3 py-1 text-[11px]" : "px-2.5 py-0.5 text-[10px]"} ${className}`}>
      <Volleyball className="h-3 w-3 shrink-0" strokeWidth={2.5} />
      {LIGA_NAME}
    </span>
  );
}
