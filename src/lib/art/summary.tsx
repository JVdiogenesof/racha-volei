import "server-only";
import { ImageResponse } from "next/og";
import type { EventHighlights, HighlightPerson } from "@/lib/eventHighlights";
import { ART, ArtCanvas, ArtFooter, artDatePill, artTitle, type ArtAssets } from "./kit";

type Fonts = Awaited<ReturnType<typeof import("./kit").loadArtFonts>>;

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, Math.max(3, max - 1))}.` : text);
const first = (fullName: string) => fullName.trim().split(/\s+/)[0] ?? fullName;

function Photo({ person, size, ring }: { person: HighlightPerson; size: number; ring?: string }) {
  const border = ring ? `${Math.max(4, Math.round(size * 0.045))}px solid ${ring}` : "3px solid #fff";
  return person.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={person.avatarUrl} alt="" width={size} height={size} style={{ flexShrink: 0, borderRadius: 999, objectFit: "cover", border }} />
  ) : (
    <div style={{ width: size, height: size, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 999, background: "linear-gradient(145deg,#8b5cf6,#3b1a9e)", border, fontSize: Math.round(size * 0.34), fontWeight: 900 }}>{initials(person.fullName)}</div>
  );
}

const Tag = ({ text, color = ART.lime, ink = "#1a2e05" }: { text: string; color?: string; ink?: string }) => (
  <span style={{ display: "flex", padding: "5px 14px", borderRadius: 8, background: color, color: ink, fontSize: 19, fontWeight: 900, letterSpacing: 2 }}>{text}</span>
);

const Card = ({ children, width, border }: { children: React.ReactNode; width?: number | string; border?: string }) => (
  <div style={{ width: width ?? "100%", display: "flex", flexDirection: "column", padding: "18px 22px", borderRadius: 26, background: "rgba(29,11,82,.94)", border: border ?? "1.5px solid rgba(255,255,255,.22)" }}>{children}</div>
);

export function renderSummaryArt({ data, assets, fonts, filename }: { data: EventHighlights; assets: ArtAssets; fonts: Fonts; filename: string }) {
  const { event } = data;
  const GAP = 16;
  const W = ART.width - 96;
  const half = Math.floor((W - GAP) / 2);
  const top = data.topWinners.slice(0, 3);
  const others = data.topWinners.slice(3, 6);
  const games: { label: string; game: NonNullable<EventHighlights["blowout"]>; color: string }[] = [];
  if (data.blowout) games.push({ label: "MAIOR LAVADA", game: data.blowout, color: "#fb7185" });
  if (data.closest) games.push({ label: "JOGO MAIS APERTADO", game: data.closest, color: "#38bdf8" });
  const stats = [`${data.playedCount} JOGADORES`, `${data.totalGames} ${data.totalGames === 1 ? "JOGO" : "JOGOS"}`, ...(data.totalPoints != null ? [`${data.totalPoints} PONTOS`] : [])];
  const bottomBlocks = [data.newcomers.length > 0, data.birthdays.length > 0].filter(Boolean).length;
  // Com poucos blocos sobra espaço: o pódio cresce para preencher a arte.
  const modules = (games.length > 0 ? 1 : 0) + (data.balance ? 1 : 0) + (data.risers.length > 0 ? 1 : 0) + (bottomBlocks > 0 ? 1 : 0);
  const scale = modules <= 1 ? 1.5 : modules === 2 ? 1.3 : modules === 3 ? 1.1 : 1;

  return new ImageResponse(
    (
      <ArtCanvas tile={assets.tile}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "210px 48px 40px", position: "relative" }}>
          {/* Cabeçalho compacto, dentro da área segura dos stories (o Instagram cobre o topo). */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 22 }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={assets.logo} alt="" width={104} height={104} style={{ objectFit: "contain" }} />
              <div style={{ display: "flex", flexDirection: "column", marginLeft: 18 }}>
                <span style={artTitle(100)}>RESUMO</span>
                <span style={{ display: "flex", fontSize: 25, fontWeight: 900, letterSpacing: 2, color: "#ede9fe", marginTop: 10 }}>{stats.join(" · ")}</span>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
              <span style={{ display: "flex", padding: "10px 22px", borderRadius: 999, background: "#fff", color: ART.ink, fontSize: 24, fontWeight: 900, letterSpacing: 2 }}>{artDatePill(event.date, event.time)}</span>
              {event.location && <span style={{ display: "flex", marginTop: 8, fontSize: 21, fontWeight: 700, color: "#ede9fe" }}>{clip(event.location, 26)}</span>}
            </div>
          </div>

          {/* Mais vitoriosos */}
          {top.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", marginBottom: GAP }}>
              <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-end", gap: GAP }}>
                {top.map((person, index) => {
                  const lead = index === 0;
                  const size = Math.round((lead ? 140 : 108) * scale);
                  return (
                    <div key={person.profileId} style={{ width: Math.floor((W - GAP * 2) / 3), display: "flex", flexDirection: "column", alignItems: "center", padding: "18px 8px 16px", borderRadius: 26, background: "rgba(29,11,82,.94)", border: lead ? `4px solid ${ART.gold}` : "1.5px solid rgba(255,255,255,.22)" }}>
                      <span style={{ fontSize: Math.round((lead ? 30 : 26) * scale), fontWeight: 900, color: lead ? ART.gold : "#c4b5fd", letterSpacing: 2 }}>{index + 1}º</span>
                      <div style={{ display: "flex", marginTop: 8 }}><Photo person={person} size={size} ring={lead ? ART.gold : undefined} /></div>
                      <span style={{ marginTop: 12, fontSize: Math.round((lead ? 36 : 30) * Math.min(scale, 1.3)), fontWeight: 900, letterSpacing: -0.5 }}>{clip(first(person.fullName).toUpperCase(), 9)}</span>
                      <span style={{ marginTop: 4, fontSize: 24, fontWeight: 800, color: "#ede9fe" }}>{person.wins} {person.wins === 1 ? "VITÓRIA" : "VITÓRIAS"}</span>
                      <div style={{ display: "flex", marginTop: 8, height: 30 }}>{person.unbeaten ? <Tag text="INVICTO" /> : null}</div>
                    </div>
                  );
                })}
              </div>
              {others.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, marginTop: 12 }}>
                  {others.map((person, index) => (
                    <span key={person.profileId} style={{ padding: "8px 18px", borderRadius: 999, background: "rgba(29,11,82,.94)", fontSize: 24, fontWeight: 800 }}>{index + 4}º {clip(first(person.fullName).toUpperCase(), 10)} · {person.wins}V</span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Prêmios de placar */}
          {games.length > 0 && (
            <div style={{ display: "flex", gap: GAP, marginBottom: GAP }}>
              {games.map(({ label, game, color }) => (
                <Card key={label} width={games.length === 1 ? "100%" : half} border={`2px solid ${color}`}>
                  <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: 3, color }}>{label}</span>
                  <span style={{ marginTop: 6, fontSize: 70, fontWeight: 900, lineHeight: 1, letterSpacing: -2 }}>{game.winnerScore} × {game.loserScore}</span>
                  <span style={{ display: "flex", marginTop: 8, fontSize: 25, fontWeight: 900 }}>{clip(game.winnerTeam.toUpperCase(), 22)}</span>
                  <span style={{ display: "flex", marginTop: 2, fontSize: 21, fontWeight: 700, color: "#ddd6fe" }}>venceu {clip(game.loserTeam.toUpperCase(), 22)}</span>
                  <span style={{ marginTop: 6, fontSize: 21, fontWeight: 700, color: "#ddd6fe" }}>{game.winners.slice(0, 4).join(", ")}{game.winners.length > 4 ? ` +${game.winners.length - 4}` : ""}</span>
                </Card>
              ))}
            </div>
          )}
          {data.balance && (() => {
            const wall = data.balance;
            const many = wall.people.length > 1;
            const photo = wall.people.length > 4 ? 104 : 112;
            const saldo = `${wall.balance > 0 ? "+" : ""}${wall.balance} pontos de saldo em ${wall.games} jogos`;
            const label = <span style={{ display: "flex", fontSize: 22, fontWeight: 900, letterSpacing: 3, color: "#a78bfa" }}>MELHOR SALDO DE PONTOS</span>;
            return (
              <div style={{ marginBottom: GAP, display: "flex", width: "100%" }}>
                <div style={{ width: "100%", display: "flex", flexDirection: "column", padding: "16px 22px", borderRadius: 26, background: "rgba(29,11,82,.94)", border: "2px solid #a78bfa" }}>
                  {many ? (
                    <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>
                      {label}
                      <div style={{ display: "flex", flexDirection: "row", justifyContent: "space-between", marginTop: 12, width: "100%" }}>
                        {wall.people.map((person) => (
                          <div key={person.profileId} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: Math.floor(100 / wall.people.length) + "%" }}>
                            <Photo person={person} size={photo} />
                            <span style={{ display: "flex", marginTop: 8, fontSize: 25, fontWeight: 900, letterSpacing: -0.5 }}>{clip(first(person.fullName).toUpperCase(), 9)}</span>
                          </div>
                        ))}
                      </div>
                      <span style={{ display: "flex", marginTop: 12, fontSize: 23, fontWeight: 700, color: "#ede9fe" }}>{saldo}</span>
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "row", alignItems: "center", width: "100%" }}>
                      <Photo person={wall.people[0]} size={104} />
                      <div style={{ display: "flex", flexDirection: "column", marginLeft: 20 }}>
                        {label}
                        <span style={{ display: "flex", marginTop: 2, fontSize: 40, fontWeight: 900, letterSpacing: -1 }}>{clip(wall.people[0].fullName.toUpperCase(), 20)}</span>
                        <span style={{ display: "flex", marginTop: 2, fontSize: 23, fontWeight: 700, color: "#ede9fe" }}>{saldo}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Quem mais subiu */}
          {data.risers.length > 0 && (
            <Card>
              <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: 3, color: ART.lime }}>QUEM MAIS SUBIU NO ÍNDICE</span>
              <div style={{ display: "flex", marginTop: 12, gap: 12 }}>
                {data.risers.map((person) => (
                  <div key={person.profileId} style={{ flex: 1, display: "flex", alignItems: "center" }}>
                    <Photo person={person} size={84} />
                    <div style={{ display: "flex", flexDirection: "column", marginLeft: 12 }}>
                      <span style={{ fontSize: 28, fontWeight: 900 }}>{clip(first(person.fullName).toUpperCase(), 8)}</span>
                      <span style={{ fontSize: 22, fontWeight: 800, color: ART.lime }}>▲ {person.positions} {person.positions === 1 ? "posição" : "posições"}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Estreantes e aniversariantes */}
          {bottomBlocks > 0 && (
            <div style={{ display: "flex", gap: GAP, marginTop: GAP }}>
              {data.newcomers.length > 0 && (
                <Card width={bottomBlocks === 2 ? half : "100%"}>
                  <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: 3, color: "#fbbf24" }}>{data.newcomers.length === 1 ? "ESTREANTE DO DIA" : "ESTREANTES DO DIA"}</span>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 12 }}>
                    {data.newcomers.slice(0, bottomBlocks === 2 ? 4 : 8).map((person) => (
                      <div key={person.profileId} style={{ display: "flex", alignItems: "center" }}>
                        <Photo person={person} size={56} />
                        <span style={{ marginLeft: 8, fontSize: 24, fontWeight: 800 }}>{clip(first(person.fullName).toUpperCase(), 9)}</span>
                      </div>
                    ))}
                    {data.newcomers.length > (bottomBlocks === 2 ? 4 : 8) && <span style={{ display: "flex", alignItems: "center", fontSize: 22, fontWeight: 800 }}>+{data.newcomers.length - (bottomBlocks === 2 ? 4 : 8)}</span>}
                  </div>
                </Card>
              )}
              {data.birthdays.length > 0 && (
                <Card width={bottomBlocks === 2 ? half : "100%"}>
                  <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: 3, color: "#f9a8d4" }}>{data.birthdays.length === 1 ? "ANIVERSARIANTE" : "ANIVERSARIANTES"}</span>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 12 }}>
                    {data.birthdays.slice(0, bottomBlocks === 2 ? 4 : 8).map((person) => (
                      <div key={person.profileId} style={{ display: "flex", alignItems: "center" }}>
                        <Photo person={person} size={56} />
                        <div style={{ display: "flex", flexDirection: "column", marginLeft: 8 }}>
                          <span style={{ fontSize: 24, fontWeight: 800 }}>{clip(first(person.fullName).toUpperCase(), 9)}</span>
                          <span style={{ fontSize: 18, fontWeight: 800, color: "#f9a8d4" }}>{person.exact ? "HOJE" : person.day}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          )}

          <div style={{ display: "flex", flex: 1 }} />
          <ArtFooter sponsors={assets.sponsors} cta="OBRIGADO POR JOGAR!" handle="@rachavoleiporamor" />
        </div>
      </ArtCanvas>
    ),
    { width: ART.width, height: ART.height, fonts, headers: { "Cache-Control": "private, no-store", "Content-Disposition": `inline; filename="${filename}"` } },
  );
}
