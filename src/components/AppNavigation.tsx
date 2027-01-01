"use client";

import Link from "@/components/AppLink";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { useStickToViewportBottom } from "@/lib/useStickToViewportBottom";
import { reportError } from "@/lib/reportError";
import { Award, BookHeart, CalendarDays, ChevronDown, Clapperboard, Crown, HandHeart, History, Home, LayoutGrid, Medal, Megaphone, ShieldCheck, Shirt, TrendingUp, Trophy, Users } from "lucide-react";

type NavItem = { href: string; label: string; icon: ComponentType<{ className?: string; strokeWidth?: number }> };

/** Quadra com a escalação: ícone da Seleção do mês. */
function VolleyballCourtIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <path d="M12 4v16M3 12h18" />
      <path d="M9.5 4v16M14.5 4v16" strokeDasharray="1.5 2" opacity="0.65" />
    </svg>
  );
}

const MAIN: NavItem[] = [
  { href: "/", label: "Início", icon: Home },
  { href: "/racha", label: "Rachas", icon: CalendarDays },
  { href: "/ranking", label: "Ranking", icon: Award },
  { href: "/torneios-vpa", label: "Torneios", icon: Trophy },
];
const JOGADORES: NavItem = { href: "/jogadores", label: "Jogadores", icon: Users };
/** Armário com a camisa: ícone do vestiário (Meu perfil). */
function LockerIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="2.5" width="16" height="17" rx="2" />
      <path d="M7 19.5v2M17 19.5v2M12 5.5v1.2" />
      <path d="M9.6 7.2 7 9l1.3 2 1.2-.6V16h5v-5.6l1.2.6L17 9l-2.6-1.8c-.6 1-4.2 1-4.8 0Z" />
    </svg>
  );
}

/** Ficam em destaque no alto do menu "Mais". */
const FEATURED: (NavItem & { hint: string; tone: string })[] = [
  { href: "/perfil", label: "Vestiário", hint: "Meu perfil", icon: LockerIcon, tone: "bg-[#c6f432]" },
  { href: "/perfil/album", label: "Álbum", hint: "Figurinhas", icon: BookHeart, tone: "bg-[#ffd23f]" },
  { href: "/medalhas", label: "Medalhas", hint: "Quadro VPA", icon: Medal, tone: "bg-[#59c3f0]" },
  { href: "/hall-da-fama", label: "Hall da fama", hint: "Recordes", icon: Crown, tone: "bg-[#ff9a5c]" },
];
const MORE: NavItem[] = [
  { href: "/selecao-do-mes", label: "Seleção do mês", icon: VolleyballCourtIcon },
  { href: "/momentos", label: "Momentos", icon: Clapperboard },
  { href: "/apoiar", label: "Apoiar o VPA", icon: HandHeart },
  { href: "/camisas", label: "Camisas VPA", icon: Shirt },
  { href: "/avisos", label: "Avisos", icon: Megaphone },
  { href: "/historico", label: "Histórico", icon: History },
  { href: "/evolucao", label: "Evolução", icon: TrendingUp },
];
const ADMIN: NavItem = { href: "/admin/reserva", label: "Admin", icon: ShieldCheck };
/** Cores dos blocos do menu "Mais" no celular. */
const TILE: Record<string, string> = {
  "/jogadores": "bg-[#6d3bf0] text-white",
  "/selecao-do-mes": "bg-[#c6f432]",
  "/momentos": "bg-[#ff9a5c]",
  "/apoiar": "bg-[#59c3f0]",
  "/camisas": "bg-white",
  "/avisos": "bg-[#ff6b78]",
  "/historico": "bg-[#ffd23f]",
  "/evolucao": "bg-[#ff9a5c]",
  "/admin/reserva": "bg-[#3b2285] text-white",
};

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/perfil" && pathname.startsWith("/perfil/album")) return false;
  if (href === ADMIN.href) return pathname.startsWith("/admin");
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Badge({ count, className = "" }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return <span className={`absolute flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-black leading-none text-white ${className}`}>{count > 9 ? "9+" : count}</span>;
}

type NavProps = { badgeByHref: Record<string, number>; isOrganizer: boolean };

function moreItems(isOrganizer: boolean, includePlayers: boolean) {
  return [...(includePlayers ? [JOGADORES] : []), ...MORE, ...(isOrganizer ? [ADMIN] : [])];
}

