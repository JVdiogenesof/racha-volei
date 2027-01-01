"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, X } from "lucide-react";
import Link from "@/components/AppLink";
import { markAlbumOpened } from "@/app/(app)/perfil/actions";
import type { PackItem } from "@/lib/album";
import { largePhoto } from "@/lib/photoUrl";
import { anton } from "@/lib/displayFont";
import css from "./AlbumBook.module.css";

export type AlbumSticker = {
  id: string;
  number: number;
  name: string;
  photo: string | null;
  me: boolean;
  rachas: number;
  wins: number;
  shines: number;
  lastDate: string | null;
};

const PER_PAGE = 12;
/** Figurinhas mostradas ao abrir o pacotinho; o primeiro de todos pode ter dezenas. */
const PACK_SHOWN = 9;
const TONES = [css.tone0, css.tone1, css.tone2, css.tone3, css.tone4, css.tone5];
const KIND_LABEL: Record<PackItem["kind"], string> = { nova: "Nova", brilhante: "Brilhante", repetida: "Repetida" };

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
const twoDigits = (number: number) => String(number).padStart(2, "0");
const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);
const dayMonth = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });

function StickerArt({ sticker, big = false }: { sticker: AlbumSticker; big?: boolean }) {
  const shiny = sticker.shines > 0;
  return (
    <span className={`${css.sticker} ${TONES[sticker.number % TONES.length]} ${shiny ? css.shiny : ""} ${big ? css.big : ""}`}>
      <span className={css.photo}>
        {sticker.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={largePhoto(sticker.photo, big ? 480 : 240) ?? ""} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" />
        ) : (
          <span className={anton.className}>{firstName(sticker.name)[0]?.toUpperCase()}</span>
        )}
      </span>
      <span className={`${css.caption} ${anton.className}`}>
        <span className={css.name}>{sticker.me ? "Você" : firstName(sticker.name)}</span>
        <span className={css.number}>{twoDigits(sticker.number)}</span>
      </span>
    </span>
  );
}

const noopSubscribe = () => () => {};

