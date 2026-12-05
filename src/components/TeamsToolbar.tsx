"use client";

import { useState } from "react";
import { MoreHorizontal, RefreshCw } from "lucide-react";
import { ActionForm } from "./ActionForm";
import { CancelTeamsButton } from "./CancelTeamsButton";
import { ExportTeamsButton } from "./ExportTeamsButton";
import { FixedTeamPicker } from "./FixedTeamPicker";
import { ShareTeamsArtButton } from "./ShareTeamsArtButton";
import { SimulateTeamsButton } from "./SimulateTeamsButton";
import type { SimulatedTeam } from "@/app/(app)/racha/[id]/times/actions";

type Player = { profileId: string; fullName: string; avatarUrl: string | null };

const ITEM = "flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-bold disabled:opacity-60";
const MENU_ITEM = "flex min-h-11 w-full items-center gap-2 rounded-xl border border-white/12 bg-white/5 px-3 text-sm font-bold text-white/85 hover:bg-white/10 disabled:opacity-60";

/**
 * Botões da tela de Times, com nome. O time fixo mora aqui porque a simulação
 * e a geração oficial precisam usar a mesma escolha.
 */
export function TeamsToolbar({
  eventId,
  eventDate,
  eventDateLabel,
  confirmedPlayers,
  teamSize,
  teams,
  generateAction,
  simulateAction,
  applySimulationAction,
  cancelAction,
  canRegenerate,
  canGenerate,
  showNotes,
}: {
  eventId: string;
  eventDate: string;
  eventDateLabel: string;
  confirmedPlayers: Player[];
  teamSize: number;
  /** Vazio enquanto os times não foram gerados. */
  teams: { teamNumber: number; name: string; members: { fullName: string; isSetter: boolean }[] }[];
  generateAction: (formData: FormData) => Promise<void>;
  simulateAction: (eventId: string, previousSignature?: string, fixedTeamProfileIds?: string[]) => Promise<SimulatedTeam[]>;
  applySimulationAction: (eventId: string, teams: { teamNumber: number; name: string; memberProfileIds: string[] }[]) => Promise<void>;
  cancelAction: (formData: FormData) => Promise<void>;
  canRegenerate: boolean;
  /** A lista oficial pode ainda não ter sido aberta: nesse caso só dá pra simular. */
  canGenerate: boolean;
  showNotes: boolean;
}) {
  const [fixedTeamIds, setFixedTeamIds] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const generated = teams.length > 0;
  const hasMenu = generated || canRegenerate;
  if (!hasMenu) return null;

  return (
    <div className="space-y-2">
      <div className="flex gap-1.5">
        {canRegenerate && canGenerate && (
          <ActionForm action={generateAction} successMessage={generated ? "Times gerados novamente!" : "Times gerados com sucesso!"} className="flex flex-1">
            <input type="hidden" name="eventId" value={eventId} />
            {fixedTeamIds.map((id) => (
              <input key={id} type="hidden" name="fixedTeamProfileIds" value={id} />
            ))}
            <button
              type="submit"
              onClick={(event) => {
                if (generated && !window.confirm("Gerar os times de novo? A formação atual, com as trocas feitas, será substituída.")) event.preventDefault();
              }}
              className={`${ITEM} bg-brand-purple text-white hover:bg-brand-purple-dark`}
            >
              <RefreshCw className="h-4 w-4" /> {generated ? "Gerar" : "Gerar times"}
            </button>
          </ActionForm>
        )}
        {canRegenerate && (
          <SimulateTeamsButton eventId={eventId} action={simulateAction} fixedTeamProfileIds={fixedTeamIds} applyAction={canGenerate ? applySimulationAction : undefined} hasOfficialTeams={generated} showNotes={showNotes} compact label="Simular" className={`${ITEM} border border-dashed border-cyan-300/35 bg-cyan-400/10 text-cyan-100`} />
        )}
        {generated && (
          <ShareTeamsArtButton eventId={eventId} eventDate={eventDate} only="share" label="Enviar" className={`${ITEM} border border-white/12 bg-white/5 text-white/85`} />
        )}
        <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label="Mais opções dos times" className={`flex min-h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 ${open ? "bg-white/15" : "bg-white/5"} text-white/85`}>
          <MoreHorizontal className="h-5 w-5" />
        </button>
      </div>

      {fixedTeamIds.length > 0 && (
        <p className="rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-100">
          Time fixo: {fixedTeamIds.length} de {teamSize}. Vale para a próxima geração ou simulação.
        </p>
      )}

      {/* Fica montado mesmo fechado, para a janela do time fixo não sumir. */}
      <div className={open ? "space-y-1.5 rounded-2xl border border-white/10 bg-white/[0.03] p-2" : "hidden"}>
        {canRegenerate && (
          <FixedTeamPicker players={confirmedPlayers} teamSize={teamSize} selectedIds={fixedTeamIds} onChange={setFixedTeamIds} label="Reservar time fixo" className={MENU_ITEM} />
        )}
        {generated && (
          <>
            <ShareTeamsArtButton eventId={eventId} eventDate={eventDate} only="save" label="Salvar arte dos times" className={MENU_ITEM} />
            <ExportTeamsButton eventDateLabel={eventDateLabel} teams={teams} compact label="Copiar lista dos times" className={MENU_ITEM} />
          </>
        )}
        {generated && canRegenerate && <CancelTeamsButton eventId={eventId} action={cancelAction} label="Cancelar formação dos times" className={`${MENU_ITEM} !border-red-300/25 !bg-red-400/10 !text-red-200`} />}
      </div>
    </div>
  );
}
