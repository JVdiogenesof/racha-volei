import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { FEEDBACK_MAX_COMMENT } from "@/lib/rachaFeedback";
import { RachaFeedbackForm } from "@/components/RachaFeedbackForm";

export default async function AvaliacaoPage() {
  const profile = await requireProfile();
  if (profile.status !== "approved") {
    return <p className="rounded-2xl border border-white/10 p-6 text-center text-sm text-white/60">A avaliação é para membros aprovados.</p>;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("racha_feedback").select("location, booking, balance, communication, rules, ranking, events, comment").eq("profile_id", profile.id).maybeSingle();
  return (
    <div className="mx-auto max-w-xl space-y-3">
      <header>
        <h1 className="text-2xl font-black text-white">Pesquisa de Satisfação – Vôlei por Amor 🏐</h1>
        <p className="mt-1 text-sm leading-relaxed text-white/70">
          Queremos saber como você avalia a sua experiência no Vôlei por Amor. Sua opinião é muito importante para continuarmos aprimorando nosso racha.
        </p>
        <p className="mt-1.5 text-xs text-white/50">
          Tempo estimado de resposta: 1 a 2 minutos. A organização vê a resposta de cada pessoa. {data ? "Você já respondeu e pode mudar quando quiser." : "Quem responde pela primeira vez ganha Moedas VPA."}
        </p>
      </header>
      <RachaFeedbackForm initial={data ?? null} maxComment={FEEDBACK_MAX_COMMENT} />
    </div>
  );
}
