import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { canTakeSurvey, ensureSurveyResponse, getSurveySettings } from "@/lib/teamSurveyData";
import { ConfirmActionButton } from "@/components/ConfirmActionButton";
import { resetTestSurvey } from "./actions";
import { TeamSurvey, type SurveyPlayer } from "@/components/TeamSurvey";

export default async function PesquisaPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const note = (text: string) => <p className="rounded-2xl border border-white/10 p-6 text-center text-sm text-white/60">{text}</p>;

  const settings = await getSurveySettings(supabase);
  if (!settings || !canTakeSurvey(settings, profile)) return note("A pesquisa não está disponível para você agora.");

  const response = await ensureSurveyResponse(supabase, profile.id);
  if (!response) return note("Ainda não há jogadores suficientes para montar a pesquisa.");

  const ids = [...new Set(response.items.flatMap((item) => (item.type === "team" ? item.players : [...item.a.players, ...item.b.players])))];
  const { data: people } = await supabase.from("profiles").select("id, full_name, avatar_url").in("id", ids);
  const players: Record<string, SurveyPlayer> = Object.fromEntries(
    (people ?? []).map((row) => [row.id as string, { name: String(row.full_name), avatar: (row.avatar_url as string | null) ?? null }]),
  );

  return (
    <div className="mx-auto max-w-xl space-y-3">
      <header>
        <h1 className="text-2xl font-black text-white">Pesquisa dos times</h1>
        <p className="mt-0.5 text-xs leading-relaxed text-white/55">
          Dê sua opinião sincera para os times ficarem mais equilibrados. Os outros jogadores não veem suas respostas. Dá para parar e continuar depois.
        </p>
      </header>
      {settings.test_only && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/40 bg-amber-400/10 px-3 py-2">
          <p className="min-w-0 flex-1 text-xs font-semibold text-amber-100">Modo de teste: só os testadores veem a pesquisa.</p>
          <ConfirmActionButton
            action={resetTestSurvey}
            fields={{}}
            confirmMessage="Apagar o seu teste e sortear outros times?"
            successMessage="Novos times sorteados!"
            className="inline-flex min-h-9 items-center rounded-lg border border-amber-200/40 px-2.5 text-xs font-bold text-amber-50 hover:bg-white/5"
          >
            Sortear outros times
          </ConfirmActionButton>
        </div>
      )}
      <TeamSurvey key={response.started_at} items={response.items} players={players} initialAnswers={response.answers} />
    </div>
  );
}
