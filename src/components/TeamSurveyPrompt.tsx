"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "@/components/AppLink";
import { usePathname } from "next/navigation";
import { ArrowRight, Scale } from "lucide-react";
import { SURVEY_MATCHES, SURVEY_SNOOZE_COOKIE, SURVEY_SNOOZE_SECONDS, SURVEY_TEAMS } from "@/lib/teamSurvey";

const noopSubscribe = () => () => {};

/** Convite da pesquisa que aparece assim que a pessoa entra no app. */
export function TeamSurveyPrompt() {
  const pathname = usePathname();
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [dismissed, setDismissed] = useState(false);
  const open = mounted && !dismissed && !pathname.startsWith("/pesquisa");

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!open) return null;

  function later() {
    document.cookie = `${SURVEY_SNOOZE_COOKIE}=1; path=/; max-age=${SURVEY_SNOOZE_SECONDS}; samesite=lax`;
    setDismissed(true);
  }

  return createPortal(
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="pesquisa-convite" className="max-h-full w-full max-w-sm overflow-y-auto rounded-3xl border border-purple-300/30 bg-gradient-to-b from-[#3a2285] to-[#160b3a] p-6 text-center shadow-2xl">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
          <Scale className="h-8 w-8 text-pink-200" />
        </span>
        <h2 id="pesquisa-convite" className="mt-4 text-2xl font-black text-white">Ajude a equilibrar os times</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/75">
          Avalie {SURVEY_TEAMS} times e {SURVEY_MATCHES} confrontos. É rapidinho, suas respostas são salvas e os outros jogadores não veem.
        </p>
        <Link href="/pesquisa" className="mt-5 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-pink-400 text-sm font-black text-pink-950">
          Responder agora <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
        </Link>
        <button type="button" onClick={later} className="mt-2 min-h-11 w-full rounded-xl text-sm font-semibold text-white/65 hover:bg-white/5">
          Responder depois
        </button>
      </section>
    </div>,
    document.body,
  );
}
