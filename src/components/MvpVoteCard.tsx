"use client";

import { useState } from "react";
import { Check, Vote } from "lucide-react";
import { ActionForm } from "./ActionForm";
import { Avatar } from "./Avatar";

type Candidate = { profileId: string; fullName: string; avatarUrl: string | null };

/** Votação da galera: quem jogou escolhe até dois nomes, e pode trocar até fechar. */
export function MvpVoteCard({ eventId, candidates, myVotes, maxPicks, closesLabel, voters, action }: {
  eventId: string;
  candidates: Candidate[];
  myVotes: string[];
  maxPicks: number;
  closesLabel: string;
  voters: number;
  action: (formData: FormData) => Promise<void>;
}) {
  const [picks, setPicks] = useState(myVotes);
  const [editing, setEditing] = useState(myVotes.length === 0);
  const chosen = candidates.filter((person) => myVotes.includes(person.profileId));

  const toggle = (id: string) =>
    setPicks((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id].slice(-maxPicks)));

  return (
    <div>
      <p className="text-xs leading-relaxed text-white/70">
        A votação vai até {closesLabel}. O voto é secreto. {voters > 0 && `${voters} ${voters === 1 ? "pessoa já votou" : "pessoas já votaram"}.`}
      </p>
      {!editing ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-white/[0.06] px-3 py-2.5">
          <Check className="h-5 w-5 shrink-0 text-emerald-300" strokeWidth={3} />
          <p className="min-w-0 flex-1 text-sm font-bold text-white">Seu voto: {chosen.map((person) => person.fullName).join(" e ")}</p>
          <button type="button" onClick={() => { setPicks(myVotes); setEditing(true); }} className="min-h-10 rounded-lg border border-white/20 px-3 text-xs font-bold text-white">
            Trocar
          </button>
        </div>
      ) : (
        <ActionForm action={action} successMessage="Voto registrado!" onSuccess={() => setEditing(false)}>
          <input type="hidden" name="eventId" value={eventId} />
          {picks.map((id) => <input key={id} type="hidden" name="candidateId" value={id} />)}
          <p className="mt-3 text-sm font-bold text-white">Quem se destacou? Escolha até {maxPicks}.</p>
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {candidates.map((person) => {
              const active = picks.includes(person.profileId);
              return (
                <li key={person.profileId}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggle(person.profileId)}
                    className={`flex min-h-12 w-full items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition ${active ? "border-amber-300 bg-amber-300/20" : "border-white/10 bg-white/[0.05]"}`}
                  >
                    <Avatar src={person.avatarUrl} name={person.fullName} size="sm" />
                    <span className="min-w-0 flex-1 break-words text-[13px] font-bold leading-tight text-white">{person.fullName}</span>
                    {active && <Check className="h-4 w-4 shrink-0 text-amber-300" strokeWidth={3} />}
                  </button>
                </li>
              );
            })}
          </ul>
          <button type="submit" disabled={!picks.length} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-black text-white disabled:opacity-40">
            <Vote className="h-4 w-4" /> Votar
          </button>
        </ActionForm>
      )}
    </div>
  );
}
