import Link from "next/link";
import { cookies } from "next/headers";
import { ChevronRight, Scale } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { SURVEY_SNOOZE_COOKIE } from "@/lib/teamSurvey";
import { hasPendingSurvey } from "@/lib/teamSurveyData";
import { TeamSurveyPrompt } from "./TeamSurveyPrompt";

type Viewer = { id: string; status: string };

/** Janela que abre na entrada para quem ainda não respondeu (e não pediu para depois). */
export async function TeamSurveyGate({ viewer }: { viewer: Viewer }) {
  if ((await cookies()).get(SURVEY_SNOOZE_COOKIE)) return null;
  return (await hasPendingSurvey(await createClient(), viewer)) ? <TeamSurveyPrompt /> : null;
}

/** Atalho na tela de início enquanto a pesquisa não for concluída. */
export async function TeamSurveyHomeCard({ viewer }: { viewer: Viewer }) {
  if (!(await hasPendingSurvey(await createClient(), viewer))) return null;
  return (
    <Link href="/pesquisa" className="flex items-center gap-3 rounded-2xl border border-pink-300/40 bg-gradient-to-r from-pink-500/20 to-purple-500/20 px-3.5 py-3 transition hover:border-pink-300/70">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-400/25 text-pink-100">
        <Scale className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-black text-white">Pesquisa dos times</span>
        <span className="block text-xs text-white/65">Dê sua opinião para os times ficarem mais equilibrados.</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-white/60" aria-hidden />
    </Link>
  );
}
