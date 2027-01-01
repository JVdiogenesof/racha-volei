import Link from "@/components/AppLink";
import { ArrowRight, BadgeCheck, CalendarDays, Crown, MapPin, Medal, Trophy } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import type { PodiumTeam, PreTorneioResult } from "@/lib/preTorneioHistory";

const longDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });

const PLACE_STYLE = {
  2: { label: "Vice-campeão", medal: "from-slate-100 to-slate-400 text-slate-900" },
  3: { label: "3º lugar", medal: "from-amber-600 to-orange-800 text-orange-50" },
} as const;

/** Hall dos campeões: um cartão por pré-torneio, do mais recente ao primeiro, com pódio e jogadores. */
export function PreTorneioHall({ results, guaranteedIds, myId }: { results: PreTorneioResult[]; guaranteedIds: ReadonlySet<string>; myId: string }) {
  if (!results.length) {
    return (
      <p className="rounded-2xl border border-dashed border-white/15 p-4 text-sm text-white/55">
        Nenhum pré-torneio foi decidido ainda. Quando o primeiro terminar, o campeão e o pódio aparecem aqui.
      </p>
    );
  }

  return (
    <ol className="space-y-4">
      {results.map((result, index) => {
        const champion = result.podium.find((team) => team.place === 1);
        const others = result.podium.filter((team) => team.place !== 1);
        return (
          <li key={result.eventId} className="mz-bloco mz-escuro p-3 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.18em] text-[#ffd23f]">
                  <Trophy className="h-3.5 w-3.5" strokeWidth={2.5} /> Pré-torneio {result.number}
                  {index === 0 && <span className="rounded-md bg-[#c6f432] px-2 py-0.5 text-[9px] tracking-wider text-[#1b0b47]">Último</span>}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-white/60">
                  <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" strokeWidth={2.25} /> {longDate(result.date)}</span>
                  {result.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" strokeWidth={2.25} /> {result.location}</span>}
                </p>
              </div>
              <Link href={`/racha/${result.eventId}`} className="inline-flex shrink-0 items-center gap-1 text-xs font-black text-[#c6f432] hover:underline">
                Ver racha <ArrowRight className="h-3 w-3" strokeWidth={2} />
              </Link>
            </div>

            {champion ? (
              <>
                <div className="mt-3 rounded-2xl bg-[#ffd23f] p-3 text-[#1b0b47] sm:p-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1b0b47] text-[#ffd23f]">
                      <Crown className="h-6 w-6" strokeWidth={2.25} />
                    </span>
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="text-[10px] font-black uppercase tracking-[0.2em]">Campeão</p>
                      <h3 className="mz-titulo break-words text-3xl">{champion.teamName}</h3>
                    </div>
                    <p className="flex w-full items-baseline justify-between gap-2 sm:block sm:w-auto sm:shrink-0 sm:text-right">
                      <span className="block font-anton text-3xl tabular-nums">{champion.scoreFor} × {champion.scoreAgainst}</span>
                      <span className="block text-[10px] font-bold">na final contra {champion.against}</span>
                    </p>
                  </div>
                  <ul className="mt-3 grid grid-cols-3 gap-1 sm:grid-cols-6">
                    {champion.members.map((member) => (
                      <li key={member.id} className={`flex min-w-0 flex-col items-center gap-1 rounded-2xl px-1 py-2 text-center ${member.id === myId ? "bg-[#c6f432]" : ""}`}>
                        <Avatar src={member.avatarUrl} name={member.name} size="lg" ring="ring-[#1b0b47]" />
                        <span className="w-full break-words text-[11px] font-black leading-tight">{member.name}</span>
                        {guaranteedIds.has(member.id) && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold"><BadgeCheck className="h-3 w-3" strokeWidth={2.5} /> Garantido</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                {others.length > 0 && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {others.map((team) => <RunnerUp key={team.place} team={team} />)}
                  </div>
                )}
              </>
            ) : (
              <p className="mt-3 text-sm text-white/55">O pódio deste pré-torneio não foi registrado.</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function RunnerUp({ team }: { team: PodiumTeam }) {
  const style = PLACE_STYLE[team.place as 2 | 3];
  return (
    <details className="group rounded-2xl bg-white/10">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-3 py-2">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${style.medal}`}>
          <Medal className="h-4 w-4" strokeWidth={2.5} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-white/50">{style.label}</span>
          <span className="block break-words text-sm font-black text-white">{team.teamName}</span>
        </span>
        <span className="shrink-0 text-xs font-bold tabular-nums text-white/60">{team.scoreFor} × {team.scoreAgainst}</span>
      </summary>
      <ul className="grid grid-cols-2 gap-1.5 border-t border-white/10 p-2.5">
        {team.members.map((member) => (
          <li key={member.id} className="flex min-w-0 items-center gap-2">
            <Avatar src={member.avatarUrl} name={member.name} size="sm" />
            <span className="min-w-0 break-words text-xs text-white/80">{member.name}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
