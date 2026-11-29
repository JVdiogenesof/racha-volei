"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { setCupArrival } from "@/app/(app)/torneios-vpa/copa/chamada/actions";
import { ARRIVAL_TONE, MATCH_ARRIVAL_LABEL, matchArrival, teamArrival } from "@/lib/copaChamada";
import { teamIdentity } from "@/lib/copaDraw";
import { Avatar } from "./Avatar";
import { CopaTeamLogo } from "./CopaTeamLogo";
import { SetterBadge } from "./SetterBadge";
import { useToast } from "./Toast";

export type ChamadaPlayer = { id: string; name: string; avatar: string | null; isSetter: boolean; teamId: string | null };
export type ChamadaTeam = { id: string; slug: string; name: string };
export type ChamadaMatch = { id: string; teamA: string; teamB: string; time: string; label: string };

const POLL_MS = 4000;

export function CopaChamada({
  cupId,
  teams,
  teamSize,
  players,
  matches,
  initialArrived,
  canMark,
}: {
  cupId: string;
  teams: ChamadaTeam[];
  teamSize: number;
  players: ChamadaPlayer[];
  /** Só os jogos que ainda não têm placar, na ordem. */
  matches: ChamadaMatch[];
  initialArrived: string[];
  canMark: boolean;
}) {
  const { showError } = useToast();
  const [arrived, setArrived] = useState(() => new Set(initialArrived));
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  // Toques ainda salvando: a atualização automática não pode desfazê-los na tela.
  const pending = useRef(new Map<string, boolean>());
  // Descarta resposta do banco pedida antes do último toque (internet lenta).
  const version = useRef(0);

  useEffect(() => {
    const supabase = createClient();
    let stopped = false;
    let requested = 0;
    let applied = 0;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      const sequence = ++requested;
      const startVersion = version.current;
      const { data, error } = await supabase.from("cup_checkins").select("profile_id").eq("cup_id", cupId);
      if (stopped || error || !data || sequence < applied || startVersion !== version.current) return;
      applied = sequence;
      const next = new Set(data.map((row) => row.profile_id as string));
      pending.current.forEach((value, id) => (value ? next.add(id) : next.delete(id)));
      setArrived(next);
    };
    const id = window.setInterval(refresh, POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    void refresh();
    return () => {
      stopped = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [cupId]);

  const apply = (id: string, value: boolean) =>
    setArrived((current) => {
      const next = new Set(current);
      if (value) next.add(id);
      else next.delete(id);
      return next;
    });

  async function toggle(player: ChamadaPlayer) {
    if (!canMark || pending.current.has(player.id)) return;
    const value = !arrived.has(player.id);
    pending.current.set(player.id, value);
    version.current += 1;
    setSaving(new Set(pending.current.keys()));
    apply(player.id, value);
    let error: string | null = null;
    try {
      const result = await setCupArrival(cupId, player.id, value);
      if (!result.ok) error = result.error;
    } catch {
      error = "Sem conexão: a chamada não foi salva. Tente de novo.";
    }
    pending.current.delete(player.id);
    version.current += 1;
    setSaving(new Set(pending.current.keys()));
    if (error) {
      apply(player.id, !value);
      showError(error);
    }
  }

  const countOf = (teamId: string) => players.filter((player) => player.teamId === teamId && arrived.has(player.id)).length;
  const totalHere = players.filter((player) => arrived.has(player.id)).length;
  const teamById = new Map(teams.map((team) => [team.id, team]));
  const groups = [
    ...teams.map((team) => ({ team, list: players.filter((player) => player.teamId === team.id) })),
    { team: null, list: players.filter((player) => !player.teamId || !teamById.has(player.teamId)) },
  ].filter((group) => group.list.length);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex items-end justify-between gap-3">
          <p className="text-sm font-semibold text-white/70">Já chegaram</p>
          <p className="text-3xl font-black tabular-nums text-white">
            {totalHere}
            <span className="text-lg text-white/45">/{players.length}</span>
          </p>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-emerald-400 transition-all duration-500" style={{ width: `${(totalHere / Math.max(1, players.length)) * 100}%` }} />
        </div>
        <p className="mt-2 text-xs text-white/50">
          {canMark ? "Toque no nome de quem chegou. Toque de novo para desmarcar." : "Quem marca a chegada é a organização."} É só um controle: não trava nenhum jogo.
        </p>
        {teams.length > 0 && (
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {teams.map((team) => {
              const present = countOf(team.id);
              return (
                <li key={team.id}>
                  <a href={`#time-${team.slug}`} className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 ${ARRIVAL_TONE[teamArrival(present, teamSize)]}`}>
                    <CopaTeamLogo slug={team.slug} size={30} className="shrink-0" />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-bold">{team.name}</span>
                      <span className="block text-[11px] font-semibold tabular-nums">
                        {present >= teamSize ? "Completo" : `${present}/${teamSize} · falta${teamSize - present === 1 ? "" : "m"} ${teamSize - present}`}
                      </span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {matches.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-bold text-white">Quem já pode jogar</h2>
          <ul className="space-y-2">
            {matches.map((match) => {
              const a = teamById.get(match.teamA);
              const b = teamById.get(match.teamB);
              if (!a || !b) return null;
              const presentA = countOf(a.id);
              const presentB = countOf(b.id);
              const state = matchArrival(presentA, presentB, teamSize);
              return (
                <li key={match.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-white/45">{match.time} · {match.label}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${ARRIVAL_TONE[state]}`}>{MATCH_ARRIVAL_LABEL[state]}</span>
                  </div>
                  <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm font-bold">
                    <span className="flex min-w-0 items-center gap-2" style={{ color: teamIdentity(a.slug).accent }}>
                      <CopaTeamLogo slug={a.slug} size={26} className="shrink-0" />
                      <span className="truncate">{a.name}</span>
                      <span className="shrink-0 text-xs tabular-nums text-white/70">{presentA}/{teamSize}</span>
                    </span>
                    <span className="text-xs text-white/35">x</span>
                    <span className="flex min-w-0 flex-row-reverse items-center gap-2 text-right" style={{ color: teamIdentity(b.slug).accent }}>
                      <CopaTeamLogo slug={b.slug} size={26} className="shrink-0" />
                      <span className="truncate">{b.name}</span>
                      <span className="shrink-0 text-xs tabular-nums text-white/70">{presentB}/{teamSize}</span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="grid gap-3 sm:grid-cols-2">
        {groups.map(({ team, list }) => {
          const identity = team ? teamIdentity(team.slug) : null;
          const present = list.filter((player) => arrived.has(player.id)).length;
          return (
            <article
              key={team?.id ?? "sem-time"}
              id={team ? `time-${team.slug}` : undefined}
              className="scroll-mt-24 rounded-2xl border p-3"
              style={{ borderColor: identity ? `${identity.color}66` : "rgba(255,255,255,.1)" }}
            >
              <div className="flex items-center gap-2.5">
                {team && <CopaTeamLogo slug={team.slug} size={40} />}
                <h3 className="min-w-0 flex-1 truncate text-base font-black" style={{ color: identity?.accent ?? "#fff" }}>{team?.name ?? "Confirmados"}</h3>
                <span className="text-sm font-bold tabular-nums text-white">{present}/{list.length}</span>
              </div>
              <ul className="mt-2.5 space-y-1.5">
                {list.map((player) => {
                  const here = arrived.has(player.id);
                  return (
                    <li key={player.id}>
                      <button
                        type="button"
                        onClick={() => void toggle(player)}
                        disabled={!canMark}
                        aria-pressed={here}
                        aria-label={`${player.name}: ${here ? "chegou" : "ainda não chegou"}`}
                        className={`flex min-h-12 w-full items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-left transition ${
                          here ? "border-emerald-300/50 bg-emerald-500/20" : "border-white/10 bg-white/[0.02] enabled:hover:bg-white/5"
                        } enabled:active:scale-[0.99]`}
                      >
                        <Avatar src={player.avatar} name={player.name} size="sm" />
                        <span className={`min-w-0 flex-1 break-words text-sm font-semibold ${here ? "text-white" : "text-white/70"}`}>{player.name}</span>
                        {player.isSetter && <SetterBadge />}
                        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${here ? "border-emerald-300 bg-emerald-400 text-emerald-950" : "border-white/25 text-transparent"}`}>
                          {saving.has(player.id) ? <Loader2 className={`h-4 w-4 animate-spin ${here ? "" : "text-white/60"}`} /> : <Check className="h-4 w-4" strokeWidth={3} />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </article>
          );
        })}
      </section>
    </div>
  );
}
