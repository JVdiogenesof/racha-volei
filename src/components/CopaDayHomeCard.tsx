import Link from "@/components/AppLink";
import { ArrowRight, ClipboardCheck, ListOrdered, Trophy, Users } from "lucide-react";
import { ARRIVAL_TONE, MATCH_ARRIVAL_LABEL, matchArrival, teamArrival } from "@/lib/copaChamada";
import { teamIdentity } from "@/lib/copaDraw";
import { CopaTeamLogo } from "./CopaTeamLogo";

export type CopaDayTeam = { id: string; slug: string; name: string; present: number };

/** O "racha da Copa" na tela de início: chegada dos times, próximo jogo e os atalhos do dia. */
export function CopaDayHomeCard({
  name,
  when,
  teams,
  teamSize,
  myTeamId,
  nextMatch,
  isOrganizer,
}: {
  name: string;
  /** Ex.: "Domingo, 29/11 · a partir das 10h" */
  when: string;
  teams: CopaDayTeam[];
  teamSize: number;
  myTeamId: string | null;
  nextMatch: { teamA: string; teamB: string; time: string; label: string } | null;
  isOrganizer: boolean;
}) {
  const byId = new Map(teams.map((team) => [team.id, team]));
  const mine = myTeamId ? byId.get(myTeamId) : null;
  const a = nextMatch ? byId.get(nextMatch.teamA) : null;
  const b = nextMatch ? byId.get(nextMatch.teamB) : null;
  const here = teams.reduce((sum, team) => sum + team.present, 0);
  const state = a && b ? matchArrival(a.present, b.present, teamSize) : null;
  const shortcut = "flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border px-1 text-center text-[11px] font-bold leading-tight transition active:scale-[0.98]";

  return (
    <section className="copa-frame rounded-3xl" aria-label={`Racha da ${name}`}>
      <div className="copa-hero copa-shine rounded-[22px] p-3.5">
        <div className="relative z-10">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-pink-100/85">{when}</p>
              <h2 className="copa-title text-xl font-black uppercase leading-tight">Racha da {name}</h2>
              {mine && (
                <p className="mt-0.5 text-xs font-semibold text-white/80">
                  Você está no <span style={{ color: teamIdentity(mine.slug).accent }}>{mine.name}</span>
                </p>
              )}
            </div>
            <span className="shrink-0 rounded-xl border border-white/20 bg-black/25 px-2.5 py-1 text-center">
              <span className="block text-lg font-black leading-none tabular-nums text-white">
                {here}
                <span className="text-xs text-white/55">/{teams.length * teamSize}</span>
              </span>
              <span className="block text-[9px] font-bold uppercase tracking-wide text-white/60">chegaram</span>
            </span>
          </div>

          <ul className="mt-3 grid grid-cols-4 gap-1.5">
            {teams.map((team) => (
              <li key={team.id} className={`flex flex-col items-center rounded-xl border px-1 py-1.5 ${ARRIVAL_TONE[teamArrival(team.present, teamSize)]}`}>
                <CopaTeamLogo slug={team.slug} size={34} />
                <span className="mt-0.5 w-full truncate text-center text-[10px] font-bold">{team.name}</span>
                <span className="text-xs font-black tabular-nums">{team.present}/{teamSize}</span>
              </li>
            ))}
          </ul>

          {nextMatch && a && b && state && (
            <div className="mt-2.5 rounded-xl border border-white/15 bg-black/25 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/55">Próximo · {nextMatch.time} · {nextMatch.label}</span>
                <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${ARRIVAL_TONE[state]}`}>{MATCH_ARRIVAL_LABEL[state]}</span>
              </div>
              <p className="mt-1 text-center text-sm font-black text-white">
                <span style={{ color: teamIdentity(a.slug).accent }}>{a.name}</span>
                <span className="mx-2 text-white/40">x</span>
                <span style={{ color: teamIdentity(b.slug).accent }}>{b.name}</span>
              </p>
            </div>
          )}

          <div className="mt-2.5 grid grid-cols-3 gap-1.5">
            <Link href="/torneios-vpa/copa/chamada" className={`${shortcut} border-pink-300 bg-pink-400 text-pink-950`}>
              <ClipboardCheck className="h-5 w-5" strokeWidth={2.4} />
              {isOrganizer ? "Fazer chamada" : "Chamada"}
            </Link>
            <Link href="/torneios-vpa/copa/jogos" className={`${shortcut} border-white/20 bg-white/10 text-white`}>
              <ListOrdered className="h-5 w-5" strokeWidth={2.2} />
              {isOrganizer ? "Jogos e placar" : "Jogos"}
            </Link>
            <Link href="/torneios-vpa/copa" className={`${shortcut} border-white/20 bg-white/10 text-white`}>
              <Trophy className="h-5 w-5" strokeWidth={2.2} />
              Copa
            </Link>
          </div>
          <Link href="/torneios-vpa/copa/jogos#times" className="mt-2 flex items-center justify-center gap-1 text-[11px] font-semibold text-pink-100/85 hover:underline">
            <Users className="h-3 w-3" /> Ver os times <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </section>
  );
}
