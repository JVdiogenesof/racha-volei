import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { COPA_ENABLED } from "@/lib/copaFlag";

// Copa VPA escondida: qualquer endereço da Copa volta para o Torneio oficial.
export default function CopaLayout({ children }: { children: ReactNode }) {
  if (!COPA_ENABLED) redirect("/torneios-vpa");
  return children;
}
