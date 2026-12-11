import Link from "@/components/AppLink";
import { CalendarDays, Check, ChevronDown, Clock, Gem, Target, UserPlus, UserRoundCheck, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { CoinSettings } from "@/lib/coins";
import type { MissionStatus } from "@/lib/missions";

/** Uma linha por missão; a explicação só aparece quando a pessoa toca. */
function Row({ icon: Icon, title, hint, value, done = false, bar, children }: { icon: LucideIcon; title: string; hint: string; value: string; done?: boolean; bar?: ReactNode; children: ReactNode }) {
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2.5 px-3 py-2 [&::-webkit-details-marker]:hidden">
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${done ? "bg-emerald-400/20 text-emerald-200" : "bg-white/10 text-purple-200"}`}>
            {done ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden /> : <Icon className="h-4 w-4" aria-hidden />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-bold leading-tight text-white">{title}</span>
            <span className={`block truncate text-[11px] leading-tight ${done ? "text-emerald-200/80" : "text-white/50"}`}>{hint}</span>
            {bar}
          </span>
          <span className={`shrink-0 text-sm font-black tabular-nums ${done ? "text-emerald-200" : "text-amber-200"}`}>{value}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-white/30 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="px-3 pb-3 pl-[3.6rem] text-xs leading-relaxed text-white/60">{children}</div>
      </details>
    </li>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 px-0.5 text-[11px] font-black uppercase tracking-[0.12em] text-white/45">{title}</h2>
      <ul className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">{children}</ul>
    </section>
  );
}

/** Na tela das moedas: todas as missões, com o andamento de cada uma. */
export function MissionList({ status, settings }: { status: MissionStatus; settings: CoinSettings }) {
  const played = Math.min(status.monthPlayed, settings.month_goal);
  return (
    <div className="space-y-3">
      <Group title="Nos rachas">
        <Row
          icon={Target}
          title={`${settings.month_goal} rachas em ${status.monthName}`}
          hint={status.monthDone ? "Cumprida" : `${played} de ${settings.month_goal}`}
          value={`+${settings.month_reward}`}
          done={status.monthDone}
          bar={
            <span className="mt-1 flex gap-1" aria-hidden>
              {Array.from({ length: settings.month_goal }, (_, index) => (
                <span key={index} className={`h-1.5 flex-1 rounded-full ${index < played ? "bg-gradient-to-r from-amber-400 to-yellow-200" : "bg-white/15"}`} />
              ))}
            </span>
          }
        >
          Vale uma vez em cada mês.
        </Row>
        <Row icon={CalendarDays} title="Fim de semana completo" hint={status.weekends ? `Feito ${status.weekends}x neste mês` : "Sábado e domingo"} value={`+${settings.weekend_reward}`}>
          Jogue o sábado e o domingo seguinte. Vale em todo fim de semana.
        </Row>
        <Row icon={Clock} title="Chegar no horário" hint="Em cada racha" value={`+${settings.punctual_reward}`}>
          Chegue até {settings.punctual_grace_minutes} minutos depois do início do racha e a organização marca você na chamada. Quem chega atrasado não ganha.
        </Row>
      </Group>
      <Group title="Extras">
        <Row icon={UserPlus} title="Chamar uma pessoa nova" hint={`Quando ela jogar ${settings.referral_goal} rachas`} value={`+${settings.referral_reward}`}>
          Avise a organização que foi você quem chamou.
        </Row>
        <Row icon={Gem} title="Conquista nova" hint="Do Ouro para cima" value={`até +${settings.ach_legend}`}>
          Ouro +{settings.ach_gold}, Platina +{settings.ach_platinum}, Diamante +{settings.ach_diamond}, Rubi +{settings.ach_ruby} e Lendário +{settings.ach_legend}. As moedas caem quando você abre o perfil ou as{" "}
          <Link href="/perfil/conquistas" className="font-bold text-amber-200 underline">conquistas</Link>.
        </Row>
        <Row
          icon={UserRoundCheck}
          title="Perfil completo"
          hint={status.profileDone ? "Feito" : `Falta ${status.profileMissing.map((item) => item.label).join(", ")}`}
          value={`+${settings.profile_reward}`}
          done={status.profileDone}
        >
          Foto, telefone, nascimento e autoavaliação. Vale uma vez.
          {!status.profileDone && (
            <span className="mt-2 flex flex-wrap gap-1.5">
              {status.profileMissing.map((item) => (
                <Link key={item.href} href={item.href} className="inline-flex min-h-9 items-center rounded-lg border border-amber-300/30 bg-amber-300/10 px-2.5 text-[11px] font-bold text-amber-100">Completar {item.label}</Link>
              ))}
            </span>
          )}
        </Row>
      </Group>
    </div>
  );
}
