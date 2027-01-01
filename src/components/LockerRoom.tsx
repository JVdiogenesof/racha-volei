import type { CSSProperties, ReactNode } from "react";
import Link from "@/components/AppLink";
import { Avatar } from "./Avatar";
import { LockerNumbers, type LockerNumbersProps } from "./LockerNumbers";
import { NicknameBadge } from "./NicknameBadge";
import { ProfileBannerArt } from "./ProfileBannerArt";
import { ProfileEffect } from "./ProfileEffect";
import { isBannerId, isEffectId } from "@/lib/cosmetics";
import type { Badge } from "@/lib/badges";
import { anton } from "@/lib/displayFont";
import css from "./LockerRoom.module.css";

/**
 * O vestiário da pessoa: no lugar do cartão e do menu "Meu VPA", cada objeto
 * abre uma parte do perfil. O desenho é um SVG só (sem imagens para baixar) e
 * muda com a pessoa: número e cor da camisa, troféus, medalhas e moedas.
 */
type Props = {
  fullName: string;
  avatarUrl: string | null;
  avatarFrame: string | null;
  nickname: string | null;
  banner: string | null;
  effect: string | null;
  isSetter: boolean;
  featuredBadges: Badge[];
  medalCount: number;
  achievementLevels: number;
  newAchievements: number;
  numbers: Omit<LockerNumbersProps, "children" | "className" | "style" | "shirt">;
  /** Só membro aprovado tem loja e álbum. */
  store: { href: string; label: string; coins: number | null } | null;
  album: { stickers: number; hasPack: boolean } | null;
};

const W = 390;
const H = 520;
const spot = (x: number, y: number, w: number, h: number): CSSProperties => ({
  left: `${(x / W) * 100}%`,
  top: `${(y / H) * 100}%`,
  width: `${(w / W) * 100}%`,
  height: `${(h / H) * 100}%`,
});

function Spot({ href, label, detail, news, box, children }: { href: string; label: string; detail?: string; news?: string | null; box: [number, number, number, number]; children?: ReactNode }) {
  return (
    <Link href={href} className={css.spot} style={spot(...box)}>
      {news && <span className={css.news}>{news}</span>}
      <span className={css.tag}>{label}{detail && <small>{detail}</small>}</span>
      {children}
    </Link>
  );
}

const SHIRT = "M42 0C50 16 78 16 86 0L122 20 110 52 96 45V132H32V45L18 52 6 20Z";

function Trophy({ x, y, s, won }: { x: number; y: number; s: number; won: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={won ? "#ffc928" : "none"} stroke={won ? "#8a5a00" : "#7f63d1"} strokeWidth="2" strokeDasharray={won ? undefined : "4 4"}>
      <path d="M-13-46H13V-32C13-20 6-14 0-14S-13-20-13-32Z" />
      <path d="M-13-42H-21C-21-30-17-26-11-25M13-42H21C21-30 17-26 11-25" fill="none" strokeWidth="3.5" />
      <path d="M-3-14H3V-7H-3ZM-11-7H11V0H-11Z" />
      {won && <path d="M-7-42V-32" stroke="#fff3c4" strokeWidth="4" strokeLinecap="round" />}
    </g>
  );
}

function Medal({ x, drop, badge, index }: { x: number; drop: number; badge: Badge | null; index: number }) {
  const ribbon = ["#ff5f6d", "#59c3f0", "#c6f432"][index];
  return (
    <g>
      <path d={`M${x - 9} 60L${x} ${60 + drop}L${x + 9} 60Z`} fill={badge ? ribbon : "none"} stroke={badge ? "none" : "#7f63d1"} strokeWidth="2" strokeDasharray="4 4" />
      <circle cx={x} cy={72 + drop} r="16" fill={badge ? "#ffc928" : "#3c1c94"} stroke={badge ? "#8a5a00" : "#7f63d1"} strokeWidth="2.5" strokeDasharray={badge ? undefined : "4 4"} />
      {badge && <text x={x} y={78 + drop} textAnchor="middle" fontSize="16">{badge.emoji}</text>}
    </g>
  );
}

