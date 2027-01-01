import Link from "@/components/AppLink";
import { BookHeart, Medal, Shirt } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { COIN_PATH } from "@/lib/coins";

const tile = "mz-bloco block transition active:scale-[0.97]";

const SMALL = [
  { href: "/medalhas", label: "Medalhas", icon: Medal, tone: "mz-azul" },
  { href: "/perfil/album", label: "Álbum", icon: BookHeart, tone: "mz-amarelo" },
  { href: "/perfil", label: "Vestiário", icon: Shirt, tone: "mz-laranja" },
];

/** Blocos da tela de início, logo depois do próximo racha: Índice, Loja com a missão, Medalhas, Álbum e Vestiário. */
export function HomeShortcuts({ position, coins, showStore, mission, avatarUrl, fullName }: {
  position: number | null;
  coins: number | null;
  showStore: boolean;
  mission: { played: number; goal: number } | null;
  avatarUrl: string | null;
  fullName: string;
}) {
  const played = mission ? Math.min(mission.played, mission.goal) : 0;
  const progress = mission && (
    <>
      <p className="mt-1.5 text-xs font-bold">{played >= mission.goal ? "Missão do mês cumprida" : `Missão: ${played} de ${mission.goal}`}</p>
      <span className="mt-1.5 flex gap-1" aria-hidden>
        {Array.from({ length: mission.goal }, (_, index) => (
          <i key={index} className={`h-2 flex-1 rounded-full ${index < played ? "bg-[#ffd23f]" : "bg-[#1b0b47]/45"}`} />
        ))}
      </span>
    </>
  );
  return (
    <div className="space-y-2">
      <div className={`grid gap-2 ${showStore || mission ? "grid-cols-2" : "grid-cols-1"}`}>
        <Link href="/ranking" aria-label={position !== null ? `Sua posição no Índice VPA: ${position}º` : "Ver Índice VPA"} className={`${tile} mz-coral flex min-h-[8.5rem] items-start justify-between gap-2 p-3.5`}>
          <span>
            <span className="block text-[13px] font-extrabold">Índice VPA</span>
            <span className="mz-titulo block text-[56px]">{position !== null ? `${position}º` : "—"}</span>
          </span>
          <span className="self-end"><Avatar src={avatarUrl} name={fullName} size="lg" still /></span>
        </Link>
        {(showStore || mission) && (
          <Link href={showStore ? COIN_PATH : `${COIN_PATH}?aba=missoes`} aria-label={coins !== null ? `Loja VPA: você tem ${coins} moedas` : "Abrir a Loja VPA"} className={`${tile} mz-roxo min-h-[8.5rem] p-3.5`}>
            <span className="block text-[13px] font-extrabold">{showStore ? "Loja" : "Missões"}</span>
            {showStore && (
              <span className="mt-1 flex items-center gap-2">
                <span className="mz-titulo text-[42px]">{coins ?? "—"}</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/moeda-vpa-icone-v3.webp" alt="" width={32} height={32} className="h-8 w-8" />
              </span>
            )}
            {progress}
          </Link>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {SMALL.map(({ href, label, icon: Icon, tone }) => (
          <Link key={href} href={href} className={`${tile} ${tone} flex min-h-24 flex-col justify-between p-3`}>
            <span className="text-[13px] font-extrabold leading-tight">{label}</span>
            <Icon className="h-9 w-9 self-center" strokeWidth={2} aria-hidden />
          </Link>
        ))}
      </div>
    </div>
  );
}
