"use client";

import { useState } from "react";
import { Check, Clock } from "lucide-react";
import { actionErrorMessage } from "@/lib/userError";
import { Avatar } from "./Avatar";
import { useToast } from "./Toast";

type Player = { id: string; name: string; avatar: string | null; frame: string | null; newcomer?: boolean };
type Arrival = { at: string | null; late: boolean };

/** HH:MM no horário de Fortaleza. */
function clock(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Fortaleza" });
}

export function PunctualList({ eventId, viewerId, players, initial, action, adjustAction }: {
  eventId: string;
  viewerId: string;
  players: Player[];
  initial: Record<string, Arrival>;
  action: (eventId: string, profileIds: string[], arrived: boolean) => Promise<Record<string, Arrival>>;
  adjustAction: (eventId: string, profileId: string, time: string) => Promise<Arrival>;
}) {
  const { showError } = useToast();
  const [marked, setMarked] = useState<Record<string, Arrival>>(initial);
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const pendingAll = players.filter((player) => player.id !== viewerId && !marked[player.id]).map((player) => player.id);
  const onTime = players.filter((player) => marked[player.id] && !marked[player.id].late).length;
  const late = players.filter((player) => marked[player.id]?.late).length;

  async function mark(ids: string[], value: boolean) {
    const before = marked;
    // Marca na hora; o banco devolve a hora real e se está atrasado.
    setMarked((current) => {
      const next = { ...current };
      for (const id of ids) {
        if (value) next[id] = { at: null, late: false };
        else delete next[id];
      }
      return next;
    });
    setSaving((current) => new Set([...current, ...ids]));
    try {
      const saved = await action(eventId, ids, value);
      if (value) setMarked((current) => ({ ...current, ...saved }));
    } catch (error) {
      setMarked(before);
      showError(actionErrorMessage(error, "Não foi possível salvar. Tente de novo."));
    } finally {
      setSaving((current) => new Set([...current].filter((id) => !ids.includes(id))));
    }
  }

  async function adjust(id: string, time: string) {
    if (!time) return;
    setSaving((current) => new Set([...current, id]));
    try {
      const saved = await adjustAction(eventId, id, time);
      setMarked((current) => ({ ...current, [id]: saved }));
      setEditing(null);
    } catch (error) {
      showError(actionErrorMessage(error, "Não foi possível ajustar o horário."));
    } finally {
      setSaving((current) => new Set([...current].filter((other) => other !== id)));
    }
  }

  if (!players.length) return <p className="rounded-2xl border border-white/10 p-4 text-sm text-white/55">A chamada aparece quando houver confirmados ou times montados.</p>;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-black text-white">
          {onTime} no horário{late > 0 && <span className="text-amber-300"> · {late} atrasado{late > 1 ? "s" : ""}</span>}
          <span className="font-semibold text-white/55"> · {players.length} na chamada</span>
        </p>
        <button type="button" disabled={!pendingAll.length || saving.size > 0} onClick={() => mark(pendingAll, true)} className="min-h-10 rounded-xl border border-emerald-300/30 bg-emerald-500/15 px-3 text-xs font-bold text-emerald-100 disabled:opacity-40">Marcar todos</button>
      </div>
      <p className="text-xs leading-5 text-white/55">A hora de chegada é a do toque. Se marcar depois, use &quot;Ajustar hora&quot; para informar quando a pessoa chegou de verdade.</p>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {players.map((player) => {
          const arrival = marked[player.id];
          const on = Boolean(arrival);
          const isLate = Boolean(arrival?.late);
          const self = player.id === viewerId;
          const tone = !on ? "border-white/10 bg-white/[0.03]" : isLate ? "border-amber-300/50 bg-amber-500/15" : "border-emerald-300/50 bg-emerald-500/15";
          return (
            <li key={player.id} className={`rounded-2xl border transition ${tone}`}>
              <button type="button" aria-pressed={on} disabled={self || saving.has(player.id)} onClick={() => mark([player.id], !on)} className={`flex min-h-14 w-full items-center gap-3 px-3 text-left disabled:cursor-default ${self ? "opacity-60" : ""}`}>
                <Avatar src={player.avatar} name={player.name} size="sm" frame={player.frame} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-white">{player.name}</span>
                  {player.newcomer && <span className="block text-[11px] font-semibold text-cyan-200/80">Novato</span>}
                  {self && <span className="block text-[11px] text-white/55">Outro organizador marca você</span>}
                  {arrival && (
                    <span className={`block text-[11px] font-bold ${isLate ? "text-amber-200" : "text-emerald-200"}`}>
                      {arrival.at ? `Chegou ${clock(arrival.at)} · ` : ""}{isLate ? "atrasado, sem moedas" : "no horário"}
                    </span>
                  )}
                </span>
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${!on ? "border-white/25" : isLate ? "border-amber-300 bg-amber-400 text-amber-950" : "border-emerald-300 bg-emerald-400 text-emerald-950"}`}>
                  {on && (isLate ? <Clock className="h-4 w-4" strokeWidth={3} aria-hidden /> : <Check className="h-4 w-4" strokeWidth={3} aria-hidden />)}
                </span>
              </button>
              {on && arrival?.at && !self && (
                <div className="flex items-center gap-2 border-t border-white/10 px-3 py-1.5">
                  {editing === player.id ? (
                    <label className="flex items-center gap-2 text-[11px] font-semibold text-white/70">
                      Chegou às
                      <input type="time" autoFocus defaultValue={clock(arrival.at)} disabled={saving.has(player.id)} onBlur={(event) => adjust(player.id, event.currentTarget.value)} onKeyDown={(event) => { if (event.key === "Escape") setEditing(null); }} className="min-h-9 rounded-lg border border-white/20 bg-black/30 px-2 text-sm text-white" />
                    </label>
                  ) : (
                    <button type="button" onClick={() => setEditing(player.id)} className="min-h-8 text-[11px] font-bold text-white/60 underline underline-offset-2">Ajustar hora</button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
