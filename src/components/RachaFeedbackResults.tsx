import Link from "@/components/AppLink";
import { Avatar } from "./Avatar";
import { FEEDBACK_QUESTIONS, type FeedbackKey } from "@/lib/rachaFeedback";

export type FeedbackRow = Record<FeedbackKey, number> & { profile_id: string; full_name: string; avatar_url: string | null; comment: string | null };

/** Resumo da avaliação do racha e a resposta de cada pessoa. */
export function RachaFeedbackResults({ rows, members }: { rows: FeedbackRow[]; members: number }) {
  const average = (key: FeedbackKey) => (rows.length ? rows.reduce((sum, row) => sum + row[key], 0) / rows.length : 0);
  const overall = rows.length ? FEEDBACK_QUESTIONS.reduce((sum, question) => sum + average(question.key), 0) / FEEDBACK_QUESTIONS.length : 0;
  const sorted = [...FEEDBACK_QUESTIONS].sort((a, b) => average(a.key) - average(b.key));

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-black text-white">Pesquisa de satisfação</h1>
        <p className="mt-0.5 text-sm text-white/60">{rows.length} de {members} membros responderam.</p>
      </header>

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-white/10 p-6 text-center text-sm text-white/60">Ainda não há respostas.</p>
      ) : (
        <>
          <section className="rounded-2xl border border-fuchsia-300/25 bg-fuchsia-400/10 p-4 text-center">
            <p className="text-4xl font-black tabular-nums text-white">{overall.toFixed(1)}</p>
            <p className="text-[11px] font-bold uppercase tracking-wide text-fuchsia-100/70">Nota geral, de 0 a 5</p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-white">Por tema (do que mais precisa melhorar ao melhor)</h2>
            {sorted.map((question) => {
              const value = average(question.key);
              const counts = [0, 1, 2, 3, 4, 5].map((score) => rows.filter((row) => row[question.key] === score).length);
              return (
                <div key={question.key} className="rounded-2xl border border-white/10 bg-white/[0.035] p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-bold text-white">{question.label}</p>
                    <p className="text-lg font-black tabular-nums text-white">{value.toFixed(1)}</p>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#ff7ae8] to-[#c084fc]" style={{ width: `${(value / 5) * 100}%` }} />
                  </div>
                  <p className="mt-2 text-[11px] tabular-nums text-white/45">
                    {counts.map((count, score) => `${score}: ${count}`).join("  ·  ")}
                  </p>
                </div>
              );
            })}
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-white">Resposta de cada um ({rows.length})</h2>
            {rows.map((row) => {
              const mean = FEEDBACK_QUESTIONS.reduce((sum, question) => sum + row[question.key], 0) / FEEDBACK_QUESTIONS.length;
              return (
                <details key={row.profile_id} className="group rounded-2xl border border-white/10 bg-white/[0.035]">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 p-3">
                    <Avatar src={row.avatar_url} name={row.full_name} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">{row.full_name}</span>
                    {row.comment && <span className="rounded-full bg-fuchsia-400/20 px-2 py-0.5 text-[10px] font-bold uppercase text-fuchsia-100">Comentou</span>}
                    <span className="text-base font-black tabular-nums text-white">{mean.toFixed(1)}</span>
                  </summary>
                  <div className="space-y-2 border-t border-white/10 p-3">
                    <ul className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
                      {FEEDBACK_QUESTIONS.map((question) => (
                        <li key={question.key} className="flex items-center justify-between gap-2 text-white/75">
                          <span>{question.label}</span>
                          <span className="font-black tabular-nums text-white">{row[question.key]}</span>
                        </li>
                      ))}
                    </ul>
                    {row.comment && <p className="whitespace-pre-line rounded-xl bg-black/25 p-3 text-sm leading-relaxed text-white/85">{row.comment}</p>}
                  </div>
                </details>
              );
            })}
          </section>
        </>
      )}
      <Link href="/avaliacao" className="inline-flex min-h-11 items-center rounded-xl border border-white/15 px-3 text-sm font-bold text-white">Abrir a avaliação</Link>
    </div>
  );
}
