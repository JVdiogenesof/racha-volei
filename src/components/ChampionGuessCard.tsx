"use client";

import { Check, Sparkles } from "lucide-react";
import { ActionForm } from "./ActionForm";
import { NeonCard } from "./NeonCard";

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
    <NeonCard solid innerClassName="p-3.5">
      <p className="flex items-center gap-1.5 text-sm font-black text-white"><Sparkles className="h-4 w-4 text-amber-300" /> Quem vai ser o campeão?</p>
      <p className="mt-1 text-xs leading-relaxed text-white/70">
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
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: team.color }} />
              <span className="min-w-0 flex-1 break-words text-left text-[13px] font-black leading-tight text-white">
                {team.name}
                {mine && <span className="block text-[11px] font-bold text-amber-200">Seu palpite</span>}
              </span>
              {counts && <span className="text-xs font-bold tabular-nums text-white/70">{count}</span>}
              {mine && <Check className="h-4 w-4 shrink-0 text-amber-300" strokeWidth={3} />}
            </>
          );
          const look = `flex min-h-12 w-full items-center gap-2 rounded-xl border px-3 py-2 ${mine ? "border-amber-300 bg-amber-300/15" : "border-white/10 bg-white/[0.05]"}`;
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
    </NeonCard>
  );
}
