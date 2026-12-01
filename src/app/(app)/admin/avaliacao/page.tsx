import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { organizerCan, requireOrganizer } from "@/lib/auth";
import { RachaFeedbackResults, type FeedbackRow } from "@/components/RachaFeedbackResults";

export default async function AdminAvaliacaoPage() {
  const organizer = await requireOrganizer();
  if (!organizerCan(organizer, "admin")) redirect("/admin");
  const supabase = await createClient();
  const [{ data, error }, { count: members }] = await Promise.all([
    supabase.rpc("racha_feedback_results"),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("status", "approved"),
  ]);
  if (error) return <p className="text-sm text-white/60">Não foi possível carregar a avaliação.</p>;
  return <RachaFeedbackResults rows={(data ?? []) as FeedbackRow[]} members={members ?? 0} />;
}
