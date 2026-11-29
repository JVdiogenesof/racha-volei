"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { parseSurveyAnswer } from "@/lib/teamSurvey";
import { userError } from "@/lib/userError";
import { canTakeSurvey, getSurveySettings, loadSurveyResponse } from "@/lib/teamSurveyData";

export type SaveSurveyResult = { ok: true; done: boolean } | { ok: false; error: string };

/** Salva uma resposta por vez, para ninguém perder o que já fez. */
export async function saveSurveyAnswer(index: number, answer: unknown): Promise<SaveSurveyResult> {
  const profile = await requireProfile();
  const supabase = await createClient();
  const fail = { ok: false as const, error: "Não foi possível salvar. Confira a internet e tente de novo." };
  try {
    const response = await loadSurveyResponse(supabase, profile.id);
    const item = response?.items[index];
    const parsed = item ? parseSurveyAnswer(item, answer) : null;
    if (!response || !parsed) return fail;
    const { data, error } = await supabase.rpc("save_team_survey_answer", { p_index: index, p_answer: parsed });
    if (error) {
      console.error("[pesquisa-times]", error.message);
      return fail;
    }
    const done = Number(data) >= response.items.length;
    if (done) revalidatePath("/", "layout");
    return { ok: true, done };
  } catch (error) {
    console.error("[pesquisa-times]", error instanceof Error ? error.message : error);
    return fail;
  }
}

/** Só no teste: apaga a própria resposta para sortear outros times. */
export async function resetTestSurvey() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const settings = await getSurveySettings(supabase);
  if (!settings?.test_only || !canTakeSurvey(settings, profile)) return "Isso só vale durante o teste.";
  const { error } = await supabase.from("team_survey_responses").delete().eq("profile_id", profile.id);
  if (error) throw userError("Não foi possível sortear de novo.");
  revalidatePath("/", "layout");
  return "Teste apagado. Novos times sorteados!";
}
