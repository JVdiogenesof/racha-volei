/* eslint-disable @next/next/no-img-element */
import type { ReactNode } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import Link from "@/components/AppLink";
import { HallShareButton } from "./HallShareButton";
import {
  HALL_PATH, RECORD_TEXT, hallDate, hallName, holderNames, joinNames, myHall,
  type Hall, type HallClassic, type HallNews, type HallSet, type HallStep, type PersonalRecord, type TeamRecord,
} from "@/lib/hallOfFame";
import { anton } from "@/lib/displayFont";
import { largePhoto } from "@/lib/photoUrl";
import { teamIconWebFor } from "@/lib/teamLogos";
import css from "./Hall.module.css";

const font = anton.className;
const title = `mz-titulo ${font}`;

function Face({ hall, id, size, gold }: { hall: Hall; id: string; size: number; gold?: boolean }) {
  const person = hall.people.get(id);
  const photo = largePhoto(person?.photo ?? null, size > 60 ? 400 : 192);
  return (
    <span className={css.face} data-gold={gold || undefined} style={{ width: size, height: size }}>
      {photo ? <img src={photo} alt="" referrerPolicy="no-referrer" decoding="async" loading={size > 60 ? undefined : "lazy"} /> : <span className={font} style={{ fontSize: size * 0.4 }}>{person?.name.trim()[0]?.toUpperCase()}</span>}
    </span>
  );
}

/** Até duas fotos, uma por cima da outra. */
function Faces({ hall, holders, size }: { hall: Hall; holders: string[][]; size: number }) {
  return <span className={css.pair}>{holders.flat().slice(0, 2).map((id) => <Face key={id} hall={hall} id={id} size={size} />)}</span>;
}

function TeamLogo({ name, width }: { name: string; width: number }) {
  const icon = teamIconWebFor(name);
  return icon ? <img src={icon} alt={name} width={width} className={css.logo} /> : <strong>{name}</strong>;
}

/** Donos na luz e a marca gravada no pedestal. */
function Stage({ hall, holders, value, unit, children }: { hall: Hall; holders: string[][]; value: string; unit: string; children?: ReactNode }) {
  const people = holders.flat();
  const shown = people.slice(0, 3);
  const size = shown.length > 2 ? 88 : 120;
  return (
    <>
      <span className={css.lit}>
        {shown.map((id, index) => (
          <span key={id} className={css.star}>
            <Face hall={hall} id={id} size={size} gold />
            <span>{hallName(hall, id)}{index === 2 && people.length > 3 && ` e mais ${people.length - 3}`}</span>
          </span>
        ))}
      </span>
      <span className={css.plinth}>
        <span className={css.big}><b className={font}>{value}</b><span className={title}>{unit}</span></span>
        {children}
      </span>
    </>
  );
}

function Header({ back, children }: { back: string; children: ReactNode }) {
  return (
    <header className={css.head}>
      <Link href={back} aria-label="Voltar" className={css.back}><ArrowLeft className="h-5 w-5" strokeWidth={2.75} aria-hidden /></Link>
      <h1 className={title}>{children}</h1>
    </header>
  );
}

const TONE: Record<string, string> = { "rachas-seguidos": "mz-azul", dupla: "mz-lima", "rachas-sem-perder": "mz-laranja", "vitorias-seguidas": "mz-amarelo" };

function PersonalTile({ hall, record }: { hall: Hall; record: PersonalRecord }) {
  return (
    <Link href={`${HALL_PATH}/${record.id}`} className={`${css.tile} ${TONE[record.id]}`}>
      <span className={css.tileTop}><b className={font}>{record.value}</b><Faces hall={hall} holders={record.holders} size={46} /></span>
      <strong>{RECORD_TEXT[record.id].unit}</strong>
      <small>{holderNames(hall, record.holders)}</small>
    </Link>
  );
}

