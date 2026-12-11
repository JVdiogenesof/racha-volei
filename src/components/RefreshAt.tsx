"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { scheduleOpeningRefresh } from "@/lib/openingRefresh";

/** Recarrega os dados da página no instante em que algo abre (ex.: Lote 2), sem precisar atualizar à mão. */
export function RefreshAt({ at }: { at: string }) {
  const router = useRouter();
  useEffect(() => {
    if (new Date(at).getTime() <= Date.now()) return;
    return scheduleOpeningRefresh(at, () => router.refresh());
  }, [at, router]);
  return null;
}
