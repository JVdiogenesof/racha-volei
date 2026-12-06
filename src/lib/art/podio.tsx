import "server-only";
import { ImageResponse } from "next/og";
import { ART, ArtCanvas, ArtFooter, ArtHeader, artTitle, type ArtAssets } from "./kit";

type Fonts = Awaited<ReturnType<typeof import("./kit").loadArtFonts>>;

export type PodioMember = { fullName: string; avatarUrl: string | null };
export type PodioEntry = { place: 1 | 2 | 3 | 4; name: string; iconUrl: string | null; members: PodioMember[] };

const LABEL = { 1: "CAMPEÃO", 2: "VICE-CAMPEÃO", 3: "3º LUGAR", 4: "4º LUGAR" } as const;
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function Face({ member, size, ring, ink }: { member: PodioMember; size: number; ring: string; ink: string }) {
  const border = `${Math.max(3, Math.round(size * 0.04))}px solid ${ring}`;
  return member.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={member.avatarUrl} alt="" width={size} height={size} style={{ flexShrink: 0, borderRadius: 999, objectFit: "cover", border }} />
  ) : (
    <div style={{ width: size, height: size, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 999, background: ink, color: "#fff", border, fontSize: Math.round(size * 0.32), fontWeight: 900 }}>{initials(member.fullName)}</div>
  );
}

/** Arte do pódio final de Pré-Torneio / Liga VPA, no visual novo da marca. */
export function renderPodioArt({ placements, formatLabel, dateLabel, assets, fonts, filename }: {
  placements: PodioEntry[];
  formatLabel: string;
  dateLabel: string;
  assets: ArtAssets;
  fonts: Fonts;
  filename: string;
}) {
  const champion = placements.find((entry) => entry.place === 1);
  const rest = placements.filter((entry) => entry.place !== 1);

  return new ImageResponse(
    (
      <ArtCanvas tile={assets.tile}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "92px 48px 48px", position: "relative" }}>
          <ArtHeader logo={assets.logo} pill={formatLabel} caption={dateLabel} />
          <span style={artTitle(150, { marginTop: 26 })}>PÓDIO</span>
          <span style={{ fontSize: 40, fontWeight: 900, letterSpacing: 8, color: "#ede9fe", marginTop: 6 }}>FINAL</span>

          {champion && (
            <div style={{ display: "flex", flexDirection: "column", marginTop: 56, padding: "48px 44px 52px", borderRadius: 40, background: `linear-gradient(135deg, ${ART.gold} 0%, #f59e0b 100%)`, color: ART.deep }}>
              <span style={{ display: "flex", alignSelf: "flex-start", padding: "8px 22px", borderRadius: 10, background: ART.deep, color: ART.gold, fontSize: 26, fontWeight: 900, letterSpacing: 4 }}>{LABEL[1]}</span>
              <div style={{ display: "flex", alignItems: "center", marginTop: 26 }}>
                {champion.iconUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={champion.iconUrl} alt="" width={150} height={150} style={{ width: 150, height: 150, objectFit: "contain", marginRight: 28 }} />
                )}
                <span style={{ fontSize: 76, fontWeight: 900, lineHeight: 1, letterSpacing: -2 }}>{clip(champion.name, 14)}</span>
              </div>
              <div style={{ display: "flex", marginTop: 38 }}>
                {champion.members.slice(0, 8).map((member, index) => (
                  <div key={`${member.fullName}-${index}`} style={{ display: "flex", marginLeft: index === 0 ? 0 : -22 }}>
                    <Face member={member} size={104} ring="#f59e0b" ink={ART.deep} />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 28, marginTop: 36 }}>
            {rest.map((entry) => (
              <div key={`${entry.place}-${entry.name}`} style={{ display: "flex", alignItems: "center", padding: "38px 32px", borderRadius: 32, background: "rgba(29,11,82,.94)", border: "1.5px solid rgba(255,255,255,.22)" }}>
                <span style={{ width: 84, fontSize: 92, fontWeight: 900, lineHeight: 1, color: ART.lime }}>{entry.place}</span>
                <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                  <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: 4, color: "#c4b5fd" }}>{LABEL[entry.place]}</span>
                  <div style={{ display: "flex", alignItems: "center", marginTop: 8 }}>
                    {entry.iconUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={entry.iconUrl} alt="" width={56} height={56} style={{ width: 56, height: 56, objectFit: "contain", marginRight: 12 }} />
                    )}
                    <span style={{ fontSize: 42, fontWeight: 900, letterSpacing: -1 }}>{clip(entry.name, 16)}</span>
                  </div>
                </div>
                <div style={{ display: "flex" }}>
                  {entry.members.slice(0, 6).map((member, index) => (
                    <div key={`${member.fullName}-${index}`} style={{ display: "flex", marginLeft: index === 0 ? 0 : -18 }}>
                      <Face member={member} size={66} ring="rgba(255,255,255,.7)" ink="#5a30d6" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", flex: 1 }} />
          <ArtFooter sponsors={assets.sponsors} cta="MAIS QUE UM JOGO, É A NOSSA RESENHA!" handle="@rachavoleiporamor" />
        </div>
      </ArtCanvas>
    ),
    { width: ART.width, height: ART.height, fonts, headers: { "Cache-Control": "private, no-store", "Content-Disposition": `inline; filename="${filename}"` } },
  );
}