/** Menu dentro do cabeçalho, em telas grandes. */
export function DesktopNav({ badgeByHref, isOrganizer }: NavProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const extras = [...FEATURED, ...moreItems(isOrganizer, false)];
  const moreActive = extras.some((item) => isActive(pathname, item.href));
  const moreBadge = extras.reduce((sum, item) => sum + (badgeByHref[item.href] ?? 0), 0);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  const itemClass = (active: boolean) =>
    `relative flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-bold transition ${active ? "bg-gradient-to-r from-purple-600 to-violet-500 text-white shadow-md shadow-purple-950/30" : "text-white/65 hover:bg-white/10 hover:text-white"}`;

  return (
    <nav aria-label="Navegação principal" className="hidden shrink-0 items-center gap-1 rounded-full border border-white/10 bg-black/10 p-1 lg:flex">
      {[...MAIN, JOGADORES].map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={itemClass(active)}>
            <item.icon className="h-4 w-4" strokeWidth={2} />
            {item.label}
            {!active && <Badge count={badgeByHref[item.href] ?? 0} className="-right-0.5 -top-0.5" />}
          </Link>
        );
      })}
      <div ref={ref} className="relative">
        <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-haspopup="menu" className={itemClass(moreActive)}>
          Mais
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
          <Badge count={moreBadge} className="-right-0.5 -top-0.5" />
        </button>
        {open && (
          <div role="menu" className="animate-toast-in absolute left-0 top-[calc(100%+0.6rem)] z-50 w-56 rounded-2xl border border-white/15 bg-[#171039]/95 p-2 shadow-2xl shadow-black/40 backdrop-blur-xl">
            {extras.map((item) => (
              <Link
                key={item.href}
                role="menuitem"
                href={item.href}
                onClick={() => setOpen(false)}
                className={`relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition hover:bg-white/10 ${item.href === ADMIN.href ? "text-red-200" : "text-white/80 hover:text-white"}`}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
                <Badge count={badgeByHref[item.href] ?? 0} className="right-2 top-2.5" />
              </Link>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
}

/** Ilha flutuante embaixo da tela no celular, na altura do polegar. */
export function BottomTabBar({ badgeByHref, isOrganizer }: NavProps) {
  const pathname = usePathname();
  const [sheet, setSheet] = useState(false);
  // O destaque anda já no toque, sem esperar a página nova carregar.
  const [pressed, setPressed] = useState<{ href: string; from: string; clicked: boolean } | null>(null);
  const navRef = useRef<HTMLElement>(null);
  useStickToViewportBottom(navRef);
  // Garantia da troca de tela: se o toque numa aba não levar a lugar nenhum
  // (app aberto há muito tempo, atualização no ar, navegação presa), abre a
  // página do zero em vez de deixar a pessoa parada na tela antiga.
  const fallback = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(fallback.current), [pathname]);
  function ensureArrival(href: string) {
    clearTimeout(fallback.current);
    if (href === pathname) return;
    const from = window.location.pathname;
    fallback.current = setTimeout(() => {
      if (window.location.pathname !== from) return;
      reportError("navegacao", `A tela não trocou de ${from} para ${href} em 5s`);
      window.location.assign(href);
    }, 5000);
  }
  // Encostou na aba e soltou fora dela (ou deslizou o dedo): o navegador não
  // conta como toque e nenhuma tela abre. Sem desfazer, o destaque ficava preso
  // na aba errada. O clique de verdade vem logo depois de soltar e cancela isto.
  const release = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    const undo = () => {
      clearTimeout(release.current);
      release.current = setTimeout(() => setPressed((current) => (current?.clicked ? current : null)), 250);
    };
    window.addEventListener("pointerup", undo);
    window.addEventListener("pointercancel", undo);
    return () => {
      clearTimeout(release.current);
      window.removeEventListener("pointerup", undo);
      window.removeEventListener("pointercancel", undo);
    };
  }, []);
  function follow(href: string) {
    setSheet(false);
    setPressed({ href, from: pathname, clicked: true });
    ensureArrival(href);
  }
  const extras = moreItems(isOrganizer, true);
  const moreActive = [...FEATURED, ...extras].some((item) => isActive(pathname, item.href));
  const moreBadge = [...FEATURED, ...extras].reduce((sum, item) => sum + (badgeByHref[item.href] ?? 0), 0);
  // Chegou em outra página: o toque já fez efeito (senão o botão Voltar acenderia a aba antiga).
  if (pressed && pressed.from !== pathname) setPressed(null);
  const pendingHref = pressed && pressed.from === pathname ? pressed.href : null;

  useEffect(() => {
    if (!sheet) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSheet(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [sheet]);

  const routeIndex = moreActive ? MAIN.length : MAIN.findIndex((item) => isActive(pathname, item.href));
  const pendingMain = MAIN.findIndex((item) => item.href === pendingHref);
  // Tela aberta pelo "Mais": o destaque continua nele enquanto ela carrega.
  const pendingIndex = pendingHref && pendingMain < 0 ? MAIN.length : pendingMain;
  const activeIndex = sheet ? MAIN.length : pendingIndex >= 0 ? pendingIndex : routeIndex;
  // Tocou numa aba e a tela nova ainda não chegou: o destaque mostra que está carregando.
  const loading = !sheet && pendingIndex >= 0 && pendingIndex !== routeIndex;
  // Conta cada mudança de aba para reiniciar a animação de "esticar" do destaque.
  const [shown, setShown] = useState({ index: activeIndex, moves: 0 });
  if (shown.index !== activeIndex) setShown({ index: activeIndex, moves: shown.moves + 1 });

  // Vibração curtinha onde o aparelho permite (o iPhone não deixa sites vibrarem).
  const buzz = () => navigator.vibrate?.(8);

  // O toque tem um efeito só (.tab-press, no CSS): o conteúdo afunda de leve e volta.
  const tabClass = "tab-item relative z-10 flex min-w-0 touch-manipulation select-none flex-col items-center justify-center rounded-full py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-white/70";
  const pressClass = "tab-press flex flex-col items-center gap-0.5";
  const iconClass = (active: boolean) => `tab-icon relative flex items-center justify-center ${active ? "is-active text-white" : "text-white/70"}`;
  const labelClass = (active: boolean) => `tab-label text-[10px] font-bold leading-none ${active ? "is-active text-white" : "text-white/60"}`;

  return (
    <div className="lg:hidden">
      {sheet && (
        <div className="fixed inset-0 z-[45] flex items-end bg-black/50 px-3 pb-[calc(5.25rem+env(safe-area-inset-bottom))] backdrop-blur-sm" role="presentation" onClick={(event) => event.target === event.currentTarget && setSheet(false)}>
          <div role="dialog" data-tap="clean" aria-label="Mais opções" className="animate-payment-sheet-in max-h-full w-full overflow-y-auto rounded-[2rem] bg-[#1b0b47] p-3 shadow-2xl shadow-black/60">
            <div className="mb-2 grid grid-cols-2 gap-2">
              {FEATURED.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => follow(item.href)}
                  aria-current={isActive(pathname, item.href) ? "page" : undefined}
                  className={`tab-item relative flex min-h-[4.25rem] touch-manipulation items-center gap-2 rounded-3xl px-3 text-[#1b0b47] ${item.tone} ${isActive(pathname, item.href) ? "ring-2 ring-white" : ""}`}
                >
                  <item.icon className="h-8 w-8 shrink-0" strokeWidth={2} />
                  <span className="min-w-0 leading-tight">
                    <span className="mz-titulo block whitespace-nowrap text-[17px]">{item.label}</span>
                    <span className="block text-xs font-bold">{item.hint}</span>
                  </span>
                  <Badge count={badgeByHref[item.href] ?? 0} className="right-1.5 top-1.5" />
                </Link>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {extras.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => follow(item.href)}
                  aria-current={isActive(pathname, item.href) ? "page" : undefined}
                  className={`tab-item relative flex min-h-[4.75rem] touch-manipulation flex-col justify-between gap-1.5 rounded-3xl px-3 py-2.5 text-[#1b0b47] ${TILE[item.href]} ${isActive(pathname, item.href) ? "ring-2 ring-white" : ""}`}
                >
                  <item.icon className="h-6 w-6" strokeWidth={2.2} />
                  <span className="text-[11px] font-black leading-tight">{item.label}</span>
                  <Badge count={badgeByHref[item.href] ?? 0} className="right-1.5 top-1.5" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
      <nav ref={navRef} data-tap="clean" aria-label="Navegação principal" className="fixed inset-x-3 touch-none bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-[46] transform-gpu mx-auto max-w-md rounded-full border border-white/15 bg-[#0c0722]/45 p-1 shadow-[0_12px_36px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-lg">
        <div className="relative grid grid-cols-5">
          {/* Destaque que desliza até a aba tocada */}
          <span
            aria-hidden
            className={`tab-indicator absolute inset-y-0 left-0 w-1/5 ${activeIndex < 0 ? "opacity-0" : "opacity-100"}`}
            style={{ transform: `translateX(${Math.max(0, activeIndex) * 100}%)` }}
          >
            <span
              key={shown.moves}
              className={`tab-indicator-blob absolute inset-0 overflow-hidden rounded-full bg-gradient-to-br from-purple-500 to-violet-600 shadow-lg shadow-purple-900/50 ${shown.moves ? "is-moving" : ""} ${loading ? "is-loading" : ""}`}
            />
          </span>
          {MAIN.map((item, index) => {
            const active = index === activeIndex;
            return (
              <Link
                key={item.href}
                href={item.href}
                onPointerDown={() => {
                  buzz();
                  setPressed({ href: item.href, from: pathname, clicked: false });
                }}
                onPointerCancel={() => setPressed(null)}
                onClick={() => follow(item.href)}
                aria-current={isActive(pathname, item.href) ? "page" : undefined}
                className={tabClass}
              >
                <span className={pressClass}>
                  <span className={iconClass(active)}>
                    <item.icon className="h-[18px] w-[18px]" strokeWidth={2.2} />
                    {!active && <Badge count={badgeByHref[item.href] ?? 0} className="-right-2.5 -top-1.5" />}
                  </span>
                  <span className={labelClass(active)}>{item.label}</span>
                </span>
              </Link>
            );
          })}
          <button type="button" onPointerDown={buzz} onClick={() => setSheet((value) => !value)} aria-expanded={sheet} className={tabClass}>
            <span className={pressClass}>
              <span className={iconClass(MAIN.length === activeIndex)}>
                <LayoutGrid className="h-[18px] w-[18px]" strokeWidth={2.2} />
                {!sheet && <Badge count={moreBadge} className="-right-2.5 -top-1.5" />}
              </span>
              <span className={labelClass(MAIN.length === activeIndex)}>Mais</span>
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}
