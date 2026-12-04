"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, Loader2 } from "lucide-react";
import { useToast } from "./Toast";

export function CancelEventButton({
  eventId,
  action,
}: {
  eventId: string;
  action: (formData: FormData) => Promise<void>;
}) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const { showToast } = useToast();

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => {
        const confirmed = window.confirm(
          "Cancelar esse racha? Ele continua no histórico marcado como cancelado, mas ninguém mais poderá confirmar presença.",
        );
        if (!confirmed) return;

        const formData = new FormData();
        formData.set("eventId", eventId);
        startTransition(async () => {
          await action(formData);
          showToast("Racha cancelado.");
          router.refresh();
        });
      }}
      aria-label="Cancelar racha"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-orange-300/80 hover:border-orange-400/40 hover:bg-orange-500/15 disabled:opacity-50"
    >
      {isPending ? (
        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
      ) : (
        <Ban className="h-4 w-4" strokeWidth={2} />
      )}
    </button>
  );
}
