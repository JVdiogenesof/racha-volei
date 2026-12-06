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

/** Cabeçalho comum: escudo à esquerda e, à direita, uma pílula branca com data/hora (e uma linha pequena opcional). */
export function ArtHeader({ logo, pill, caption }: { logo: string; pill: string; caption?: string | null }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt="" width={118} height={118} style={{ objectFit: "contain" }} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
        <span style={{ padding: "12px 26px", borderRadius: 999, background: "#fff", color: ART.ink, fontSize: 28, fontWeight: 900, letterSpacing: 3 }}>{pill}</span>
        {caption && <span style={{ marginTop: 10, fontSize: 24, fontWeight: 700, color: "#ede9fe" }}>{caption}</span>}
      </div>
    </div>
  );
}

/** Rodapé comum: chamada, faixa de patrocinadores e o Instagram. */
export function ArtFooter({ sponsors, cta, handle }: { sponsors: string; cta: string; handle: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      {cta && <span style={{ fontSize: 28, fontWeight: 900, letterSpacing: 6 }}>{cta}</span>}
      {sponsors && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={sponsors} alt="" width={ART.width - 96} height={72} style={{ marginTop: cta ? 22 : 0, objectFit: "contain" }} />
      )}
      <span style={{ marginTop: 14, fontSize: 24, fontWeight: 700, color: "rgba(255,255,255,.8)" }}>{handle}</span>
    </div>
  );
}

/** Data por extenso em maiúsculas, para as pílulas: "DOMINGO · 06/12 · 10H". */
export function artDatePill(date: string, time: string | null) {
  const day = new Date(`${date}T12:00:00`);
  const weekday = day.toLocaleDateString("pt-BR", { weekday: "long" }).toUpperCase();
  const short = day.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const hour = time ? `${time.slice(0, 2)}H${time.slice(3, 5) !== "00" ? time.slice(3, 5) : ""}` : null;
  return `${weekday} · ${short}${hour ? ` · ${hour}` : ""}`;
}
