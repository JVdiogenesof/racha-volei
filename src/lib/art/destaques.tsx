import "server-only";
import { ImageResponse } from "next/og";
import { ART, ArtCanvas, ArtFooter, artDatePill, artTitle, type ArtAssets } from "./kit";

type Fonts = Awaited<ReturnType<typeof import("./kit").loadArtFonts>>;

export type ArtDestaque = { profileId: string; fullName: string; avatarUrl: string | null };

/** Nome para a arte: com mais de dois nomes, fica só o primeiro e o último. */
const shortName = (fullName: string) => {
  const parts = fullName.trim().split(/\s+/);
  return parts.length > 2 ? `${parts[0]} ${parts[parts.length - 1]}` : fullName.trim();
};

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");

/** Arte dos Jogadores Destaque (um ou dois), no visual novo da marca. */
export function renderDestaquesArt({ destaques, event, assets, fonts, filename }: {
  destaques: ArtDestaque[];
  event: { date: string; time: string | null; location: string | null };
  assets: ArtAssets;
  fonts: Fonts;
  filename: string;
}) {
  const two = destaques.length > 1;
  // Nome do tamanho certo: o mais comprido encolhe um pouco para os dois cards ficarem iguais.
  const nameSize = (name: string) => (two ? (name.length > 18 ? 40 : name.length > 12 ? 48 : 56) : name.length > 22 ? 54 : name.length > 16 ? 64 : 72);
  const photo = two ? 430 : 600;

  return new ImageResponse(
    (
      <ArtCanvas tile={assets.tile}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "150px 48px 96px", position: "relative" }}>
          {/* Cabeçalho na área segura dos stories, todo à esquerda (o Instagram cobre o topo e os botões da direita). */}
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={assets.logo} alt="" width={96} height={96} style={{ objectFit: "contain" }} />
              <div style={{ display: "flex", flexDirection: "column", marginLeft: 18 }}>
                <span style={artTitle(100)}>DESTAQUES</span>
                <span style={{ display: "flex", fontSize: 32, fontWeight: 900, letterSpacing: 8, color: "#ede9fe", marginTop: 6 }}>DO RACHA</span>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", marginTop: 16 }}>
              <span style={{ display: "flex", padding: "9px 22px", borderRadius: 999, background: "#fff", color: ART.ink, fontSize: 24, fontWeight: 900, letterSpacing: 2 }}>{artDatePill(event.date, event.time)}</span>
              {event.location && <span style={{ display: "flex", marginLeft: 16, fontSize: 22, fontWeight: 700, color: "#ede9fe" }}>{event.location.length > 34 ? `${event.location.slice(0, 33)}.` : event.location}</span>}
            </div>
          </div>

          <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center", gap: 20, padding: "30px 0" }}>
            {destaques.map((person, index) => (
              <div
                key={person.profileId}
                style={{
                  width: two ? "50%" : "80%",
                  height: two ? 1060 : 1140,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "40px 24px 44px",
                  borderRadius: 44,
                  background: "rgba(29,11,82,.94)",
                  border: "1.5px solid rgba(255,255,255,.22)",
                }}
              >
                <span style={{ display: "flex", padding: "8px 22px", borderRadius: 10, background: ART.gold, color: "#422006", fontSize: 24, fontWeight: 900, letterSpacing: 3 }}>
                  {two ? `DESTAQUE ${index + 1}` : "JOGADOR DESTAQUE"}
                </span>
                {person.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={person.avatarUrl} alt="" width={photo} height={photo} style={{ marginTop: 56, borderRadius: 999, objectFit: "cover", border: `10px solid ${ART.gold}` }} />
                ) : (
                  <div style={{ marginTop: 56, width: photo, height: photo, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 999, background: "linear-gradient(145deg,#8b5cf6,#3b1a9e)", border: `10px solid ${ART.gold}`, fontSize: Math.round(photo * 0.34), fontWeight: 900 }}>
                    {initials(person.fullName)}
                  </div>
                )}
                {/* Altura fixa de duas linhas: o nome curto e o comprido deixam os cards iguais. */}
                <div style={{ display: "flex", marginTop: 52, height: two ? 120 : 150, width: "100%", alignItems: "center", justifyContent: "center" }}>
                  <span style={{ display: "flex", textAlign: "center", justifyContent: "center", fontSize: nameSize(shortName(person.fullName)), fontWeight: 900, lineHeight: 1.05, letterSpacing: -1.5 }}>{shortName(person.fullName)}</span>
                </div>
                <span style={{ marginTop: 24, fontSize: 24, fontWeight: 900, letterSpacing: 4, color: ART.lime }}>BRILHOU EM QUADRA</span>
              </div>
            ))}
          </div>

          <ArtFooter sponsors={assets.sponsors} cta="" handle="@rachavoleiporamor" />
        </div>
      </ArtCanvas>
    ),
    { width: ART.width, height: ART.height, fonts, headers: { "Cache-Control": "private, no-store", "Content-Disposition": `inline; filename="${filename}"` } },
  );
}
