import Link from "@/components/AppLink";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { organizerCan, requireOrganizer } from "@/lib/auth";
import { getSurveySettings } from "@/lib/teamSurveyData";
import { PageHeader } from "@/components/PageHeader";
import { Scale } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { ConfirmActionButton } from "@/components/ConfirmActionButton";
import { setSurveyMode } from "./actions";

type Person = { id: string; name: string; avatar: string | null; answered: number; total: number };

/** Acompanhamento de participação. As respostas de cada um não aparecem aqui. */
export default async function AdminPesquisaPage() {
  const organizer = await requireOrganizer();
  if (!organizerCan(organizer, "admin")) redirect("/admin");
  const supabase = await createClient();
  const settings = await getSurveySettings(supabase);
  if (!settings) return <p className="text-sm text-white/60">Não foi possível carregar a pesquisa.</p>;

  const [{ data: members }, { data: responses }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, avatar_url").eq("status", "approved").order("full_name"),
    supabase.from("team_survey_responses").select("profile_id, items, answers, completed_at"),
  ]);
  const byProfile = new Map((responses ?? []).map((row) => [row.profile_id as string, row]));
  const audience = (members ?? []).filter((row) => !settings.test_only || settings.tester_ids.includes(row.id as string));

  const done: Person[] = [];
  const partial: Person[] = [];
  const none: Person[] = [];
  for (const row of audience) {
    const response = byProfile.get(row.id as string);
    const answered = Object.keys((response?.answers as object | undefined) ?? {}).length;
    const person = { id: row.id as string, name: String(row.full_name), avatar: (row.avatar_url as string | null) ?? null, answered, total: (response?.items as unknown[] | undefined)?.length ?? 0 };
    if (response?.completed_at) done.push(person);
    else if (answered > 0) partial.push(person);
    else none.push(person);
  }

  const button = "inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-bold";
  const status = !settings.active ? "Encerrada" : settings.test_only ? "Em teste: só os testadores veem" : "Aberta para todos os membros";

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Administração" title="Pesquisa dos times" description={status} icon={<Scale className="h-5 w-5" />} />

      <section className="grid grid-cols-3 gap-2 text-center">
        {[
          ["Concluíram", done.length],
          ["Pela metade", partial.length],
          ["Faltam", none.length],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.035] p-3">
            <p className="text-2xl font-black tabular-nums text-white">{value}</p>
            <p className="text-[11px] font-bold uppercase tracking-wide text-white/45">{label}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-wrap gap-2">
        <Link href="/pesquisa" className={`${button} border border-white/15 text-white`}>Abrir a pesquisa</Link>
        {settings.active && settings.test_only && (
          <ConfirmActionButton action={setSurveyMode} fields={{ mode: "todos" }} confirmMessage="Liberar a pesquisa para todos os membros aprovados? Ela vai aparecer para eles assim que entrarem no app." successMessage="Liberada." className={`${button} bg-emerald-400 text-emerald-950`}>
            Liberar para todos
          </ConfirmActionButton>
        )}
        {settings.active && !settings.test_only && (
          <ConfirmActionButton action={setSurveyMode} fields={{ mode: "teste" }} confirmMessage="Voltar para o teste? Os outros membros deixam de ver a pesquisa." successMessage="Modo de teste." className={`${button} border border-amber-300/40 text-amber-100`}>
            Voltar ao teste
          </ConfirmActionButton>
        )}
        <ConfirmActionButton action={setSurveyMode} fields={{ mode: settings.active ? "encerrar" : "reabrir" }} confirmMessage={settings.active ? "Encerrar a pesquisa? Ninguém consegue responder enquanto estiver encerrada." : undefined} successMessage="Pronto." className={`${button} border border-white/15 text-white/75`}>
          {settings.active ? "Encerrar" : "Reabrir"}
        </ConfirmActionButton>
      </section>

      <PeopleList title="Concluíram" people={done} />
      <PeopleList title="Pela metade" people={partial} showProgress />
      <PeopleList title="Ainda não responderam" people={none} />
    </div>
  );
}

function PeopleList({ title, people, showProgress = false }: { title: string; people: Person[]; showProgress?: boolean }) {
  if (!people.length) return null;
  return (
    <section className="space-y-1.5">
      <h2 className="text-sm font-bold text-white">{title} · {people.length}</h2>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {people.map((person) => (
          <li key={person.id} className="flex items-center gap-2.5 rounded-xl border border-white/10 px-2.5 py-1.5">
            <Avatar src={person.avatar} name={person.name} size="sm" />
            <span className="min-w-0 flex-1 truncate text-sm text-white">{person.name}</span>
            {showProgress && <span className="text-xs tabular-nums text-white/50">{person.answered}/{person.total}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
