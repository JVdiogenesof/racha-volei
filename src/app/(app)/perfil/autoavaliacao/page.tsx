import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getPlayerRatings } from "@/lib/ratings";
import { SKILL_CATEGORIES, SKILL_LABELS } from "@/lib/scoring";
import { SkillSlider } from "@/components/SkillSlider";
import { ActionForm } from "@/components/ActionForm";
import { PageHeader } from "@/components/PageHeader";
import { Gauge } from "lucide-react";
import { updateSelfRatings } from "../actions";

export default async function PerfilAutoavaliacaoPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const { self } = await getPlayerRatings(supabase, profile.id);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader eyebrow="Meu perfil" title="Autoavaliação" description="Seja honesto: sua nota final também depende da avaliação dos organizadores." icon={<Gauge className="h-5 w-5" />} backHref="/perfil" backLabel="Voltar para Meu perfil" />

      <ActionForm
        action={updateSelfRatings}
        successMessage="Autoavaliação salva!"
        className="space-y-5 rounded-2xl border border-white/10 bg-white/[0.045] p-4"
      >
        {SKILL_CATEGORIES.map((c) => (
          <SkillSlider key={c} name={c} label={SKILL_LABELS[c]} defaultValue={self[c] ?? 2.5} />
        ))}
        <button
          type="submit"
          className="min-h-11 w-full rounded-xl bg-gradient-to-r from-fuchsia-500 to-violet-600 px-4 text-sm font-black text-white shadow-[0_6px_18px_rgba(168,85,247,0.35)] active:scale-[0.99]"
        >
          Salvar autoavaliação
        </button>
      </ActionForm>
    </div>
  );
}
