"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { userError } from "@/lib/userError";
import { FEEDBACK_MAX_COMMENT, FEEDBACK_QUESTIONS } from "@/lib/rachaFeedback";

export async function saveRachaFeedback(formData: FormData) {
  const profile = await requireProfile();
  if (profile.status !== "approved") throw userError("A pesquisa é para membros aprovados.");
  const scores: Record<string, number> = {};
  for (const question of FEEDBACK_QUESTIONS) {
    const value = Number(formData.get(question.key));
    if (!Number.isInteger(value) || value < 0 || value > 5 || formData.get(question.key) === null) {
      throw userError(`Dê uma nota de 0 a 5 para "${question.label}".`);
    }
    scores[question.key] = value;
  }
  const comment = String(formData.get("comment") ?? "").trim();
  if (comment.length > FEEDBACK_MAX_COMMENT) throw userError(`O comentário pode ter até ${FEEDBACK_MAX_COMMENT} caracteres.`);
  const supabase = await createClient();
  const values = { ...scores, comment: comment || null, updated_at: new Date().toISOString() };
  // Insere na primeira vez e atualiza depois (o upsert pediria permissão para trocar o dono da linha).
  const { data: existing, error: readError } = await supabase.from("racha_feedback").select("profile_id").eq("profile_id", profile.id).maybeSingle();
  if (readError) throw userError("Não foi possível salvar suas respostas. Tente de novo.");
  const { error } = existing
    ? await supabase.from("racha_feedback").update(values).eq("profile_id", profile.id)
    : await supabase.from("racha_feedback").insert({ profile_id: profile.id, ...values });
  if (error) throw userError("Não foi possível salvar suas respostas. Tente de novo.");
  revalidatePath("/", "layout");
  return "Respostas enviadas. Obrigado!";
}
