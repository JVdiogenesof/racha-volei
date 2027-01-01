import "server-only";
import { ImageResponse } from "next/og";
import { teamBrandFor } from "@/lib/teamLogos";
import { ART, ArtCanvas, ArtFooter, ArtHeader, artDatePill, artTitle, type ArtAssets } from "./kit";

type Fonts = Awaited<ReturnType<typeof import("./kit").loadArtFonts>>;
type Common = { assets: ArtAssets; fonts: Fonts; filename: string };

const NO_STORE = { "Cache-Control": "private, no-store" };
const FALLBACK_ACCENTS = ["#f97316", "#c084fc", "#facc15", "#60a5fa", "#34d399", "#f472b6"];

const accentFor = (name: string, index: number) => teamBrandFor(name)?.accent ?? FALLBACK_ACCENTS[index % FALLBACK_ACCENTS.length]!;
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
/** Corta no código (bem mais rápido que reticências no gerador). */
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, Math.max(3, max - 1))}.` : text);
const shortName = (fullName: string, max: number) => clip(fullName.trim().split(/\s+/).slice(0, 2).join(" ").toUpperCase(), max);

function Avatar({ name, photo, size, accent }: { name: string; photo: string | null; size: number; accent: string }) {
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo} alt="" width={size} height={size} style={{ flexShrink: 0, borderRadius: 999, objectFit: "cover" }} />
  ) : (
    <div style={{ width: size, height: size, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 999, background: accent, color: "#0b0b14", fontSize: Math.round(size * 0.36), fontWeight: 900 }}>{initials(name)}</div>
  );
}

/* ------------------------------------------------------------------ Times */

export type TeamsArtData = {
  date: string;
  time: string | null;
  location: string | null;
  isPreTournament: boolean;
  teams: { id: string; teamNumber: number; name: string; members: { id: string; fullName: string; avatarUrl: string | null; isSetter: boolean }[] }[];
};

/** Todos os times numa imagem só: bloco colorido por time, com foto e nome de cada jogador. */
export function renderTeamsArt({ data, assets, fonts, filename }: Common & { data: TeamsArtData }) {
  const teams = data.teams.slice(0, 6);
  const total = data.teams.reduce((sum, team) => sum + team.members.length, 0);
  const columns = 2;
  const blockRows = Math.ceil(teams.length / columns);
  const maxMembers = Math.min(10, Math.max(1, ...teams.map((team) => team.members.length)));
  const gap = 16;
  const available = 1920 - 100 - 118 - 330 - 200 - 56;
  const blockH = Math.floor((available - gap * (blockRows - 1)) / blockRows);
  const headH = blockRows > 2 ? 58 : 76;
  const rowH = Math.max(34, Math.min(76, Math.floor((blockH - headH - 20) / maxMembers)));
  const photo = rowH - 12;
  const nameSize = Math.max(18, Math.round(rowH * 0.38));
  const width = Math.floor((ART.width - 96 - gap) / columns);

  return new ImageResponse(
    (
      <ArtCanvas tile={assets.tile}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "100px 48px 56px", position: "relative" }}>
          <ArtHeader logo={assets.logo} pill={artDatePill(data.date, data.time)} caption={data.location} />
          <span style={artTitle(230, { marginTop: 34, marginBottom: 6 })}>TIMES</span>
          <div style={{ display: "flex", alignItems: "center", marginBottom: 26 }}>
            <span style={{ fontSize: 30, fontWeight: 800, letterSpacing: 5, color: "#ede9fe" }}>{total} JOGADORES</span>
            {data.isPreTournament && <span style={{ marginLeft: 18, padding: "6px 16px", borderRadius: 8, background: ART.lime, color: "#1a2e05", fontSize: 22, fontWeight: 900, letterSpacing: 2 }}>PRÉ-TORNEIO</span>}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap, alignContent: "flex-start" }}>
            {teams.map((team, index) => {
              const accent = accentFor(team.name, index);
              return (
                <div key={team.id} style={{ width, height: blockH, display: "flex", flexDirection: "column", background: "rgba(29,11,82,.94)", borderRadius: 22, overflow: "hidden" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: headH, padding: "0 22px", background: accent, color: "#0b0b14" }}>
                    <span style={{ fontSize: Math.round(headH * 0.52), fontWeight: 900, letterSpacing: -1 }}>{clip((team.name || `TIME ${team.teamNumber}`).toUpperCase(), 14)}</span>
                    <span style={{ fontSize: Math.round(headH * 0.72), fontWeight: 900, lineHeight: 1 }}>{index + 1}</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", padding: "10px 18px 0" }}>
                    {team.members.slice(0, maxMembers).map((member) => (
                      <div key={member.id} style={{ display: "flex", alignItems: "center", height: rowH }}>
                        <Avatar name={member.fullName} photo={member.avatarUrl} size={photo} accent={accent} />
                        <span style={{ marginLeft: 12, fontSize: nameSize, fontWeight: 800, letterSpacing: -0.3 }}>{shortName(member.fullName, Math.floor((width - photo - 120) / (nameSize * 0.6)))}</span>
                        {member.isSetter && <span style={{ marginLeft: "auto", fontSize: Math.max(13, Math.round(nameSize * 0.6)), fontWeight: 900, color: ART.lime }}>LEV</span>}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ display: "flex", flex: 1 }} />
          <ArtFooter sponsors={assets.sponsors} cta="BORA PRO RACHA" handle="@rachavoleiporamor" />
        </div>
      </ArtCanvas>
    ),
    { width: ART.width, height: ART.height, fonts, headers: { ...NO_STORE, "Content-Disposition": `inline; filename="${filename}"` } },
  );
}

/* --------------------------------------------------------- Arte de um time */

export type TeamArtData = {
  mode: "escalacao" | "resultado";
  date: string;
  time: string | null;
  location: string | null;
  teamName: string;
  /** Marca "CAMPEÃO"/"VICE-CAMPEÃO" quando o time decidiu a final. */
  placement: string | null;
  wins: number;
  losses: number;
  lines: { opponent: string; won: boolean | null; score: string | null; stage: string | null }[];
  players: { id: string; fullName: string; avatarUrl: string | null; isSetter: boolean }[];
  /** Logo do time (data URL), quando existe. */
  teamLogo: string | null;
  accent: string;
};

export function renderTeamArt({ data, assets, fonts, filename }: Common & { data: TeamArtData }) {
  const result = data.mode === "resultado";
  const players = data.players.slice(0, 12);
  const rowsNeeded = Math.max(1, Math.ceil(players.length / 2));
  const rowH = Math.max(78, Math.min(118, Math.floor(640 / rowsNeeded) - 14));
  const colW = Math.floor((ART.width - 96 - 14) / 2);
  return new ImageResponse(
    (
      <ArtCanvas tile={assets.tile}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "100px 48px 56px", position: "relative" }}>
          <ArtHeader logo={assets.logo} pill={artDatePill(data.date, data.time)} caption={data.location} />
          <span style={{ marginTop: 40, fontSize: 32, fontWeight: 900, letterSpacing: 8, color: "#ede9fe" }}>{result ? (data.placement ?? "RESULTADO DO RACHA") : "ESCALAÇÃO DO RACHA"}</span>
          <span style={artTitle(150, { marginTop: 6 })}>{clip(data.teamName.toUpperCase(), 12)}</span>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", marginTop: 26, height: result && data.lines.length > 3 ? 320 : 440, borderRadius: 40, background: "rgba(29,11,82,.94)", border: `6px solid ${data.accent}` }}>
            {data.teamLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={data.teamLogo} alt="" width={Math.round((result && data.lines.length > 3 ? 270 : 380) * 1.24)} height={result && data.lines.length > 3 ? 270 : 380} style={{ objectFit: "contain" }} />
            ) : (
              <span style={{ fontSize: 110, fontWeight: 900, color: data.accent }}>{clip(data.teamName.toUpperCase(), 9)}</span>
            )}
          </div>

          {result ? (
            <div style={{ display: "flex", flexDirection: "column", marginTop: 24 }}>
              <div style={{ display: "flex", justifyContent: "center", alignItems: "baseline" }}>
                <span style={{ fontSize: 110, fontWeight: 900, color: "#bbf7d0" }}>{data.wins}V</span>
                <span style={{ margin: "0 24px", fontSize: 60, color: "rgba(255,255,255,.5)" }}>·</span>
                <span style={{ fontSize: 110, fontWeight: 900, color: "#fecaca" }}>{data.losses}D</span>
              </div>
              {data.lines.slice(0, 7).map((line, index) => (
                <div key={index} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 10, padding: "14px 24px", borderRadius: 18, background: "rgba(29,11,82,.94)", fontSize: 26, fontWeight: 800 }}>
                  <span>{line.stage ? `${line.stage} · ` : ""}vs {clip(line.opponent.toUpperCase(), 16)}</span>
                  <span style={{ color: line.won === null ? "#e2e8f0" : line.won ? "#bbf7d0" : "#fecaca" }}>{line.score ? `${line.score} · ` : ""}{line.won === null ? "EMPATE" : line.won ? "VITÓRIA" : "DERROTA"}</span>
                </div>
              ))}
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 20 }}>
                {players.map((player) => (
                  <span key={player.id} style={{ padding: "8px 16px", borderRadius: 999, background: "rgba(29,11,82,.9)", fontSize: 22, fontWeight: 800 }}>{shortName(player.fullName, 22)}</span>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 28 }}>
              {players.map((player) => (
                <div key={player.id} style={{ width: colW, height: rowH, display: "flex", alignItems: "center", padding: "0 14px", borderRadius: 999, background: "rgba(29,11,82,.94)", border: "1.5px solid rgba(255,255,255,.22)" }}>
                  <Avatar name={player.fullName} photo={player.avatarUrl} size={rowH - 20} accent={data.accent} />
                  <span style={{ marginLeft: 14, fontSize: Math.round(rowH * 0.36), fontWeight: 800, letterSpacing: -0.3 }}>{shortName(player.fullName, 16)}</span>
                  {player.isSetter && <span style={{ marginLeft: "auto", marginRight: 6, fontSize: 18, fontWeight: 900, color: ART.lime }}>LEV</span>}
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", flex: 1 }} />
          <ArtFooter sponsors={assets.sponsors} cta={result ? "OBRIGADO POR JOGAR!" : "BORA PRO RACHA"} handle="@rachavoleiporamor" />
        </div>
      </ArtCanvas>
    ),
    { width: ART.width, height: ART.height, fonts, headers: { ...NO_STORE, "Content-Disposition": `inline; filename="${filename}"` } },
  );
}

/* -------------------------------------------------------------- Confrontos */

export type ConfrontationArt = { id: string; stage: "group" | "final" | "third_place" | "normal"; teamA: string; teamB: string; scoreA: number | null; scoreB: number | null };
export type ConfrontationsArtData = {
  date: string;
  time: string | null;
  location: string | null;
  isPreTournament: boolean;
  isMiniTournament: boolean;
  confrontations: ConfrontationArt[];
  /** Ícones dos times (data URL), por nome. */
  icons: Record<string, string>;
};

function stageLabel(stage: ConfrontationArt["stage"], isMini: boolean) {
  if (stage === "final") return "FINAL";
  if (stage === "third_place") return isMini ? "DOIS ÚLTIMOS" : "3º LUGAR";
  if (stage === "group") return "FASE INICIAL";
  return "CONFRONTO";
}

export function renderConfrontationsArt({ data, assets, fonts, filename }: Common & { data: ConfrontationsArtData }) {
  const shown = data.confrontations.slice(0, 12);
  const compact = shown.length > 8;
  const rowH = Math.max(96, Math.min(150, Math.floor(1180 / Math.max(1, shown.length)) - 12));
  const hasScores = shown.some((match) => match.scoreA != null && match.scoreB != null);
  const format = data.isPreTournament ? "PRÉ-TORNEIO" : data.isMiniTournament ? "LIGA VPA" : "RACHA";
  const nameSize = compact ? 24 : 28;
  const icon = compact ? 50 : Math.min(72, Math.round(rowH * 0.46));
  return new ImageResponse(
    (
      <ArtCanvas tile={assets.tile}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "100px 48px 56px", position: "relative" }}>
          <ArtHeader logo={assets.logo} pill={artDatePill(data.date, data.time)} caption={data.location} />
          <span style={artTitle(134, { marginTop: 34, marginBottom: 8 })}>CONFRONTOS</span>
          <div style={{ display: "flex", alignItems: "center", marginBottom: 24 }}>
            <span style={{ fontSize: 30, fontWeight: 800, letterSpacing: 5, color: "#ede9fe" }}>{hasScores ? "TABELA ATUALIZADA" : "JOGOS CONFIRMADOS"} · {data.confrontations.length} {data.confrontations.length === 1 ? "JOGO" : "JOGOS"}</span>
            <span style={{ marginLeft: 18, padding: "6px 16px", borderRadius: 8, background: ART.lime, color: "#1a2e05", fontSize: 22, fontWeight: 900, letterSpacing: 2 }}>{format}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {shown.map((match, index) => {
              const hasScore = match.scoreA != null && match.scoreB != null;
              const final = match.stage === "final";
              return (
                <div key={match.id} style={{ height: rowH, display: "flex", alignItems: "center", marginBottom: 12, padding: "0 22px", borderRadius: 26, background: ART.deep, border: final ? `3px solid ${ART.gold}` : "1.5px solid rgba(255,255,255,.22)" }}>
                  <div style={{ width: 104, display: "flex", flexDirection: "column" }}>
                    <span style={{ fontSize: 15, fontWeight: 900, letterSpacing: 1.5, color: final ? ART.gold : "#c4b5fd" }}>{stageLabel(match.stage, data.isMiniTournament)}</span>
                    <span style={{ marginTop: 5, fontSize: 16, fontWeight: 700, color: "rgba(255,255,255,.55)" }}>JOGO {index + 1}</span>
                  </div>
                  <div style={{ width: 300, display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
                    <span style={{ fontSize: nameSize, fontWeight: 900, letterSpacing: -0.5, whiteSpace: "nowrap" }}>{clip(match.teamA.toUpperCase(), 13)}</span>
                    {data.icons[match.teamA] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={data.icons[match.teamA]} alt="" width={Math.round(icon * 2)} height={icon} style={{ marginLeft: 12, objectFit: "contain" }} />
                    )}
                  </div>
                  <div style={{ width: 170, display: "flex", justifyContent: "center" }}>
                    <span style={{ minWidth: hasScore ? 140 : 64, padding: "10px 12px", justifyContent: "center", whiteSpace: "nowrap", borderRadius: 16, background: hasScore ? "rgba(124,58,237,.9)" : "rgba(255,255,255,.14)", fontSize: compact ? 26 : 30, fontWeight: 900 }}>{hasScore ? `${match.scoreA} × ${match.scoreB}` : "VS"}</span>
                  </div>
                  <div style={{ width: 300, display: "flex", alignItems: "center" }}>
                    {data.icons[match.teamB] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={data.icons[match.teamB]} alt="" width={Math.round(icon * 2)} height={icon} style={{ marginRight: 12, objectFit: "contain" }} />
                    )}
                    <span style={{ fontSize: nameSize, fontWeight: 900, letterSpacing: -0.5, whiteSpace: "nowrap" }}>{clip(match.teamB.toUpperCase(), 13)}</span>
                  </div>
                </div>
              );
            })}
          </div>
          {data.confrontations.length > shown.length && <span style={{ marginTop: 6, fontSize: 22, fontWeight: 800, color: "#ede9fe" }}>+{data.confrontations.length - shown.length} confrontos na tabela completa</span>}
          <div style={{ display: "flex", flex: 1 }} />
          <ArtFooter sponsors={assets.sponsors} cta="QUEM VAI LEVAR ESSA?" handle="@rachavoleiporamor" />
        </div>
      </ArtCanvas>
    ),
    { width: ART.width, height: ART.height, fonts, headers: { ...NO_STORE, "Content-Disposition": `inline; filename="${filename}"` } },
  );
}
