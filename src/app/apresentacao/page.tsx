import type { Metadata, Viewport } from "next";
import { ApresentacaoPublica } from "@/components/ApresentacaoPublica";

export const metadata: Metadata = {
  title: "Conheça o Vôlei Por Amor",
  description: "Um racha de vôlei amigável e respeitoso em Fortaleza.",
};

export const viewport: Viewport = { themeColor: "#0b0320" };

export default function ApresentacaoPage() {
  return <ApresentacaoPublica />;
}
