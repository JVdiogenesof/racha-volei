import { AlarmClock } from "lucide-react";

/** Mostra só o horário em que as inscrições abrem (sem contagem regressiva). Quem libera o botão na hora é o OpensAtGate. */
export function RegistrationOpensNotice({ label }: { label: string }) {
  return (
    <p className="flex items-start gap-2 rounded-xl border border-amber-200/25 bg-amber-300/15 px-3 py-2.5 text-sm font-bold leading-snug text-amber-50">
      <AlarmClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" strokeWidth={2.25} />
      <span className="min-w-0 break-words">
        Inscrições abrem <span className="text-white">{label}</span>
      </span>
    </p>
  );
}
