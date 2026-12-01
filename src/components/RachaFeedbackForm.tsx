"use client";

import { useState } from "react";
import { HeartHandshake } from "lucide-react";
import { ActionForm } from "./ActionForm";
import { FEEDBACK_QUESTIONS, FEEDBACK_SCALE } from "@/lib/rachaFeedback";
import { saveRachaFeedback } from "@/app/(app)/avaliacao/actions";

type Initial = Record<string, number | string | null> | null;

export function RachaFeedbackForm({ initial, maxComment }: { initial: Initial; maxComment: number }) {
  const [answered, setAnswered] = useState(() => new Set(FEEDBACK_QUESTIONS.filter((question) => typeof initial?.[question.key] === "number").map((question) => question.key)));
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <section className="rounded-3xl border border-fuchsia-300/30 bg-gradient-to-b from-[#3a2285] to-[#160b3a] p-6 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
          <HeartHandshake className="h-7 w-7 text-pink-200" />
        </span>
        <h2 className="mt-3 text-xl font-black text-white">Obrigado pela sua participação!</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/80">
          Sua opinião contribui diretamente para o crescimento do Vôlei por Amor.
          {initial ? "" : " E, por completar esta missão, você receberá Moedas VPA em seu saldo na plataforma. 💙🏐"}
        </p>
        <button type="button" onClick={() => setDone(false)} className="mt-4 min-h-11 rounded-xl border border-white/20 px-4 text-sm font-bold text-white/80">
          Rever minhas respostas
        </button>
      </section>
    );
  }

  return (
    <ActionForm action={saveRachaFeedback} successMessage="Respostas enviadas. Obrigado!" onSuccess={() => setDone(true)} className="space-y-3">
      <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-3.5">
        <h2 className="text-sm font-bold text-white">1. De 0 a 5, qual é o seu nível de satisfação com cada um dos aspectos abaixo?</h2>
        <ul className="mt-2 space-y-0.5 text-xs text-white/65">
          {FEEDBACK_SCALE.map((label, value) => (
            <li key={label}><span className="font-black tabular-nums text-white">{value}</span> – {label}</li>
          ))}
        </ul>
      </section>

      {FEEDBACK_QUESTIONS.map((question, index) => (
        <fieldset key={question.key} className="rounded-2xl border border-white/10 bg-white/[0.035] p-3.5">
          <legend className="px-1 text-sm font-bold text-white">{index + 1}. {question.label}</legend>
          <div className="mt-2 grid grid-cols-6 gap-1.5">
            {[0, 1, 2, 3, 4, 5].map((value) => (
              <label key={value} className="cursor-pointer">
                <input
                  type="radio"
                  name={question.key}
                  value={value}
                  required
                  defaultChecked={initial?.[question.key] === value}
                  onChange={() => setAnswered((current) => new Set(current).add(question.key))}
                  className="peer sr-only"
                />
                <span className="flex min-h-11 items-center justify-center rounded-xl border border-white/15 text-base font-black tabular-nums text-white/70 transition peer-checked:border-fuchsia-300 peer-checked:bg-fuchsia-400 peer-checked:text-fuchsia-950 peer-focus-visible:ring-2 peer-focus-visible:ring-fuchsia-300">
                  {value}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <label className="block rounded-2xl border border-white/10 bg-white/[0.035] p-3.5">
        <span className="text-sm font-bold text-white">2. Espaço aberto para sua opinião</span>
        <span className="ml-1 text-xs text-white/45">(opcional)</span>
        <span className="mt-1 block text-xs leading-relaxed text-white/60">Deixe suas sugestões, elogios ou críticas. O que podemos melhorar e o que você acredita que devemos manter no VPA?</span>
        <textarea name="comment" rows={4} maxLength={maxComment} defaultValue={(initial?.comment as string | null) ?? ""} className="mt-2 w-full resize-none rounded-xl border border-white/15 bg-[#171122] p-3 text-sm text-white placeholder:text-white/30" />
      </label>

      <p className="text-center text-xs font-semibold text-white/55">{answered.size} de {FEEDBACK_QUESTIONS.length} critérios avaliados</p>
      <button type="submit" className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-fuchsia-400 text-sm font-black uppercase tracking-wide text-fuchsia-950">
        {initial ? "Atualizar respostas" : "Enviar respostas"}
      </button>
    </ActionForm>
  );
}