export function LockerRoom({ fullName, avatarUrl, avatarFrame, nickname, banner, effect, isSetter, featuredBadges, medalCount, achievementLevels, newAchievements, numbers, store, album }: Props) {
  const first = fullName.trim().split(/\s+/)[0] ?? "";
  const medals = [0, 1, 2].map((index) => featuredBadges[index] ?? null);
  const shirt = { name: first, number: numbers.stats.attendance, isSetter };
  const shirtFill = isSetter ? "#c6f432" : "#7d3be8";
  const shirtInk = isSetter ? "#1b0b47" : "#fff";
  const nameWidth = Math.min(58, first.length * 8.5);

  return (
    <section className={css.room} aria-label="Meu vestiário">
      <header className={css.plate}>
        <div className={css.banner}><ProfileBannerArt id={isBannerId(banner) ? banner : "vpa"} /></div>
        <div className={css.person}>
          <Avatar src={avatarUrl} name={fullName} size="xl" frame={avatarFrame} ring="ring-white" />
          <div className="min-w-0 flex-1">
            <h2 className={anton.className}>{fullName}</h2>
            <p className="flex flex-wrap items-center gap-1.5">
              <NicknameBadge text={nickname} />
              <span>{isSetter ? "Levantador(a)" : "Jogador(a)"}</span>
            </p>
          </div>
        </div>
      </header>

      <div className={css.scene}>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className={anton.className}>
          {/* Parede de azulejo, luminária e chão */}
          <rect width={W} height="430" fill="#3c1c94" />
          <path d="M0 44H390M0 88H390M0 132H390M0 176H390M0 220H390M0 264H390M0 308H390M0 352H390M0 396H390M44 0V44M132 0V44M308 0V44M88 44V88M352 44V88M44 88V132M308 88V132M88 132V176M352 132V176M44 176V220M308 176V220M88 220V264M352 220V264M44 264V308M308 264V308M88 308V352M352 308V352M44 352V396M308 352V396" stroke="#4a27ab" strokeWidth="2" />
          <path d="M160 0H230L330 430H60Z" fill="#6a40d6" opacity=".38" />
          <rect x="150" width="90" height="9" rx="4" fill="#fff6c9" />
          <rect y="424" width={W} height="96" fill="#24104f" />
          <path d="M0 424H390" stroke="#5a30d6" strokeWidth="5" />
          <ellipse cx="195" cy="446" rx="130" ry="14" fill="#3c1c94" />

          {/* Prateleira dos troféus */}
          <Trophy x={32} y={106} s={0.82} won={achievementLevels >= 10} />
          <Trophy x={66} y={106} s={1.16} won={achievementLevels >= 1} />
          <Trophy x={99} y={106} s={0.72} won={achievementLevels >= 30} />
          <path d="M10 106H118V116H10Z" fill="#c67a3f" /><path d="M10 113H118V117H10Z" fill="#8a4b1f" />
          <path d="M22 117V128M106 117V128" stroke="#8a4b1f" strokeWidth="5" />

          {/* Prancheta da evolução */}
          <rect x="28" y="184" width="76" height="88" rx="6" fill="#c67a3f" />
          <rect x="35" y="196" width="62" height="70" fill="#fff" />
          <rect x="52" y="178" width="28" height="13" rx="4" fill="#d9d2ee" />
          <path d="M42 254L54 240 65 246 77 226 90 212" fill="none" stroke="#5a30d6" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M81 211L91 210 91 221" fill="none" stroke="#5a30d6" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />

          {/* Armário aberto */}
          <path d="M270 30L296 44V392L270 404Z" fill="#8f6bff" />
          <path d="M277 70L289 75M277 80L289 85M277 90L289 95" stroke="#5a30d6" strokeWidth="3" />
          <rect x="114" y="24" width="160" height="384" rx="8" fill="#5a30d6" />
          <rect x="123" y="58" width="142" height="342" rx="3" fill="#1b0b47" />
          <rect x="146" y="32" width="96" height="19" rx="4" fill="#fff" />
          <text x="194" y="47" textAnchor="middle" fontSize="14" fill="#1b0b47" textLength={first.length > 9 ? 84 : undefined} lengthAdjust="spacingAndGlyphs">{first.toUpperCase()}</text>
          <path d="M123 76H265" stroke="#d9d2ee" strokeWidth="6" />
          <path d="M194 76V86L166 102H222L194 86" fill="none" stroke="#d9d2ee" strokeWidth="4" strokeLinejoin="round" />
          <g transform="translate(130 96)">
            <path d={SHIRT} fill={shirtFill} stroke="#0d0626" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M42 0C50 16 78 16 86 0L79-3C72 8 56 8 49-3Z" fill={isSetter ? "#5a30d6" : "#c6f432"} />
            <path d="M84 45L96 45V132H78C84 104 86 74 84 45Z" fill="#0d0626" opacity=".16" />
            <text x="64" y="44" textAnchor="middle" fontSize="15" fill={shirtInk} textLength={first.length > 6 ? nameWidth : undefined} lengthAdjust="spacingAndGlyphs">{first.toUpperCase()}</text>
            <text x="64" y="100" textAnchor="middle" fontSize="54" fill={shirtInk}>{numbers.stats.attendance}</text>
          </g>
          {/* Toalha, garrafa e joelheiras na prateleira de baixo */}
          <path d="M123 318H265V326H123Z" fill="#8f6bff" />
          <rect x="134" y="290" width="58" height="13" rx="6" fill="#fff" /><rect x="134" y="304" width="58" height="14" rx="6" fill="#ff8fab" />
          <path d="M222 288H242L246 298V318H218V298Z" fill="#59c3f0" /><rect x="225" y="279" width="14" height="10" rx="2" fill="#fff" />
          <path d="M136 344C136 336 162 336 162 344L166 378C166 386 132 386 132 378Z" fill="#0d0626" stroke="#8f6bff" strokeWidth="2.5" /><circle cx="149" cy="361" r="8" fill="#8f6bff" />
          <path d="M174 352C174 344 200 344 200 352L204 380C204 388 170 388 170 380Z" fill="#0d0626" stroke="#8f6bff" strokeWidth="2.5" /><circle cx="187" cy="366" r="8" fill="#8f6bff" />

          {/* Medalhas no gancho */}
          <rect x="300" y="50" width="84" height="12" rx="4" fill="#c67a3f" />
          <Medal x={316} drop={30} badge={medals[1]} index={1} />
          <Medal x={368} drop={26} badge={medals[2]} index={2} />
          <Medal x={342} drop={52} badge={medals[0]} index={0} />

          {/* Flâmula */}
          <path d="M308 196H380L344 262Z" fill="#c6f432" /><path d="M304 190H384V198H304Z" fill="#c67a3f" />
          <text x="344" y="222" textAnchor="middle" fontSize="19" fill="#1b0b47">VPA</text>

          {/* Banco */}
          <path d="M20 398V462M96 398V462M300 398V462M372 398V462" stroke="#8a4b1f" strokeWidth="10" />
          <path d="M6 386H384V400H6Z" fill="#c67a3f" /><path d="M6 396H384V402H6Z" fill="#8a4b1f" />

          {album && (
            <g>
              <path d="M24 318L92 310V382L24 386Z" fill="#ffd23f" /><path d="M24 318L18 322V386H24Z" fill="#b98a00" />
              <path d="M24 318L92 310V336L24 346Z" fill="#6d28d9" />
              <text x="58" y="337" textAnchor="middle" fontSize="17" fill="#fff" transform="rotate(-6 58 332)">ÁLBUM</text>
              <rect x="34" y="352" width="20" height="26" fill="#fff" stroke="#1b0b47" strokeWidth="1.5" /><rect x="62" y="350" width="20" height="26" fill="#fff" stroke="#1b0b47" strokeWidth="1.5" />
              <circle cx="44" cy="361" r="6" fill="#ff8fab" /><circle cx="72" cy="359" r="6" fill="#59c3f0" />
              {album.hasPack && <g className={css.pack}><path d="M84 334L90 331 96 334 102 331 108 334V386L102 383 96 386 90 383 84 386Z" fill="#c6f432" stroke="#1b0b47" strokeWidth="2" /><text x="96" y="364" textAnchor="middle" fontSize="11" fill="#1b0b47">VPA</text></g>}
            </g>
          )}

          {store && (
            <g>
              <path d="M318 338C318 312 358 312 358 338" fill="none" stroke="#fff" strokeWidth="6" />
              <path d="M300 336H376C382 336 384 341 384 347V376C384 383 380 386 374 386H302C296 386 292 383 292 376V347C292 341 294 336 300 336Z" fill="#ff5f6d" />
              <path d="M292 352H384" stroke="#1b0b47" strokeWidth="3" /><rect x="326" y="346" width="24" height="13" rx="3" fill="#fff" />
              <circle cx="372" cy="376" r="12" fill="#ffc928" stroke="#8a5a00" strokeWidth="2.5" /><text x="372" y="381" textAnchor="middle" fontSize="13" fill="#8a5a00">V</text>
            </g>
          )}

          {/* Tênis e bola no chão */}
          <g stroke="#1b0b47" strokeWidth="2" strokeLinejoin="round">
            <path d="M136 442C146 448 154 446 160 438L188 456C196 460 198 464 196 470H134C130 460 132 450 136 442Z" fill="#fff" />
            <path d="M133 466H197V474H133Z" fill="#c6f432" /><path d="M160 446L170 452M154 452L164 458" stroke="#ff5f6d" strokeWidth="4" />
            <path d="M206 448C216 454 224 452 230 444L254 460C262 464 264 468 262 474H204C200 466 202 456 206 448Z" fill="#fff" />
            <path d="M203 470H263V478H203Z" fill="#c6f432" /><path d="M230 452L238 457M224 458L232 463" stroke="#ff5f6d" strokeWidth="4" />
          </g>
          <g transform="translate(332 470) scale(.44)" fill="none" stroke="#5a30d6" strokeWidth="4" strokeLinecap="round">
            <circle r="47" fill="#fff" />
            <path d="M0 0C-4-20 6-38 22-41M0 0C18-10 38-4 45 11M0 0C-14 14-15 34-3 47M0 0C-20 4-38-4-44-17M-9-17C-22-26-28-34-29-37M19-7C22-24 34-32 37-29M-8 17C-24 16-36 24-38 28M8 9C12 24 24 32 34 33" />
          </g>
        </svg>

        <Spot href="/perfil/conquistas" label="Conquistas" detail={String(achievementLevels)} news={newAchievements ? `${newAchievements} ${newAchievements === 1 ? "nova" : "novas"}` : null} box={[4, 40, 112, 114]} />
        <Spot href="/evolucao" label="Evolução" box={[14, 172, 100, 114]} />
        <Spot href="/perfil/medalhas" label="Medalhas" detail={String(medalCount)} box={[290, 40, 100, 144]} />
        <Spot href="/perfil/visual" label="Meu visual" box={[126, 416, 146, 98]} />
        {album && <Spot href="/perfil/album" label="Álbum" detail={album.hasPack ? undefined : String(album.stickers)} news={album.hasPack ? "Pacotinho" : null} box={[4, 312, 112, 122]} />}
        {store && <Spot href={store.href} label={store.label} detail={store.coins === null ? undefined : String(store.coins)} box={[280, 304, 110, 130]} />}
        <LockerNumbers {...numbers} shirt={shirt} className={css.spot} style={spot(122, 60, 146, 218)}>
          <span className={css.tag}>Meus números</span>
        </LockerNumbers>
        {isEffectId(effect) && <ProfileEffect id={effect} />}
      </div>
    </section>
  );
}
