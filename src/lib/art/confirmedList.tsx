import "server-only";
import { ImageResponse } from "next/og";
import { AchievementEmblem, type EmblemTone, type GlyphId } from "@/components/AchievementEmblem";
import { expandElements } from "@/lib/expandElements";
import type { BannerId } from "@/lib/cosmetics";
import { ART, ArtCanvas, artTitle, type ArtAssets } from "./kit";

/**
 * Cor de cada banner do perfil, em degradê. O desenho completo do banner é um
 * SVG pesado: com 20 ou 30 cartões a imagem levaria dezenas de segundos, então
 * a arte da lista usa só a cor dominante.
 */
const BANNER_TINT: Record<string, string> = {
  quadra: "#f59e0b", praia: "#22d3ee", "por-do-sol": "#fb7185", vpa: "#c084fc", "logo-roxo": "#a78bfa", "logo-padrao": "#a78bfa",
  "logo-colorida": "#60a5fa", "logo-quadra": "#f59e0b", "ceu-azul": "#38bdf8", oceano: "#14b8a6", sakura: "#f9a8d4", doce: "#f9a8d4",
  neon: "#e879f9", noite: "#6366f1", tropical: "#34d399", trovoada: "#818cf8", fornalha: "#f97316", arena: "#f43f5e", podio: "#facc15",
  galaxia: "#8b5cf6", lendario: "#fbbf24", cidade: "#f472b6", ginasio: "#fb923c", aurora: "#2dd4bf", "logo-neon": "#e879f9",
  "logo-dourado": "#fbbf24", "loja-liga": "#d946ef", "loja-tesouro": "#fbbf24",
};
const bannerTint = (id: string) => BANNER_TINT[id] ?? "#a78bfa";

/** Uma pessoa na arte da lista: tudo já resolvido (foto em data URL, nível). */
export type ConfirmedArtPlayer = {
  id: string;
  fullName: string;
  photo: string | null;
  setter: boolean;
  level: { n: number; title: string };
  /** Medalhas em destaque do perfil (até 3). */
  medals: { glyph: GlyphId; tone: EmblemTone }[];
  banner: BannerId;
};

export type ConfirmedArtData = {
  weekday: string;
  dateLabel: string;
  timeLabel: string | null;
  location: string | null;
  players: ConfirmedArtPlayer[];
};

const COLUMNS = 2;
const GAP = 10;
const SIDE = 48;
const TOP = 100;
const BOTTOM = 56;
const SPONSORS_H = 72;
const HEADER_H = 270;
const MAX_CARD_H = 124;
const MIN_CARD_H = 62;
const GRID_W = ART.width - SIDE * 2;
const CARD_W = Math.floor((GRID_W - GAP * (COLUMNS - 1)) / COLUMNS);

/** Primeiro nome em maiúsculas, já cortado para caber (cortar no código é bem mais rápido que reticências no gerador). */
const shortName = (fullName: string, maxChars: number) => {
  const first = (fullName.trim().split(/\s+/)[0] ?? fullName).toUpperCase();
  return first.length > maxChars ? first.slice(0, Math.max(3, maxChars - 1)) + "." : first;
};
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");

/** Altura do cartão: o maior que cabe, para a lista caber inteira numa imagem só. */
export function confirmedCardHeight(count: number) {
  const rows = Math.max(1, Math.ceil(count / COLUMNS));
  const available = ART.height - TOP - HEADER_H - SPONSORS_H - 40 - BOTTOM;
  return Math.max(MIN_CARD_H, Math.min(MAX_CARD_H, Math.floor((available - GAP * (rows - 1)) / rows)));
}

