import { cookies } from "next/headers";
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
