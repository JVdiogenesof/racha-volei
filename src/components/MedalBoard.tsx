import { ArrowLeft, ChevronDown } from "lucide-react";
import Link from "@/components/AppLink";
import { Avatar } from "./Avatar";
import { BadgeIcon } from "./BadgeIcon";
import type { Badge } from "@/lib/badges";
import { anton } from "@/lib/displayFont";
import { medalPoints, type MedalRow } from "@/lib/medalBoard";
import { largePhoto } from "@/lib/photoUrl";
import css from "./MedalBoard.module.css";

const ROW_ICONS = 5;
const count = (total: number) => `${total} ${total === 1 ? "medalha" : "medalhas"}`;

/** Medalha gigante com a foto da pessoa, pendurada na barra do pódio. */
function Hanging({ row, place }: { row: MedalRow; place: 0 | 1 | 2 }) {
  const photo = largePhoto(row.avatarUrl);
  const first = row.fullName.trim().split(/\s+/)[0] ?? "";
  return (
    <li className={`${css.hanging} ${[css.gold, css.silver, css.bronze][place]}`}>
      <span className={css.ribbon} aria-hidden />
      <span className={css.disc}>
        <svg viewBox="0 0 100 100" aria-hidden className={css.edge}>
          {Array.from({ length: 24 }, (_, i) => {
            const angle = (i / 24) * Math.PI * 2;
            return <circle key={i} cx={(50 + Math.cos(angle) * 44).toFixed(1)} cy={(50 + Math.sin(angle) * 44).toFixed(1)} r="6" />;
          })}
          <circle cx="50" cy="50" r="45" />
        </svg>
        <span className={css.photo}>
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" referrerPolicy="no-referrer" decoding="async" />
          ) : (
            <span className={anton.className}>{first[0]?.toUpperCase()}</span>
          )}
        </span>
        <span className={`${css.place} ${anton.className}`}>{row.position}º</span>
      </span>
      <span className={`${css.name} ${anton.className}`}>{first}</span>
      <span className={css.points}>{row.points} pts</span>
      <span className={css.count}>{count(row.medals.length)}</span>
    </li>
  );
}

export function MedalBoard({ rows, catalog, currentProfileId }: { rows: MedalRow[]; catalog: Badge[]; currentProfileId: string }) {
  const mine = rows.find((row) => row.id === currentProfileId);
  const byValue = new Map<number, Badge[]>();
  for (const badge of catalog) {
    const points = medalPoints(badge);
    byValue.set(points, [...(byValue.get(points) ?? []), badge]);
  }
  const values = [...byValue.entries()].sort((a, b) => b[0] - a[0]);

  return (
    <div className={css.page}>
      <section className={css.stage} aria-label="Pódio de medalhas">
        <header className={css.head}>
          <Link href="/ranking" aria-label="Voltar para o ranking" className={css.back}><ArrowLeft className="h-5 w-5" strokeWidth={2.5} aria-hidden /></Link>
          <h1 className={anton.className}>Quadro de medalhas VPA</h1>
        </header>
        {rows.length > 0 ? (
          <ol className={css.podium}>
            {rows.slice(0, 3).map((row, index) => <Hanging key={row.id} row={row} place={index as 0 | 1 | 2} />)}
          </ol>
        ) : (
          <p className={css.empty}>Ninguém ganhou medalha ainda. As primeiras saem nos próximos torneios.</p>
        )}
        <p className={css.mine}>
          {mine ? <>Você está em <strong>{mine.position}º</strong> com <strong>{mine.points} pts</strong> e {count(mine.medals.length)}</> : "Você ainda não tem medalhas. Elas vêm dos torneios e eventos do VPA."}
        </p>
      </section>

      {rows.length > 0 && (
        <section className={css.table} aria-label="Quadro completo">
          {rows.map((row) => (
            <details key={row.id} className={css.row} data-me={row.id === currentProfileId || undefined}>
              <summary>
                <span className={`${css.position} ${anton.className}`}>{row.position}º</span>
                <Avatar src={row.avatarUrl} name={row.fullName} size="md" frame={row.avatarFrame} still />
                <span className={css.who}>
                  <strong>{row.fullName}</strong>
                  <span className={css.icons}>
                    {row.medals.slice(0, ROW_ICONS).map(({ badge }) => <span key={badge.id} aria-hidden><BadgeIcon badge={badge} size="xs" /></span>)}
                    {row.medals.length > ROW_ICONS && <small>+{row.medals.length - ROW_ICONS}</small>}
                    <span className="sr-only">{count(row.medals.length)}</span>
                  </span>
                </span>
                <span className={css.total}><b className={anton.className}>{row.points}</b> pts</span>
                <ChevronDown className={css.arrow} aria-hidden />
              </summary>
              <ul className={css.medals}>
                {row.medals.map(({ badge, points }) => (
                  <li key={badge.id}><BadgeIcon badge={badge} size="sm" /><span>{badge.title}</span><b>{points} pts</b></li>
                ))}
              </ul>
            </details>
          ))}
        </section>
      )}

      <details className={css.rules}>
        <summary>Quanto vale cada medalha <ChevronDown className={css.arrow} aria-hidden /></summary>
        <p>Título vale mais que pódio, e a Copa vale mais que tudo. No empate em pontos, fica na frente quem tem mais medalhas e, depois, mais presença nos rachas.</p>
        <dl>
          {values.map(([points, badges]) => (
            <div key={points}>
              <dt className={anton.className}>{points} pts</dt>
              <dd>{badges.map((badge) => <span key={badge.id}>{badge.title}</span>)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}
