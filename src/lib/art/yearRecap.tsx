/* eslint-disable @next/next/no-img-element */
import { ImageResponse } from "next/og";
import { imageUrlToDataUrl } from "@/lib/serverImageData";
import { YEAR_RECAP_YEAR, type YearRecapData } from "@/lib/yearRecap";
import { VPA_INSTAGRAM_HANDLE } from "@/lib/brand";
import { monthName, type MonthRecap } from "@/lib/monthRecap";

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

type RecapArt = {
  title: string;
  big: string;
  name: string;
  photo: string | null;
  stats: [string, string][];
  lines: [string, string][];
  award: string | null;
};

/** Arte 1080x1920 para os stories com o resumo da retrospectiva de uma pessoa. */
export async function yearRecapImage(d: YearRecapData, baseUrl: string) {
  const lines: [string, string][] = [];
  if (d.parceiro) lines.push(["PARCEIRO DE QUADRA", d.parceiro.nome]);
  if (d.rival) lines.push(["MAIOR RIVAL", d.rival.nome]);
  if (d.ranking) lines.push(["MELHOR POSIÇÃO NO RANKING", `${d.ranking.melhor}º`]);
  return recapImage({
    title: "MINHA RETROSPECTIVA",
    big: String(YEAR_RECAP_YEAR),
    name: d.nome,
    photo: d.foto,
    stats: [["RACHAS", String(d.rachas)], ["JOGOS", String(d.jogos)], ["VITÓRIAS", String(d.vitorias)]],
    lines,
    award: d.premios[0] ?? (d.numero1 ? `Nº ${d.numero1.posicao} do VPA ${d.numero1.categoria}` : null),
  }, baseUrl);
}

/** Mesmo desenho, com os números de um mês. */
export async function monthRecapImage(recap: MonthRecap, person: { name: string; photo: string | null }, baseUrl: string) {
  const short = (name: string) => {
    const parts = name.trim().split(/\s+/);
    const text = parts.length > 2 ? `${parts[0]} ${parts[parts.length - 1]}` : name.trim();
    return text.length > 24 ? parts[0] : text;
  };
  const lines: [string, string][] = [];
  if (recap.percentage !== null) lines.push(["APROVEITAMENTO", `${recap.percentage}%`]);
  if (recap.partner) lines.push(["PARCERIA DO MÊS", short(recap.partner.name)]);
  if (recap.rival) lines.push(["QUEM MAIS ENFRENTEI", short(recap.rival.name)]);
  return recapImage({
    title: `MEU MÊS NO VPA · ${recap.monthKey.slice(0, 4)}`,
    big: monthName(recap.monthKey).toUpperCase(),
    name: short(person.name),
    photo: person.photo,
    stats: [["RACHAS", String(recap.rachas)], ["JOGOS", String(recap.games)], ["VITÓRIAS", String(recap.wins)]],
    lines,
    award: recap.mvps ? (recap.mvps === 1 ? "Destaque do racha" : `Destaque em ${recap.mvps} rachas`) : null,
  }, baseUrl);
}

async function recapImage(d: RecapArt, baseUrl: string) {
  const { stats, lines, award } = d;
  const [photo, logo, fonts] = await Promise.all([
    imageUrlToDataUrl(d.photo),
    imageUrlToDataUrl(new URL("/logo-vpa.png", baseUrl).toString()),
    loadFonts(baseUrl),
  ]);

  // Nome comprido encolhe para caber em uma linha do cartão.
  const nameSize = d.name.length > 18 ? 62 : d.name.length > 16 ? 72 : d.name.length > 13 ? 84 : d.name.length > 10 ? 100 : 128;

  // Nome em duas linhas com três frases embaixo: a foto diminui para nada encostar na borda.
  const photoSize = lines.length > 2 && d.name.length > 10 ? 250 : 330;
  const innerSize = photoSize - 18;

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
          <div style={{ display: "flex", marginTop: 26, fontSize: 64, fontWeight: 900, color: LILAC, letterSpacing: -2 }}>{d.title}</div>
          <div style={{ display: "flex", fontSize: 130, fontWeight: 900, color: LIME, letterSpacing: -6, lineHeight: 1 }}>{d.big}</div>
        </div>
        <div style={{ display: "flex", position: "relative", marginTop: 50, width: 860, height: 1100 }}>
          <div style={{ position: "absolute", right: 0, top: 0, width: 130, height: 1100, borderRadius: 40, background: `linear-gradient(180deg,#8f6bff,${LILAC} 55%,${LIME})`, display: "flex" }} />
          <div style={{ position: "absolute", left: 0, top: 0, width: 760, height: 1100, background: "#0d0a13", borderRadius: "220px 40px 40px 40px", border: "3px solid rgba(185,166,255,.4)", display: "flex", flexDirection: "column", padding: "50px 56px" }}>
            <div style={{ display: "flex", justifyContent: "center", flexShrink: 0 }}>
              <div style={{ display: "flex", width: photoSize, height: photoSize, borderRadius: 999, padding: 9, background: "linear-gradient(145deg,#fff,#8a8397 40%,#e8e4f2 60%,#6d6679)" }}>
                {photo ? (
                  <img src={photo} width={innerSize} height={innerSize} style={{ borderRadius: 999, objectFit: "cover" }} alt="" />
                ) : (
                  <div style={{ display: "flex", width: innerSize, height: innerSize, borderRadius: 999, background: "#5a30d6", alignItems: "center", justifyContent: "center", fontSize: Math.round(innerSize * 0.54), fontWeight: 900, color: "#fff" }}>{d.name.trim()[0]?.toUpperCase()}</div>
                )}
              </div>
            </div>
            <div style={{ display: "flex", marginTop: 24, fontSize: nameSize, fontWeight: 900, color: LILAC, letterSpacing: -4, lineHeight: 1.08, textTransform: "uppercase", paddingBottom: 8, flexShrink: 0 }}>{d.name}</div>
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