function Card({ player, h }: { player: ConfirmedArtPlayer; h: number }) {
  const photo = h - 24;
  const bannerW = Math.round(CARD_W * 0.55);
  const nameSize = Math.round(h * 0.36);
  const chip = Math.max(13, Math.round(h * 0.15));
  const radius = Math.round(h * 0.26);
  const medalSize = Math.max(26, Math.round(h * 0.3));
  return (
    <div style={{ position: "relative", width: CARD_W, height: h, display: "flex", alignItems: "center", padding: "0 14px", borderRadius: radius, border: "1.5px solid rgba(255,255,255,.22)", background: ART.deep }}>
      <div style={{ position: "absolute", top: 0, right: 0, width: bannerW, height: h, display: "flex", borderRadius: `0 ${radius}px ${radius}px 0`, backgroundImage: `linear-gradient(90deg, rgba(29,11,82,0), ${bannerTint(player.banner)}99)` }} />
      {player.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={player.photo} alt="" width={photo} height={photo} style={{ flexShrink: 0, borderRadius: 999, objectFit: "cover", border: "3px solid #fff" }} />
      ) : (
        <div style={{ width: photo, height: photo, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 999, background: "linear-gradient(145deg,#8b5cf6,#3b1a9e)", border: "3px solid #fff", fontSize: Math.round(photo * 0.34), fontWeight: 900 }}>{initials(player.fullName)}</div>
      )}
      <div style={{ position: "relative", display: "flex", flexDirection: "column", marginLeft: 14, flex: 1 }}>
        <span style={{ fontSize: nameSize, fontWeight: 900, lineHeight: 1, letterSpacing: -1 }}>{shortName(player.fullName, Math.floor((CARD_W - photo - 70) / (nameSize * 0.62)))}</span>
        <div style={{ display: "flex", alignItems: "center", marginTop: Math.round(h * 0.09) }}>
          {player.setter && <span style={{ marginRight: 6, padding: "1px 8px", borderRadius: 6, background: ART.gold, color: "#2a1a00", fontSize: chip, fontWeight: 900 }}>LEV</span>}
          <span style={{ padding: "1px 10px", borderRadius: 999, background: "rgba(124,58,237,.85)", border: "1.5px solid rgba(221,214,254,.7)", fontSize: chip, fontWeight: 900 }}>NV {player.level.n}</span>
          {player.medals.slice(0, h >= 90 ? 3 : 2).map((medal, index) => (
            <div key={index} style={{ width: medalSize, height: medalSize, display: "flex", marginLeft: 5 }}>
              {expandElements(<AchievementEmblem glyph={medal.glyph} tone={medal.tone} shape="medal" size={medalSize} />)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

type RenderInput = {
  data: ConfirmedArtData;
  assets: ArtAssets;
  fonts: Awaited<ReturnType<typeof import("./kit").loadArtFonts>>;
  filename: string;
};

/** Uma imagem só: cabeçalho, todos os confirmados em cartões compactos e os patrocinadores. */
export function renderConfirmedArt({ data, assets, fonts, filename }: RenderInput) {
  const count = data.players.length;
  const h = confirmedCardHeight(count);
  const titleSize = count >= 100 ? 84 : 112;
  return new ImageResponse(
    (
      <ArtCanvas tile={assets.tile}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: `${TOP}px ${SIDE}px ${BOTTOM}px`, position: "relative" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={assets.logo} alt="" width={118} height={118} style={{ objectFit: "contain" }} />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
              <span style={{ padding: "12px 26px", borderRadius: 999, background: "#fff", color: ART.ink, fontSize: 28, fontWeight: 900, letterSpacing: 3, textTransform: "uppercase" }}>{data.weekday} · {data.dateLabel}{data.timeLabel ? ` · ${data.timeLabel}` : ""}</span>
              {data.location && <span style={{ marginTop: 10, fontSize: 24, fontWeight: 700, color: "#ede9fe" }}>{data.location}</span>}
            </div>
          </div>
          <span style={artTitle(titleSize, { marginTop: 22, marginBottom: 26 })}>{count} {count === 1 ? "CONFIRMADO" : "CONFIRMADOS"}</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: GAP, alignContent: "flex-start" }}>
            {data.players.map((player) => (
              <Card key={player.id} player={player} h={h} />
            ))}
          </div>
          <div style={{ display: "flex", flex: 1 }} />
          {assets.sponsors && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={assets.sponsors} alt="" width={GRID_W} height={SPONSORS_H} style={{ objectFit: "contain" }} />
          )}
        </div>
      </ArtCanvas>
    ),
    { width: ART.width, height: ART.height, fonts, headers: { "Cache-Control": "private, no-store", "Content-Disposition": `inline; filename="${filename}"` } },
  );
}
