import Link from "@/components/AppLink";
import { ShieldCheck, UserPlus, Phone, AlertTriangle, ChevronDown } from "lucide-react";

export function OrganizerPanel({
  proximoRachaId,
  interessadosCount,
  vagasRestantes,
  reserveCount,
  recentDeclines,
  canManageReserve = true,
}: {
  proximoRachaId: string | null;
  interessadosCount: number;
  vagasRestantes: number | null;
  reserveCount: number;
  recentDeclines: { fullName: string }[];
  /** Só organizador completo acessa a lista de cadastros reserva. */
  canManageReserve?: boolean;
}) {
  const summary = [
    vagasRestantes === null ? null : `${vagasRestantes} ${vagasRestantes === 1 ? "vaga" : "vagas"}`,
    `${interessadosCount} ${interessadosCount === 1 ? "interessado" : "interessados"}`,
  ].filter(Boolean).join(" · ");

  return (
    <details className="group rounded-2xl border border-white/10 bg-white/[0.035]">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/8 text-purple-200">
          <ShieldCheck className="h-4 w-4" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-white">Painel do organizador</span>
          <span className="block truncate text-xs text-white/50">{summary}</span>
        </span>
        {/* Desistência recente aparece mesmo com o painel fechado. */}
        {recentDeclines.length > 0 && (
          <span className="shrink-0 rounded-full bg-amber-300 px-2 py-0.5 text-[11px] font-black text-amber-950">
            {recentDeclines.length} {recentDeclines.length === 1 ? "desistência" : "desistências"}
          </span>
        )}
        <ChevronDown className="h-4 w-4 shrink-0 text-white/40 transition group-open:rotate-180" />
      </summary>

      <div className="border-t border-white/8 p-3">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <Link href={proximoRachaId ? `/racha/${proximoRachaId}` : "/racha"} className="rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-center hover:bg-white/10">
            <p className="text-xl font-bold text-white">{vagasRestantes === null ? "—" : vagasRestantes}</p>
            <p className="mt-0.5 text-xs text-white/60">{vagasRestantes === 0 ? "Vagas de membros preenchidas" : "Vagas para membros"}</p>
          </Link>
          <Link href={proximoRachaId ? `/racha/${proximoRachaId}` : "/racha"} className="rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-center hover:bg-white/10">
            <p className="text-xl font-bold text-white">{interessadosCount}</p>
            <p className="mt-0.5 text-xs text-white/60">Interessados</p>
          </Link>
          {canManageReserve ? (
            <Link href="/admin/reserva" className="rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-center hover:bg-white/10">
              <div className="flex items-center justify-center gap-1">
                <Phone className="h-3.5 w-3.5 text-purple-300" strokeWidth={2} />
                <p className="text-xl font-bold text-white">{reserveCount}</p>
              </div>
              <p className="mt-0.5 text-xs text-white/60">Cadastros na reserva</p>
            </Link>
          ) : null}
        </div>

        {recentDeclines.length > 0 && (
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/15 px-3 py-2 text-sm text-red-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
            <span>
              {recentDeclines.map((d) => d.fullName).join(", ")} cancelou{recentDeclines.length > 1 ? "aram" : ""} a presença nas últimas 48h.
              {canManageReserve && reserveCount > 0 && (
                <>
                  {" "}
                  <Link href="/admin/reserva" className="underline hover:text-red-200">
                    <UserPlus className="inline h-3.5 w-3.5" strokeWidth={2} /> Chamar alguém da reserva?
                  </Link>
                </>
              )}
            </span>
          </p>
        )}
      </div>
    </details>
  );
}
