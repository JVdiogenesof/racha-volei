import "server-only";
import { ImageResponse } from "next/og";
import { ART, ArtCanvas, ArtFooter, ArtHeader, artDatePill, artTitle, type ArtAssets } from "./kit";

type Fonts = Awaited<ReturnType<typeof import("./kit").loadArtFonts>>;

export type ArtDestaque = { profileId: string; fullName: string; avatarUrl: string | null };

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
  const photo = two ? 420 : 600;

  return new ImageResponse(
    (
      <ArtCanvas tile={assets.tile}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "92px 48px 48px", position: "relative" }}>
          <ArtHeader logo={assets.logo} pill={artDatePill(event.date, event.time)} caption={event.location} />
          <span style={artTitle(150, { marginTop: 26 })}>DESTAQUES</span>
          <span style={{ fontSize: 40, fontWeight: 900, letterSpacing: 8, color: "#ede9fe", marginTop: 6 }}>DO RACHA</span>

          <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center", gap: 20, padding: "34px 0" }}>
            {destaques.map((person, index) => (
              <div
                key={person.profileId}
                style={{
                  width: two ? "50%" : "80%",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "52px 24px 56px",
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
                  <img src={person.avatarUrl} alt="" width={photo} height={photo} style={{ marginTop: 36, borderRadius: 999, objectFit: "cover", border: `10px solid ${ART.gold}` }} />
                ) : (
                  <div style={{ marginTop: 36, width: photo, height: photo, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 999, background: "linear-gradient(145deg,#8b5cf6,#3b1a9e)", border: `10px solid ${ART.gold}`, fontSize: Math.round(photo * 0.34), fontWeight: 900 }}>
                    {initials(person.fullName)}
                  </div>
                )}
                <span style={{ marginTop: 40, maxWidth: "100%", textAlign: "center", fontSize: two ? 54 : 70, fontWeight: 900, lineHeight: 1.05, letterSpacing: -1.5 }}>{person.fullName}</span>
                <span style={{ marginTop: 16, fontSize: 24, fontWeight: 900, letterSpacing: 4, color: ART.lime }}>BRILHOU EM QUADRA</span>
              </div>
            ))}
          </div>

          <ArtFooter sponsors={assets.sponsors} cta="JOGOU MUITO. REPRESENTOU O VPA." handle="@rachavoleiporamor" />
        </div>
      </ArtCanvas>
    ),
    { width: ART.width, height: ART.height, fonts, headers: { "Cache-Control": "private, no-store", "Content-Disposition": `inline; filename="${filename}"` } },
  );
}
