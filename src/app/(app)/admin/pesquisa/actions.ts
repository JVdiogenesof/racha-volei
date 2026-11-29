"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizer } from "@/lib/auth";
import { userError } from "@/lib/userError";

const CHANGES = {
  todos: { values: { test_only: false, active: true }, message: "Pesquisa liberada para todos os membros." },
  teste: { values: { test_only: true, active: true }, message: "Pesquisa voltou para o modo de teste." },
  encerrar: { values: { active: false }, message: "Pesquisa encerrada." },
  reabrir: { values: { active: true }, message: "Pesquisa reaberta." },
} as const;

export async function setSurveyMode(formData: FormData) {
  await requireOrganizer("admin");
  const change = CHANGES[String(formData.get("mode")) as keyof typeof CHANGES];
  if (!change) throw userError("Opção inválida.");
  const supabase = await createClient();
  const { error } = await supabase
    .from("team_survey_settings")
    .update({ ...change.values, updated_at: new Date().toISOString() })
    .eq("id", true);
  if (error) throw userError(error.message);
  revalidatePath("/", "layout");
  return change.message;
}
