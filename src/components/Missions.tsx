import Link from "next/link";
import { CalendarDays, Check, ChevronRight, Clock, Gem, Target, UserPlus, UserRoundCheck, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { COIN_PATH, type CoinSettings } from "@/lib/coins";
import type { MissionStatus } from "@/lib/missions";

function MonthBar({ played, goal }: { played: number; goal: number }) {
  return (
    <span className="mt-1.5 flex gap-1" aria-hidden>
      {Array.from({ length: goal }, (_, index) => (
        <span key={index} className={`h-2 flex-1 rounded-full ${index < played ? "bg-gradient-to-r from-amber-400 to-yellow-200" : "bg-white/15"}`} />
      ))}
    </span>
  );
}

/** No Início: só o andamento da missão do mês, com atalho para a lista completa. */
export function MissionHomeCard({ status, settings }: { status: MissionStatus; settings: CoinSettings }) {
  const played = Math.min(status.monthPlayed, settings.month_goal);
  return (
    <Link href={`${COIN_PATH}#missoes`} className="flex items-center gap-3 rounded-2xl border border-amber-300/30 bg-gradient-to-r from-amber-400/15 to-purple-500/10 px-3.5 py-3 transition active:scale-[0.99]">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-300/20 text-amber-200"><Target className="h-5 w-5" strokeWidth={2.4} aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-black text-white">Missão de {status.monthName}</span>
          <span className="shrink-0 text-xs font-black text-amber-200">{status.monthDone ? "Cumprida" : `+${settings.month_reward} moedas`}</span>
        </span>
        <MonthBar played={played} goal={settings.month_goal} />
        <span className="mt-1 block text-[11px] font-semibold text-white/60">{played} de {settings.month_goal} rachas no mês</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-white/35" aria-hidden />
    </Link>
  );
}

function Row({ icon: Icon, title, detail, value, done = false, children }: { icon: LucideIcon; title: string; detail: string; value: string; done?: boolean; children?: ReactNode }) {
  return (
    <li className="flex items-start gap-3 px-3.5 py-3">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${done ? "bg-emerald-400/20 text-emerald-200" : "bg-white/10 text-purple-200"}`}>
        {done ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden /> : <Icon className="h-4 w-4" aria-hidden />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-white">{title}</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-white/50">{detail}</p>
        {children}
      </div>
      <span className={`shrink-0 text-sm font-black tabular-nums ${done ? "text-emerald-200" : "text-amber-200"}`}>{value}</span>
    </li>
  );
}

/** Na tela das moedas: todas as missões, com o andamento de cada uma. */
export function MissionList({ status, settings }: { status: MissionStatus; settings: CoinSettings }) {
  const played = Math.min(status.monthPlayed, settings.month_goal);
  return (
    <section id="missoes" className="scroll-mt-24 space-y-2.5">
      <h2 className="text-base font-bold text-white">Missões</h2>
      <ul className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
        <Row icon={Target} title={`${settings.month_goal} rachas em ${status.monthName}`} detail={`Você jogou ${played} de ${settings.month_goal}. Vale uma vez em cada mês.`} value={`+${settings.month_reward}`} done={status.monthDone}>
          <MonthBar played={played} goal={settings.month_goal} />
        </Row>
        <Row icon={CalendarDays} title="Fim de semana completo" detail={`Jogue o sábado e o domingo seguinte.${status.weekends ? ` Neste mês, você completou ${status.weekends}.` : ""}`} value={`+${settings.weekend_reward}`} />
        <Row icon={Clock} title="Chegar no horário" detail="Vale quando a organização marca você na chamada do racha." value={`+${settings.punctual_reward}`} />
        <Row icon={UserPlus} title="Chamar uma pessoa nova" detail={`Vale quando ela jogar ${settings.referral_goal} rachas. Avise a organização que foi você quem chamou.`} value={`+${settings.referral_reward}`} />
        <Row icon={Gem} title="Conquista nova do Ouro para cima" detail={`Ouro +${settings.ach_gold}, Platina +${settings.ach_platinum}, Diamante +${settings.ach_diamond}, Rubi +${settings.ach_ruby}, Lendário +${settings.ach_legend}. As moedas caem quando você abre o perfil ou as conquistas.`} value={`até +${settings.ach_legend}`} />
        <Row icon={UserRoundCheck} title="Perfil completo" detail={status.profileDone ? "Foto, dados e autoavaliação em dia." : "Foto, telefone, nascimento e autoavaliação. Vale uma vez."} value={`+${settings.profile_reward}`} done={status.profileDone}>
          {!status.profileDone && (
            <span className="mt-1.5 flex flex-wrap gap-1.5">
              {status.profileMissing.map((item) => (
                <Link key={item.href} href={item.href} className="inline-flex min-h-9 items-center rounded-lg border border-amber-300/30 bg-amber-300/10 px-2.5 text-[11px] font-bold text-amber-100">Falta {item.label}</Link>
              ))}
            </span>
          )}
        </Row>
      </ul>
    </section>
  );
}