const STAGE: Record<string, string> = { final: "Final", third_place: "Disputa de 3º lugar", group: "Fase de grupos" };
const setPlace = (set: HallSet) => `${set.stage && STAGE[set.stage] ? `${STAGE[set.stage]} de` : "Racha de"} ${hallDate(set.date)}`;
const games = ({ wins: [a, b] }: HallClassic) => a + b;

/** Aviso de quem está mais perto, no pedestal do recorde principal. */
function chaseNote(hall: Hall, record: PersonalRecord) {
  const top = record.chasing[0]?.value;
  if (!top || top < record.value / 2) return RECORD_TEXT[record.id].rule;
  const close = record.chasing.filter((mark) => mark.value === top).map((mark) => mark.ids);
  return `${holderNames(hall, close)} ${close.length > 1 ? "estão" : "está"} com ${top}`;
}

export function HallHome({ hall, me }: { hall: Hall; me: string }) {
  const [hero, ...rest] = hall.personal;
  const [longest, widest] = hall.team.map((record) => record.sets[0]);
  const classic = hall.classics[0];
  const perfect = rest.find((record) => record.id === "rachas-sem-perder");
  const { owned } = myHall(hall, me);
  if (!hero) {
    return <div className={css.page}><Header back="/ranking">Hall da fama</Header><p className={css.rule}>Os recordes aparecem aqui depois dos primeiros rachas com resultado.</p></div>;
  }
  return (
    <div className={css.page}>
      <Header back="/ranking">Hall da fama</Header>
      <div className={css.cols}>
        <div className={css.col}>
          <Link href={`${HALL_PATH}/${hero.id}`} className={css.stage}>
            <Stage hall={hall} holders={hero.holders} value={String(hero.value)} unit={RECORD_TEXT[hero.id].unit}><span className={css.note}>{chaseNote(hall, hero)}</span></Stage>
          </Link>
          <div className={css.tiles}>{rest.filter((record) => record !== perfect).map((record) => <PersonalTile key={record.id} hall={hall} record={record} />)}</div>
          <Link href={`${HALL_PATH}/meus`} className={`${css.wide} ${css.mine} ${css.white}`}>
            <Face hall={hall} id={me} size={56} />
            <span className="min-w-0 flex-1">
              <h2 className={title}>Seus recordes</h2>
              <p>{owned.length ? `Você é dono de ${owned.length}. Veja o que dá para tomar` : "Veja o que falta para você entrar"}</p>
            </span>
            <ChevronRight className="h-6 w-6 shrink-0" strokeWidth={2.75} aria-hidden />
          </Link>
        </div>
        <div className={css.col}>
          {classic && (
            <Link href={`${HALL_PATH}/classico`} className={`${css.wide} mz-coral`}>
              <span className={css.versus}>
                <span><Face hall={hall} id={classic.ids[0]} size={62} />{hallName(hall, classic.ids[0])}</span>
                <span>O clássico do VPA<b className={title}>{classic.wins.join(" x ")}</b>{games(classic)} jogos frente a frente</span>
                <span><Face hall={hall} id={classic.ids[1]} size={62} />{hallName(hall, classic.ids[1])}</span>
              </span>
            </Link>
          )}
          {longest && (
            <Link href={`${HALL_PATH}/set-mais-longo`} className={`${css.wide} ${css.white}`}>
              <span className={css.versus}>
                <TeamLogo name={longest.teams[0]} width={66} />
                <span>O set mais longo<b className={title}>{longest.score.join(" x ")}</b>{setPlace(longest)}</span>
                <span><TeamLogo name={longest.teams[1]} width={66} /></span>
              </span>
            </Link>
          )}
          <div className={css.tiles}>
            {widest && (
              <Link href={`${HALL_PATH}/maior-diferenca`} className={`${css.tile} mz-amarelo`}>
                <span className={css.tileTop}><b className={font}>{widest.score[0] - widest.score[1]}</b><TeamLogo name={widest.teams[0]} width={58} /></span>
                <strong>pontos de diferença</strong>
                <small>{widest.teams[0]}, {widest.score.join(" x ")}</small>
              </Link>
            )}
            {perfect && <PersonalTile hall={hall} record={perfect} />}
          </div>
          {hall.founders && (
            <Link href={`${HALL_PATH}/fundadores`} className={`${css.wide} ${css.founders} ${css.purple}`}>
              <b className={font}>{hall.founders.ids.length}</b>
              <span><span className={`${title} block text-[28px]`}>Fundadores</span><span className={css.note}>Quem jogou o primeiro racha, em {hallDate(hall.founders.date)}</span></span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

const HOW: Record<HallStep["how"], [string, string]> = { marcou: ["marcou", "marcaram"], tomou: ["tomou", "tomaram"], igualou: ["igualou", "igualaram"], aumentou: ["aumentou", "aumentaram"] };

export function PersonalRecordView({ hall, record }: { hall: Hall; record: PersonalRecord }) {
  const text = RECORD_TEXT[record.id];
  const running = record.id === "vitorias-seguidas" || record.id === "rachas-seguidos";
  return (
    <div className={css.page}>
      <Header back={HALL_PATH}>{text.title}</Header>
      <div className={css.cols}>
        <div className={css.col}>
          <section className={css.stage}><Stage hall={hall} holders={record.holders} value={String(record.value)} unit={text.unit} /></section>
          <HallShareButton query={`recorde=${record.id}`} filename={record.id} className="!bg-[#c6f432]">Compartilhar o recorde</HallShareButton>
          <p className={css.rule}>{text.rule} Quem empata divide o recorde.</p>
        </div>
        <div className={css.col}>
          {record.chasing.length > 0 && (
            <section className={`${css.panel} mz-lima`}>
              <h2 className={title}>{running ? "Quem está chegando" : "Logo atrás"}</h2>
              {record.chasing.map((mark) => (
                <div key={mark.ids.join()} className={`${css.goal} flex items-center gap-2.5`}>
                  <Faces hall={hall} holders={[mark.ids]} size={42} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2 text-[14.5px] font-extrabold leading-snug"><span>{joinNames(mark.ids.map((id) => hallName(hall, id)))}</span><span className="whitespace-nowrap">{mark.value} de {record.value}</span></div>
                    <div className={css.bar}><i style={{ width: `${(mark.value / record.value) * 100}%` }} /></div>
                  </div>
                </div>
              ))}
            </section>
          )}
          <section className={`${css.panel} ${css.white}`}>
            <h2 className={title}>Quem já foi dono</h2>
            <ul className={css.list}>
              {record.history.slice(-5).reverse().map((step) => (
                <li key={`${step.date}${step.value}${step.how}`}>
                  <Faces hall={hall} holders={step.holders} size={46} />
                  <div><strong>{holderNames(hall, step.holders)}</strong><small>{HOW[step.how][step.holders.flat().length > 1 ? 1 : 0]} em {hallDate(step.date)}</small></div>
                  <b className={font}>{step.value}</b>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

export function TeamRecordView({ record }: { record: TeamRecord }) {
  const text = RECORD_TEXT[record.id];
  const [top, ...rest] = record.sets;
  const gap = (set: HallSet) => set.score[0] - set.score[1];
  const wide = record.id === "maior-diferenca";
  return (
    <div className={css.page}>
      <Header back={HALL_PATH}>{text.title}</Header>
      <div className={css.cols}>
        <div className={css.col}>
          <section className={`${css.wide} mz-amarelo`}>
            <div className={css.versus}>
              <span><TeamLogo name={top.teams[0]} width={82} />{top.teams[0]}</span>
              <span><b className={title}>{top.score.join(" x ")}</b></span>
              <span><TeamLogo name={top.teams[1]} width={82} />{top.teams[1]}</span>
            </div>
            <p className={`${css.note} mt-2 text-center`}>{setPlace(top)}{wide && `, ${gap(top)} pontos de diferença`}</p>
          </section>
          <HallShareButton query={`recorde=${record.id}`} filename={record.id} className="!bg-[#c6f432]">Compartilhar o recorde</HallShareButton>
          <p className={css.rule}>{text.rule} No empate, vale quem fez primeiro.</p>
        </div>
        {rest.length > 0 && (
          <section className={`${css.panel} ${css.white}`}>
            <h2 className={title}>Logo atrás</h2>
            <ul className={css.list}>
              {rest.map((set, index) => (
                <li key={index}>
                  <TeamLogo name={set.teams[0]} width={54} />
                  <div><strong>{set.teams.join(" x ")}</strong><small>{setPlace(set)}</small></div>
                  <b className={font}>{wide ? gap(set) : set.score.join(" x ")}</b>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

export function ClassicsView({ hall }: { hall: Hall }) {
  const [top, ...rest] = hall.classics;
  return (
    <div className={css.page}>
      <Header back={HALL_PATH}>O clássico do VPA</Header>
      <div className={css.cols}>
        <div className={css.col}>
          <section className={`${css.wide} mz-coral`}>
            <div className={css.versus}>
              <span><Face hall={hall} id={top.ids[0]} size={84} />{hallName(hall, top.ids[0])}</span>
              <span><b className={title}>{top.wins.join(" x ")}</b>{games(top)} jogos</span>
              <span><Face hall={hall} id={top.ids[1]} size={84} />{hallName(hall, top.ids[1])}</span>
            </div>
          </section>
          <p className={css.rule}>As duas pessoas que mais jogaram uma contra a outra. O placar mostra quantas vezes cada uma venceu.</p>
        </div>
        {rest.length > 0 && (
          <section className={`${css.panel} ${css.white}`}>
            <h2 className={title}>Outros clássicos</h2>
            <ul className={css.list}>
              {rest.map((classic) => (
                <li key={classic.ids.join()}>
                  <Faces hall={hall} holders={[classic.ids]} size={46} />
                  <div><strong>{classic.ids.map((id) => hallName(hall, id)).join(" x ")}</strong><small>{games(classic)} jogos</small></div>
                  <b className={font}>{classic.wins.join(" x ")}</b>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

export function FoundersView({ hall, founders }: { hall: Hall; founders: NonNullable<Hall["founders"]> }) {
  return (
    <div className={css.page}>
      <Header back={HALL_PATH}>Fundadores</Header>
      <section className={`${css.panel} ${css.purple}`}>
        <p className={css.note}>{founders.ids.length} pessoas jogaram o primeiro racha, em {hallDate(founders.date)}.</p>
        <ul className={css.crowd}>
          {[...founders.ids].sort((a, b) => hallName(hall, a).localeCompare(hallName(hall, b), "pt-BR")).map((id) => <li key={id}><Face hall={hall} id={id} size={72} gold />{hallName(hall, id)}</li>)}
        </ul>
      </section>
    </div>
  );
}

export function MyHallView({ hall, me }: { hall: Hall; me: string }) {
  const { owned, goals, classic, founder } = myHall(hall, me);
  return (
    <div className={css.page}>
      <Header back={HALL_PATH}>Seus recordes</Header>
      <div className={css.cols}>
        <div className={css.col}>
          {owned.map((record) => (
            <Link key={record.id} href={`${HALL_PATH}/${record.id}`} className={`${css.wide} ${css.mine} ${TONE[record.id]}`}>
              <span className="min-w-0 flex-1">
                <span className={css.big}><b className={font}>{record.value}</b><span className={title}>{RECORD_TEXT[record.id].unit}</span></span>
                {(record.mates.length > 0 || record.others.length > 0) && (
                  <span className={css.note}>{[record.mates.length && `Com ${joinNames(record.mates.map((id) => hallName(hall, id)))}`, record.others.length && `Dividido com ${holderNames(hall, record.others)}`].filter(Boolean).join(". ")}</span>
                )}
              </span>
              <Face hall={hall} id={me} size={84} />
            </Link>
          ))}
          {!owned.length && (
            <section className={`${css.wide} ${css.mine} mz-azul`}>
              <Face hall={hall} id={me} size={72} />
              <div><h2 className={title}>Sua vez vai chegar</h2><p>Você ainda não tem um recorde. Veja de qual está mais perto.</p></div>
            </section>
          )}
          {classic && (
            <Link href={`${HALL_PATH}/classico`} className={`${css.wide} mz-coral`}>
              <span className={css.note}>Você está no clássico do VPA</span>
              <span className={`${title} block text-[clamp(23px,7.4vw,32px)]`}>{hallName(hall, classic.ids[0])} {classic.wins.join(" x ")} {hallName(hall, classic.ids[1])}</span>
            </Link>
          )}
          {founder && hall.founders && (
            <Link href={`${HALL_PATH}/fundadores`} className={`${css.wide} ${css.white}`}>
              <span className={`${title} block text-[25px]`}>Você é fundador</span>
              <span className={css.note}>Jogou o primeiro racha, em {hallDate(hall.founders.date)}</span>
            </Link>
          )}
        </div>
        <div className={css.col}>
          {goals.length > 0 && (
            <section className={`${css.panel} ${css.purple}`}>
              <h2 className={title}>O que dá para tomar</h2>
              {goals.map((goal) => (
                <div key={goal.id} className={css.goal}>
                  <div><span>{RECORD_TEXT[goal.id].title}</span><b className={font}>{goal.mine} de {goal.value}</b></div>
                  <small>{goal.mate ? `com ${hallName(hall, goal.mate)}` : goal.mine ? `sua melhor marca é ${goal.mine}` : "você ainda não tem marca"}</small>
                  <div className={css.bar}><i style={{ width: `${(goal.mine / goal.value) * 100}%` }} /></div>
                </div>
              ))}
            </section>
          )}
          {owned.length > 0 && <HallShareButton query="meus=1" filename="meus-recordes" className="!bg-[#c6f432]">Compartilhar meus recordes</HallShareButton>}
        </div>
      </div>
    </div>
  );
}

/** Card do Início na semana em que um recorde cai. */
export function HallNewsCard({ hall, news }: { hall: Hall; news: HallNews[] }) {
  const [first, ...more] = news;
  const score = first.value.includes("x");
  return (
    <section className={`${css.stage} ${css.news}`}>
      <h2 className={title}>{first.how === "igualou" ? "Recorde igualado" : "Caiu um recorde"}</h2>
      {first.teams.length > 0 && <div className={css.lit}>{first.teams.map((team) => <span key={team} className={css.star}><TeamLogo name={team} width={120} /><span>{team}</span></span>)}</div>}
      {first.holders.length > 0 ? (
        <Stage hall={hall} holders={first.holders} value={first.value} unit={first.unit}><NewsFooter news={first} more={more.length} /></Stage>
      ) : (
        <div className={css.plinth}>
          <div className={score ? "" : css.big}><b className={`${title} block text-[56px]`}>{first.value}</b><span className={`${title} block text-[25px]`}>{first.unit}</span></div>
          <NewsFooter news={first} more={more.length} />
        </div>
      )}
    </section>
  );
}

function NewsFooter({ news, more }: { news: HallNews; more: number }) {
  return (
    <>
      <span className={css.note}>{news.before}{more > 0 && `. E mais ${more} ${more > 1 ? "recordes caíram ou foram igualados" : "recorde caiu ou foi igualado"}`}</span>
      <span className={css.newsActions}>
        <Link href={HALL_PATH} className="mz-botao text-sm">Ver o hall</Link>
        <HallShareButton query={`recorde=${news.id}`} filename={news.id} className="mz-botao-claro text-sm">Compartilhar</HallShareButton>
      </span>
    </>
  );
}
