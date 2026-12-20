/* eslint-disable @next/next/no-img-element */
import { ImageResponse } from "next/og";
import { imageUrlToDataUrl } from "@/lib/serverImageData";
import { YEAR_RECAP_YEAR, type YearRecapData } from "@/lib/yearRecap";
import { VPA_INSTAGRAM_HANDLE } from "@/lib/brand";

const LIME = "#bef264";
const LILAC = "#b9a6ff";

/** Inter (OFL) em public/fonts, como no cartão do perfil. */
async function loadFonts(base: string) {
  const files = [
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

/** Arte 1080x1920 para os stories com o resumo da retrospectiva de uma pessoa. */
export async function yearRecapImage(d: YearRecapData, baseUrl: string) {
  const [photo, logo, fonts] = await Promise.all([
    imageUrlToDataUrl(d.foto),
    imageUrlToDataUrl(new URL("/logo-vpa.png", baseUrl).toString()),
    loadFonts(baseUrl),
  ]);

  const stats: [string, string][] = [
    ["RACHAS", String(d.rachas)],
    ["JOGOS", String(d.jogos)],
    ["VITÓRIAS", String(d.vitorias)],
  ];
  const lines: [string, string][] = [];
  if (d.parceiro) lines.push(["PARCEIRO DE QUADRA", d.parceiro.nome]);
  if (d.rival) lines.push(["MAIOR RIVAL", d.rival.nome]);
  if (d.ranking) lines.push(["MELHOR POSIÇÃO NO RANKING", `${d.ranking.melhor}º`]);
  const award = d.premios[0] ?? (d.numero1 ? `Nº ${d.numero1.posicao} do VPA ${d.numero1.categoria}` : null);
  const nameSize = d.nome.length > 16 ? 88 : d.nome.length > 10 ? 110 : 140;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", background: "#17131f", fontFamily: "Inter", position: "relative", overflow: "hidden" }}>
        {[
          [-260, 1240, 760, "#a9d94f"],
          [230, 1420, 700, "#8f6bff"],
          [640, 1300, 720, "#a9d94f"],
          [-300, -320, 760, "#8f6bff"],
          [620, -360, 760, "#b9a6ff"],
          [700, 560, 560, "#5a30d6"],
        ].map(([x, y, size, color], i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x as number,
              top: y as number,
              width: size as number,
              height: size as number,
              borderRadius: 9999,
              backgroundImage: `radial-gradient(circle, ${color} 0%, rgba(90,48,214,.55) 45%, rgba(23,19,31,0) 70%)`,
              opacity: 0.9,
            }}
          />
        ))}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 110 }}>
          {logo ? <img src={logo} width={170} height={170} style={{ objectFit: "contain" }} alt="" /> : null}
          <div style={{ display: "flex", marginTop: 26, fontSize: 64, fontWeight: 900, color: LILAC, letterSpacing: -2 }}>MINHA RETROSPECTIVA</div>
          <div style={{ display: "flex", fontSize: 130, fontWeight: 900, color: LIME, letterSpacing: -6, lineHeight: 1 }}>{YEAR_RECAP_YEAR}</div>
        </div>
        <div style={{ display: "flex", position: "relative", marginTop: 50, width: 860, height: 1100 }}>
          <div style={{ position: "absolute", right: 0, top: 0, width: 130, height: 1100, borderRadius: 40, background: `linear-gradient(180deg,#8f6bff,${LILAC} 55%,${LIME})`, display: "flex" }} />
          <div style={{ position: "absolute", left: 0, top: 0, width: 760, height: 1100, background: "#0d0a13", borderRadius: "220px 40px 40px 40px", border: "3px solid rgba(185,166,255,.4)", display: "flex", flexDirection: "column", padding: "50px 56px" }}>
            <div style={{ display: "flex", justifyContent: "center", flexShrink: 0 }}>
              <div style={{ display: "flex", width: 330, height: 330, borderRadius: 999, padding: 9, background: "linear-gradient(145deg,#fff,#8a8397 40%,#e8e4f2 60%,#6d6679)" }}>
                {photo ? (
                  <img src={photo} width={312} height={312} style={{ borderRadius: 999, objectFit: "cover" }} alt="" />
                ) : (
                  <div style={{ display: "flex", width: 312, height: 312, borderRadius: 999, background: "#5a30d6", alignItems: "center", justifyContent: "center", fontSize: 170, fontWeight: 900, color: "#fff" }}>{d.nome.trim()[0]?.toUpperCase()}</div>
                )}
              </div>
            </div>
            <div style={{ display: "flex", marginTop: 24, fontSize: nameSize, fontWeight: 900, color: LILAC, letterSpacing: -4, lineHeight: 1.08, textTransform: "uppercase", paddingBottom: 8, flexShrink: 0 }}>{d.nome}</div>
            <div style={{ display: "flex", flexShrink: 0, marginTop: 30, paddingTop: 22, borderTop: "3px solid rgba(185,166,255,.45)" }}>
              {stats.map(([label, value]) => (
                <div key={label} style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                  <div style={{ display: "flex", fontSize: 28, fontWeight: 900, color: "#fff" }}>{label}</div>
                  <div style={{ display: "flex", fontSize: 96, fontWeight: 900, color: LIME, lineHeight: 1 }}>{value}</div>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", flexDirection: "column", marginTop: 26 }}>
              {lines.map(([label, value]) => (
                <div key={label} style={{ display: "flex", flexDirection: "column", marginTop: 12 }}>
                  <div style={{ display: "flex", fontSize: 24, fontWeight: 900, color: "rgba(255,255,255,.7)" }}>{label}</div>
                  <div style={{ display: "flex", fontSize: 40, fontWeight: 900, color: "#fff" }}>{value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        {award ? (
          <div style={{ display: "flex", marginTop: 36, background: LIME, color: "#0d0a13", fontSize: 44, fontWeight: 900, padding: "16px 36px", borderRadius: 26 }}>{award}</div>
        ) : null}
        <div style={{ display: "flex", position: "absolute", bottom: 70, fontSize: 34, fontWeight: 700, color: "#fff" }}>{VPA_INSTAGRAM_HANDLE} · rachavoleiporamor.com.br</div>
      </div>
    ),
    { width: 1080, height: 1920, fonts, headers: { "Cache-Control": "private, no-store" } },
  );
}
