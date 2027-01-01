"use client";

import { Check, Sparkles } from "lucide-react";
import { ActionForm } from "./ActionForm";

type Team = { id: string; name: string; color: string };

/** Palpite do time campeão, na tela de Times: um toque escolhe, outro troca. */
export function ChampionGuessCard({ eventId, teams, canGuess, closesLabel, myTeamId, reward, counts, action }: {
  eventId: string;
  teams: Team[];
  canGuess: boolean;
  closesLabel: string | null;
  myTeamId: string | null;
  reward: number;
  counts: Record<string, number> | null;
  action: (formData: FormData) => Promise<void>;
}) {
  const total = Object.values(counts ?? {}).reduce((sum, value) => sum + value, 0);
  return (
    <section className="mz-bloco mz-roxo p-4">
      <p className="mz-titulo flex items-center gap-1.5 text-2xl"><Sparkles className="h-5 w-5 text-[#c6f432]" /> Quem vai ser o campeão?</p>
      <p className="mt-1 text-xs font-bold leading-relaxed text-white/90">
        {canGuess
          ? `É de graça. Se acertar, você ganha ${reward} moedas VPA. Dá para trocar até ${closesLabel} ou até sair o primeiro placar.`
          : `Palpites encerrados: ${total} ${total === 1 ? "pessoa palpitou" : "pessoas palpitaram"}.`}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {teams.map((team) => {
          const mine = team.id === myTeamId;
          const count = counts?.[team.id] ?? 0;
          const face = (
            <>
              <span className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white" style={{ background: team.color }} />
              <span className="min-w-0 flex-1 break-words text-left text-[13px] font-black leading-tight">
                {team.name}
                {mine && <span className="block text-[11px] font-bold">Seu palpite</span>}
              </span>
              {counts && <span className="text-xs font-black tabular-nums">{count}</span>}
              {mine && <Check className="h-4 w-4 shrink-0" strokeWidth={3} />}
            </>
          );
          const look = `flex min-h-12 w-full items-center gap-2 rounded-xl px-3 py-2 ${mine ? "bg-[#c6f432] text-[#1b0b47]" : "bg-[#1b0b47]/45 text-white"}`;
          return canGuess ? (
            <ActionForm key={team.id} action={action} successMessage={`Palpite no ${team.name} registrado!`}>
              <input type="hidden" name="eventId" value={eventId} />
              <input type="hidden" name="teamId" value={team.id} />
              <button type="submit" aria-pressed={mine} className={`${look} transition active:scale-[0.98]`}>{face}</button>
            </ActionForm>
          ) : (
            <div key={team.id} className={look}>{face}</div>
          );
        })}
      </div>
    </section>
  );
}
