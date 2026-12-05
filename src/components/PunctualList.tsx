"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { actionErrorMessage } from "@/lib/userError";
import { Avatar } from "./Avatar";
import { useToast } from "./Toast";

type Player = { id: string; name: string; avatar: string | null; frame: string | null; newcomer?: boolean };

export function PunctualList({ eventId, viewerId, players, initial, action }: {
  eventId: string;
  viewerId: string;
  players: Player[];
  initial: string[];
  action: (eventId: string, profileIds: string[], arrived: boolean) => Promise<void>;
}) {
  const { showError } = useToast();
  const [marked, setMarked] = useState(() => new Set(initial));
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  const pendingAll = players.filter((player) => player.id !== viewerId && !marked.has(player.id)).map((player) => player.id);

  async function mark(ids: string[], value: boolean) {
    const apply = (arrived: boolean) => setMarked((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (arrived) next.add(id);
        else next.delete(id);
      }
      return next;
    });
    apply(value);
    setSaving((current) => new Set([...current, ...ids]));
    try {
      await action(eventId, ids, value);
    } catch (error) {
      apply(!value);
      showError(actionErrorMessage(error, "Não foi possível salvar. Tente de novo."));
    } finally {
      setSaving((current) => new Set([...current].filter((id) => !ids.includes(id))));
    }
  }

  if (!players.length) return <p className="rounded-2xl border border-white/10 p-4 text-sm text-white/55">A chamada aparece quando houver confirmados ou times montados.</p>;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-black text-white">{marked.size} de {players.length} no horário</p>
        <button type="button" disabled={!pendingAll.length || saving.size > 0} onClick={() => mark(pendingAll, true)} className="min-h-10 rounded-xl border border-emerald-300/30 bg-emerald-500/15 px-3 text-xs font-bold text-emerald-100 disabled:opacity-40">Marcar todos</button>
      </div>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {players.map((player) => {
          const on = marked.has(player.id);
          const self = player.id === viewerId;
          return (
            <li key={player.id}>
              <button type="button" aria-pressed={on} disabled={self || saving.has(player.id)} onClick={() => mark([player.id], !on)} className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3 text-left transition disabled:cursor-default ${on ? "border-emerald-300/50 bg-emerald-500/15" : "border-white/10 bg-white/[0.03]"} ${self ? "opacity-60" : ""}`}>
                <Avatar src={player.avatar} name={player.name} size="sm" frame={player.frame} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-white">{player.name}</span>
                  {player.newcomer && <span className="block text-[11px] font-semibold text-cyan-200/80">Novato</span>}
                  {self && <span className="block text-[11px] text-white/55">Outro organizador marca você</span>}
                </span>
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${on ? "border-emerald-300 bg-emerald-400 text-emerald-950" : "border-white/25"}`}>{on && <Check className="h-4 w-4" strokeWidth={3} aria-hidden />}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