/** Tela por cima de tudo (fecha no Esc e trava a rolagem do fundo). */
function Overlay({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!mounted) return;
    const previous = document.body.style.overflow;
    const focused = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
      focused?.focus?.();
    };
  }, [mounted]);
  if (!mounted) return null;
  return createPortal(
    <div className={css.overlay} role="presentation" onClick={onClose}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} className={css.panel} onClick={(event) => event.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function StickerDetail({ sticker, collected, onClose }: { sticker: AlbumSticker; collected: number; onClose: () => void }) {
  const name = firstName(sticker.name);
  return (
    <Overlay label={sticker.me ? "Sua figurinha" : `Figurinha de ${sticker.name}`} onClose={onClose}>
      <button type="button" onClick={onClose} aria-label="Fechar" className={css.close}><X className="h-5 w-5" /></button>
      <div className={css.detailSticker}><StickerArt sticker={sticker} big /></div>
      <h2 className={`${css.detailTitle} ${anton.className}`}>{sticker.me ? "Sua figurinha" : `Você e ${name}`}</h2>
      {sticker.me ? (
        <p className={css.detailText}>Você já jogou no mesmo time de {collected} {plural(collected, "pessoa", "pessoas")}. Quem joga com você também ganha a sua figurinha.</p>
      ) : (
        <>
          <dl className={css.stats}>
            {([
              [sticker.rachas, plural(sticker.rachas, "racha no mesmo time", "rachas no mesmo time")],
              [sticker.wins, plural(sticker.wins, "vitória juntos", "vitórias juntos")],
              [sticker.shines, plural(sticker.shines, "vez Destaque", "vezes Destaque")],
            ] as const).map(([value, label]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className={anton.className}>{value}</dd>
              </div>
            ))}
          </dl>
          <p className={css.detailText}>
            {sticker.shines > 0 && <strong>Brilhante: {name} foi Destaque jogando no seu time. </strong>}
            {sticker.lastDate && `A última vez juntos foi em ${dayMonth(sticker.lastDate)}.`}
          </p>
        </>
      )}
      <Link href={`/jogadores?perfil=${sticker.id}`} className={css.primary}>{sticker.me ? "Ver meu cartão" : `Ver perfil de ${name}`}</Link>
    </Overlay>
  );
}

function PackOpening({ pack, byId, onCancel, onDone }: { pack: PackItem[]; byId: Map<string, AlbumSticker>; onCancel: () => void; onDone: () => void }) {
  const [torn, setTorn] = useState(false);
  const fresh = pack.filter((item) => item.kind !== "repetida").length;
  const shown = pack.slice(0, PACK_SHOWN);
  const title = fresh
    ? `${fresh} ${plural(fresh, "figurinha nova", "figurinhas novas")}`
    : `${pack.length} ${plural(pack.length, "repetida", "repetidas")}`;
  return (
    <Overlay label="Pacotinho de figurinhas" onClose={torn ? onDone : onCancel}>
      {!torn ? (
        <button type="button" onClick={() => setTorn(true)} className={css.packButton}>
          <Pack />
          <span className={`${css.packCall} ${anton.className}`}>Toque para rasgar</span>
        </button>
      ) : (
        <>
          <h2 className={`${css.packTitle} ${anton.className}`}>{title}</h2>
          <ul className={css.dealt}>
            {shown.map((item, index) => {
              const sticker = byId.get(item.id);
              if (!sticker) return null;
              return (
                <li key={item.id} style={{ animationDelay: `${index * 0.09}s` }}>
                  <StickerArt sticker={sticker} />
                  <span className={item.kind === "repetida" ? css.kindOld : css.kindNew}>{item.kind === "repetida" ? `${sticker.rachas} rachas juntos` : KIND_LABEL[item.kind]}</span>
                </li>
              );
            })}
          </ul>
          {pack.length > shown.length && <p className={css.packMore}>e mais {pack.length - shown.length} no álbum</p>}
          <button type="button" onClick={onDone} className={css.primary}>Colar no álbum</button>
        </>
      )}
    </Overlay>
  );
}

/** Desenho do pacotinho fechado. */
function Pack({ className = css.pack }: { className?: string }) {
  return (
    <span className={className} aria-hidden>
      <span className={`${css.packName} ${anton.className}`}>Pacotinho<br />VPA</span>
      <span className={css.packYear}>Temporada 2027</span>
    </span>
  );
}

export function AlbumBook({ stickers, total, pack: initialPack }: { stickers: AlbumSticker[]; total: number; pack: PackItem[] }) {
  const [onlyMine, setOnlyMine] = useState(stickers.length > 1);
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [pack, setPack] = useState(initialPack);
  const [opening, setOpening] = useState(false);
  const [justGlued, setJustGlued] = useState<Set<string>>(() => new Set());
  const [, startTransition] = useTransition();
  const book = useRef<HTMLElement>(null);

  const byId = useMemo(() => new Map(stickers.map((sticker) => [sticker.id, sticker])), [stickers]);
  const byNumber = useMemo(() => new Map(stickers.map((sticker) => [sticker.number, sticker])), [stickers]);
  /** Novas que ainda estão dentro do pacotinho fechado. */
  const waiting = useMemo(() => new Set(pack.filter((item) => item.kind === "nova").map((item) => item.id)), [pack]);
  // As suas: quem mais jogou com você primeiro.
  const mine = useMemo(
    () => stickers.filter((sticker) => !waiting.has(sticker.id)).sort((a, b) => Number(b.me) - Number(a.me) || b.rachas - a.rachas || a.number - b.number),
    [stickers, waiting],
  );

  const count = onlyMine ? mine.length : total;
  const pages = Math.max(1, Math.ceil(count / PER_PAGE));
  const current = Math.min(page, pages - 1);
  const slots = Array.from({ length: Math.min(PER_PAGE, count - current * PER_PAGE) }, (_, i) => {
    const index = current * PER_PAGE + i;
    return onlyMine ? { number: mine[index].number, sticker: mine[index] } : { number: index + 1, sticker: byNumber.get(index + 1) ?? null };
  });
  const open = openId ? byId.get(openId) ?? null : null;

  function turn(next: number) {
    setPage(next);
    book.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function glue() {
    setOpening(false);
    setJustGlued(new Set(pack.map((item) => item.id)));
    setPack([]);
    startTransition(async () => {
      try {
        await markAlbumOpened();
      } catch {
        // Sem marcar, o pacotinho só volta fechado na próxima visita.
      }
    });
  }

  return (
    <>
      {pack.length > 0 && (
        <button type="button" onClick={() => setOpening(true)} className={css.packBanner}>
          <Pack className={css.packMini} />
          <span>
            <strong className={anton.className}>Tem pacotinho para abrir</strong>
            <span>Veja quem jogou no seu time</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />
        </button>
      )}

      <section ref={book} className={css.book} aria-label="Álbum">
        <header className={css.cover}>
          <div className={css.coverTop}>
            <Link href="/perfil" aria-label="Voltar para Meu perfil"><ArrowLeft className="h-5 w-5" aria-hidden /></Link>
            <h1 className={anton.className}>Álbum VPA 2027</h1>
          </div>
          <span className={css.bar} aria-hidden><span style={{ width: `${total ? ((stickers.length - waiting.size) / total) * 100 : 0}%` }} /></span>
          <div className={css.tabs} role="group" aria-label="O que mostrar">
            {([[true, "Minhas"], [false, "Álbum todo"]] as const).map(([value, label]) => (
              <button key={label} type="button" aria-pressed={onlyMine === value} onClick={() => { setOnlyMine(value); setPage(0); }}>{label}</button>
            ))}
            <p>{stickers.length - waiting.size} de {total}<span className="sr-only"> figurinhas coladas</span></p>
          </div>
        </header>

        <ul className={css.grid}>
          {slots.map(({ number, sticker }) => (
            <li key={number}>
              {sticker && !waiting.has(sticker.id) ? (
                <button type="button" onClick={() => setOpenId(sticker.id)} aria-label={sticker.me ? "Sua figurinha" : `${sticker.name}, ${sticker.rachas} ${plural(sticker.rachas, "racha", "rachas")} no seu time${sticker.shines ? ", brilhante" : ""}`} className={`${css.slotButton} ${justGlued.has(sticker.id) ? css.glued : ""}`}>
                  <StickerArt sticker={sticker} />
                </button>
              ) : (
                <span className={css.empty}>
                  <span className={anton.className}>{twoDigits(number)}</span>
                  <span className="sr-only">{sticker ? "No pacotinho fechado" : "Falta colar"}</span>
                </span>
              )}
            </li>
          ))}
        </ul>

        {stickers.length <= 1 && <p className={css.hint}>Jogue um racha e as pessoas do seu time viram figurinhas aqui.</p>}

        {pages > 1 && (
          <nav className={css.pager} aria-label="Páginas do álbum">
            <button type="button" onClick={() => turn(current - 1)} disabled={current === 0} aria-label="Página anterior"><ChevronLeft className="h-5 w-5" /></button>
            <span className={anton.className}>Página {current + 1} de {pages}</span>
            <button type="button" onClick={() => turn(current + 1)} disabled={current === pages - 1} aria-label="Próxima página"><ChevronRight className="h-5 w-5" /></button>
          </nav>
        )}
      </section>

      {open && <StickerDetail sticker={open} collected={stickers.length - 1} onClose={() => setOpenId(null)} />}
      {opening && <PackOpening pack={pack} byId={byId} onCancel={() => setOpening(false)} onDone={glue} />}
    </>
  );
}
