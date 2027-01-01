/* eslint-disable @next/next/no-img-element */
import "server-only";
import { ImageResponse } from "next/og";
import { imageUrlToDataUrl } from "@/lib/serverImageData";

export type HallArt = {
  title: string;
  name: string;
  /** Uma marca grande, ou até três menores. */
  marks: { value: string; unit: string }[];
  /** Uma ou duas fotos (ou escudos de time). */
  pictures: { kind: "person" | "team"; name: string; image: string | null }[];
};

const INK = "#1b0b47";
const GOLD = "#ffd23f";

const light = (x: number, width: number) =>
  `<polygon points="${x - width * 0.13},0 ${x + width * 0.13},0 ${x + width / 2},1290 ${x - width / 2},1290" fill="url(#l)"/>`;

/** Story do hall da fama: donos do recorde na luz e a marca no pedestal. */
export async function renderHallArt({ title, name, marks, pictures }: HallArt, base: string) {
  const [logo, anton] = await Promise.all([
    imageUrlToDataUrl(new URL("/vpa-nova-logo.png", base).toString()),
    fetch(new URL("/fonts/Anton-Regular.ttf", base), { cache: "force-cache" }).then((response) => {
      if (!response.ok) throw new Error("Fonte da arte indisponível");
      return response.arrayBuffer();
    }),
  ]);
  const two = pictures.length > 1;
  const size = two ? 440 : 600;
  const beams = two ? light(300, 560) + light(780, 560) : light(540, 900);
  const scene = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1290"><defs><linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe98a" stop-opacity=".24"/><stop offset="1" stop-color="#ffd23f" stop-opacity=".34"/></linearGradient></defs>${beams}</svg>`;
  const single = marks.length === 1;
  const value = single ? (marks[0].value.length > 3 ? 290 : 360) : marks.length === 2 ? 210 : 150;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", position: "relative", background: "#35127d", color: "#fff", fontFamily: "Anton", textTransform: "uppercase" }}>
        <img src={`data:image/svg+xml;base64,${Buffer.from(scene).toString("base64")}`} alt="" width={1080} height={1290} style={{ position: "absolute", top: 0, left: 0 }} />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", height: 1290, paddingTop: 130 }}>
          {logo && <img src={logo} alt="" height={190} style={{ objectFit: "contain" }} />}
          <span style={{ marginTop: 14, fontSize: title.length > 13 ? 122 : 142, lineHeight: 1.2 }}>{title}</span>
          <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center", gap: 40 }}>
            {pictures.map((picture) => picture.kind === "team" ? (
              picture.image ? <img key={picture.name} src={picture.image} alt="" width={size} style={{ borderRadius: 40, objectFit: "contain" }} /> : <span key={picture.name} style={{ fontSize: 90 }}>{picture.name}</span>
            ) : (
              <div key={picture.name} style={{ display: "flex", width: size, height: size, alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: size, border: `18px solid ${GOLD}`, background: "#6d3bf0", fontSize: size * 0.42 }}>
                {picture.image ? <img src={picture.image} alt="" width={size - 36} height={size - 36} style={{ objectFit: "cover", borderRadius: size }} /> : picture.name[0]}
              </div>
            ))}
          </div>
          <span style={{ display: "flex", maxWidth: 1000, paddingBottom: 46, textAlign: "center", fontSize: name.length > 30 ? 62 : name.length > 20 ? 78 : 104, lineHeight: 1.2 }}>{name}</span>
        </div>
        <div style={{ display: "flex", flex: 1, flexDirection: "column", alignItems: "center", justifyContent: "center", borderTop: "18px solid #fff3b8", background: GOLD, color: INK, paddingBottom: 60 }}>
          {marks.map((mark) => (
            <div key={mark.unit} style={{ display: "flex", flexDirection: single ? "column" : "row", alignItems: "center", gap: single ? 0 : 34 }}>
              <span style={{ fontSize: value, lineHeight: 1.12 }}>{mark.value}</span>
              <span style={{ fontSize: single ? (mark.unit.length > 24 ? 60 : 88) : 74, lineHeight: 1.2 }}>{mark.unit}</span>
            </div>
          ))}
        </div>
      </div>
    ),
    { width: 1080, height: 1920, fonts: [{ name: "Anton", data: anton, weight: 400, style: "normal" }], headers: { "Cache-Control": "private, no-store" } },
  );
}
