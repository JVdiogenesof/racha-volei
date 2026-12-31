import { ImageResponse } from "next/og";
import type { VagaTicketData } from "@/components/VagaTicket";
import { VPA_INSTAGRAM_HANDLE } from "@/lib/brand";
import { rachaDayParts } from "@/lib/rachaDates";
import { rachaHour } from "@/lib/receiptFormat";

const INK = "#1b0b47";
const LIME = "#c6f432";
const BACK = "#5a30d6";

/** Anton e Inter (OFL) em public/fonts. Sem elas a arte sai na letra padrão. */
async function loadFonts(base: string) {
  const files = [
    { file: "Anton-Regular.ttf", name: "Anton", weight: 400 as const },
    { file: "Inter-Bold.otf", name: "Inter", weight: 700 as const },
  ];
  try {
    return await Promise.all(
      files.map(async ({ file, name, weight }) => {
        const response = await fetch(new URL(`/fonts/${file}`, base), { cache: "force-cache" });
        if (!response.ok || response.headers.get("content-type")?.includes("text/html")) throw new Error(file);
        return { name, data: await response.arrayBuffer(), weight, style: "normal" as const };
      }),
    );
  } catch {
    return [];
  }
}

function Field({ label, value, width, size = 64 }: { label: string; value: string; width: number; size?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width }}>
      <span style={{ fontSize: 30, color: "#5a4a86" }}>{label}</span>
      <span style={{ marginTop: 4, fontFamily: "Anton", fontSize: size, lineHeight: 1.15 }}>{value}</span>
    </div>
  );
}

/** O ingresso "Minha vaga" em 1080x1920, para o story: sem valor nem código do pagamento. */
export async function renderTicketImage(ticket: VagaTicketData, baseUrl: string) {
  const fonts = await loadFonts(baseUrl);
  const day = rachaDayParts(ticket.date);
  const name = ticket.playerName.toUpperCase();
  const bars = Array.from({ length: 46 }, (_, i) => 5 + ((i * 7) % 5) * 3);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", position: "relative", overflow: "hidden", background: BACK, color: INK, fontFamily: "Inter" }}>
        <div style={{ position: "absolute", left: -260, top: 160, width: 1600, height: 1600, borderRadius: 9999, background: "#6a40e6", display: "flex" }} />
        <div style={{ position: "absolute", left: 20, top: 440, width: 1040, height: 1040, borderRadius: 9999, background: "#7a52f2", display: "flex" }} />
        <span style={{ marginTop: 130, fontFamily: "Anton", fontSize: 104, color: "white" }}>TÔ DENTRO</span>

        <div style={{ position: "relative", display: "flex", flexDirection: "column", width: 820, marginTop: 40, borderRadius: 48, background: "white", overflow: "hidden", transform: "rotate(-2deg)" }}>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", padding: "44px 56px 40px", background: LIME }}>
            <span style={{ fontSize: 34 }}>Vôlei por Amor</span>
            <span style={{ fontFamily: "Anton", fontSize: 128, lineHeight: 1.08 }}>MINHA</span>
            <span style={{ fontFamily: "Anton", fontSize: 128, lineHeight: 1.08 }}>VAGA</span>
            <svg viewBox="-50 -50 100 100" width="250" height="250" style={{ position: "absolute", right: 48, top: 66 }} fill="none" stroke={BACK} strokeWidth="4" strokeLinecap="round">
              <circle r="47" fill="#fff" />
              <path d="M0 0C-4-20 6-38 22-41M0 0C18-10 38-4 45 11M0 0C-14 14-15 34-3 47M0 0C-20 4-38-4-44-17M-9-17C-22-26-28-34-29-37M19-7C22-24 34-32 37-29M-8 17C-24 16-36 24-38 28M8 9C12 24 24 32 34 33" />
            </svg>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", padding: "40px 56px 56px", rowGap: 30 }}>
            <Field label="Jogador(a)" value={name} width={708} size={name.length > 26 ? 44 : name.length > 18 ? 56 : 72} />
            <Field label={day.weekdayLong.charAt(0).toUpperCase() + day.weekdayLong.slice(1)} value={`${day.day} ${day.monthShort.toUpperCase()}`} width={354} />
            <Field label="Horário" value={rachaHour(ticket.time)?.toUpperCase() ?? "A DEFINIR"} width={354} />
            <Field label="Vaga" value={ticket.position ? `${ticket.position}º DE ${ticket.total}` : "NA LISTA"} width={354} />
            <Field label="Local" value={(ticket.location ?? "A definir").toUpperCase()} width={354} size={(ticket.location ?? "").length > 14 ? 38 : 56} />
          </div>
          <div style={{ position: "relative", display: "flex", flexDirection: "column", height: 270, padding: "34px 56px 0", borderTop: "6px dashed #b9a4ff" }}>
            <span style={{ fontFamily: "Anton", fontSize: 58, color: ticket.paid ? BACK : "#b34700" }}>{ticket.paid ? "VAGA GARANTIDA" : "FALTA PAGAR"}</span>
            <div style={{ display: "flex", width: 708, height: 96, marginTop: 14, overflow: "hidden" }}>
              {bars.map((width, i) => <div key={i} style={{ width, height: 96, marginRight: 5 + (i % 3) * 3, flexShrink: 0, background: INK, display: "flex" }} />)}
            </div>
            <div style={{ position: "absolute", left: -36, top: -39, width: 72, height: 72, borderRadius: 36, background: "#7a52f2", display: "flex" }} />
            <div style={{ position: "absolute", right: -36, top: -39, width: 72, height: 72, borderRadius: 36, background: "#7a52f2", display: "flex" }} />
          </div>
        </div>

        <span style={{ marginTop: 64, fontSize: 38, color: "white" }}>{VPA_INSTAGRAM_HANDLE}</span>
      </div>
    ),
    {
      width: 1080,
      height: 1920,
      ...(fonts.length ? { fonts } : {}),
      headers: { "Cache-Control": "private, no-store", "Content-Disposition": 'inline; filename="minha-vaga-story.png"' },
    },
  );
}
