"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { AlarmClock, Trophy, X } from "lucide-react";
import Link from "@/components/AppLink";

/**
 * Aviso que sobe na tela de quem está classificado e ainda não pagou. Volta a
 * aparecer cada vez que a pessoa abre o app, até o pagamento entrar.
 */
export function InvitePaymentPopup({
  eventId,
  dayLabel,
  price,
  deadlineLabel,
  late,
}: {
  eventId: string;
  dayLabel: string;
  price: string;
  deadlineLabel: string | null;
  late: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const storageKey = `vpa-pagar-classificado-${eventId}`;
  const onPaymentScreen = pathname === `/racha/${eventId}/confirmar`;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        if (window.sessionStorage.getItem(storageKey)) return;
      } catch {
        // sem armazenamento: mostra mesmo assim
      }
      setOpen(true);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [storageKey]);

  if (!open || onPaymentScreen) return null;

  function close() {
    setOpen(false);
    try {
      window.sessionStorage.setItem(storageKey, "1");
    } catch {}
  }

  return createPortal(
    <div className="fixed inset-0 z-[99] flex items-end justify-center bg-[#08051a]/80 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center">
      <div role="dialog" aria-modal="true" aria-labelledby="invite-pay-title" className="unlock-pop relative w-full max-w-sm overflow-hidden rounded-[1.75rem] border border-amber-300/40 bg-gradient-to-b from-[#3d2408] via-[#241048] to-[#120a2e] p-5 text-center shadow-2xl">
        <button type="button" onClick={close} aria-label="Fechar aviso" className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white/80 hover:bg-black/60">
          <X className="h-4 w-4" />
        </button>
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-400 text-amber-950 shadow-lg shadow-amber-900/40">
          <Trophy className="h-8 w-8" strokeWidth={2.25} />
        </span>
        <p className="mt-3 text-[11px] font-black uppercase tracking-[0.18em] text-amber-200">Pré-torneio · {dayLabel}</p>
        <h2 id="invite-pay-title" className="mt-1 text-2xl font-black leading-tight text-white">Você está classificado(a)!</h2>
        <p className="mt-2 text-sm text-white/80">Sua vaga está guardada pelo ranking. Falta pagar {price} para confirmar.</p>
        {deadlineLabel && (
          <p className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-amber-300/30 bg-amber-400/15 px-3 py-2.5 text-sm font-black text-amber-100">
            <AlarmClock className="h-4 w-4 shrink-0" strokeWidth={2.5} />
            {late ? "O prazo encerrou: pague agora, a vaga está passando para a reserva." : `Pague até ${deadlineLabel}, senão a vaga passa para a reserva.`}
          </p>
        )}
        <div className="mt-4 grid gap-2">
          <Link href={`/racha/${eventId}/confirmar?pagar=1`} onClick={close} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-emerald-500 px-4 text-base font-black text-white hover:bg-emerald-400">
            Pagar minha vaga
          </Link>
          <button type="button" onClick={close} className="min-h-11 rounded-xl border border-white/15 px-4 text-sm font-bold text-white/70 hover:bg-white/10">
            Depois
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
