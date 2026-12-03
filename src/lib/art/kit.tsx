import "server-only";
import type { ReactNode } from "react";
import { imageUrlToDataUrl } from "@/lib/serverImageData";

/**
 * Base visual das artes de imagem do VPA (desde dezembro/2026): roxo vivo da
 * marca com a estampa ornamentada, fonte Inter pesada, escudo oficial
 * (public/logo-vpa.png, a terceira logo escolhida pelo proprietário) e a faixa
 * de patrocinadores. Todas as artes novas usam estas peças.
 */
export const ART = {
  width: 1080,
  height: 1920,
  purple: "#5a30d6",
  deep: "#1d0b52",
  ink: "#3b1a9e",
  shadow: "rgba(40,12,110,.55)",
  lime: "#bef264",
  gold: "#facc15",
  site: "rachavoleiporamor.com.br",
} as const;

export type ArtAssets = { logo: string; tile: string; sponsors: string };

/** Inter (OFL) em public/fonts. Sem ela o gerador cai numa fonte fina. */
export async function loadArtFonts(base: string) {
  const files = [
    { file: "Inter-Regular.otf", weight: 400 as const },
    { file: "Inter-Bold.otf", weight: 700 as const },
    { file: "Inter-Black.otf", weight: 900 as const },
  ];
  try {
    return await Promise.all(
      files.map(async ({ file, weight }) => {
        const response = await fetch(new URL(`/fonts/${file}`, base), { cache: "force-cache" });
        if (!response.ok || response.headers.get("content-type")?.includes("text/html")) throw new Error(file);
        return { name: "Inter", data: await response.arrayBuffer(), weight, style: "normal" as const };
      }),
    );
  } catch {
    return [];
  }
}

/** Logo, estampa e patrocinadores como data URL (o gerador não busca imagens locais sozinho). */
export async function loadArtAssets(base: string): Promise<ArtAssets> {
  const [logo, tile, sponsors] = await Promise.all(
    ["/logo-vpa.png", "/arte/padrao-vpa.png", "/vpa-patrocinadores.png"].map((path) => imageUrlToDataUrl(new URL(path, base).toString())),
  );
  return { logo: logo ?? "", tile: tile ?? "", sponsors: sponsors ?? "" };
}

/** Fundo comum: roxo da marca com a estampa e um escurecido embaixo para dar leitura ao rodapé. */
export function ArtCanvas({ tile, children }: { tile: string; children: ReactNode }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        position: "relative",
        overflow: "hidden",
        color: "white",
        fontFamily: "Inter",
        backgroundColor: ART.purple,
        backgroundImage: tile ? `url(${tile})` : undefined,
        backgroundSize: "560px 560px",
        backgroundRepeat: "repeat",
      }}
    >
      <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", display: "flex", backgroundImage: "linear-gradient(180deg, rgba(40,12,110,0) 35%, rgba(30,8,86,.6) 100%)" }} />
      {children}
    </div>
  );
}

/** Título grande das artes, com a sombra "deslocada" do pôster. */
export const artTitle = (size: number, extra: Record<string, string | number> = {}) => ({
  fontSize: size,
  fontWeight: 900,
  letterSpacing: -size * 0.04,
  lineHeight: 0.95,
  textShadow: `0 ${Math.round(size * 0.06)}px 0 ${ART.shadow}`,
  ...extra,
});
