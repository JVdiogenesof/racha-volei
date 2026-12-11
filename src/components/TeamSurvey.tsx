"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "@/components/AppLink";
import { ArrowLeft, ArrowRight, Check, CircleHelp, Loader2, PartyPopper } from "lucide-react";
import { saveSurveyAnswer } from "@/app/(app)/pesquisa/actions";
import type { SurveyAnswer, SurveyItem, SurveySide, TeamRating } from "@/lib/teamSurvey";
import { Avatar } from "./Avatar";
import { SetterBadge } from "./SetterBadge";
import { useToast } from "./Toast";

export type SurveyPlayer = { name: string; avatar: string | null };

const RATINGS: { value: TeamRating; label: string; tone: string }[] = [
  { value: "bom", label: "Bom", tone: "border-emerald-300 bg-emerald-400 text-emerald-950" },
  { value: "medio", label: "Médio", tone: "border-amber-300 bg-amber-300 text-amber-950" },
  { value: "ruim", label: "Ruim", tone: "border-rose-300 bg-rose-400 text-rose-950" },
];

const choice = (selected: boolean, tone = "border-purple-300 bg-purple-400 text-purple-950") =>
  `min-h-12 rounded-xl border px-2 text-sm font-black transition active:scale-[0.97] disabled:opacity-60 ${selected ? tone : "border-white/15 bg-white/[0.04] text-white hover:bg-white/10"}`;

export function TeamSurvey({
  items,
  players,
  initialAnswers,
}: {
  items: SurveyItem[];
  players: Record<string, SurveyPlayer>;
  initialAnswers: Record<string, SurveyAnswer>;
}) {
  const { showError } = useToast();
  const [answers, setAnswers] = useState<Record<string, SurveyAnswer>>(initialAnswers);
  const firstOpen = items.findIndex((_, i) => !initialAnswers[String(i)]);
  const [index, setIndex] = useState(firstOpen < 0 ? items.length : firstOpen);
  const [draft, setDraft] = useState<{ balance?: "equilibrado" | "desequilibrado"; winner?: "a" | "b" }>({});
  const [saving, startSaving] = useTransition();
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
  }, [index]);

  const answered = Object.keys(answers).length;
  const item = items[index];

  function go(next: number) {
    const saved = answers[String(next)];
    setDraft(saved && "winner" in saved ? { balance: saved.balance, winner: saved.winner } : {});
    setIndex(next);
  }

  function submit(answer: SurveyAnswer) {
    const current = index;
    startSaving(async () => {
      try {
        const result = await saveSurveyAnswer(current, answer);
        if (!result.ok) {
          showError(result.error);
          return;
        }
        const next = { ...answers, [String(current)]: answer };
        setAnswers(next);
        const pending = items.findIndex((_, i) => i > current && !next[String(i)]);
        const anyPending = items.findIndex((_, i) => !next[String(i)]);
        const target = pending >= 0 ? pending : anyPending >= 0 ? anyPending : items.length;
        const saved = next[String(target)];
        setDraft(saved && "winner" in saved ? { balance: saved.balance, winner: saved.winner } : {});
        setIndex(target);
      } catch {
        showError("Sem conexão: a resposta não foi salva. Tente de novo.");
      }
    });
  }

  if (!item) {
    return (
      <section className="rounded-3xl border border-emerald-300/30 bg-emerald-400/10 p-8 text-center">
        <PartyPopper className="mx-auto h-10 w-10 text-emerald-300" />
        <h2 className="mt-3 text-2xl font-black text-white">Pesquisa concluída!</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-white/70">Obrigado. Sua opinião vai ajudar a deixar os times mais equilibrados.</p>
        <div className="mt-5 flex flex-col items-center gap-2">
          <Link href="/" className="inline-flex min-h-12 items-center gap-1.5 rounded-xl bg-emerald-400 px-6 text-sm font-black text-emerald-950">
            Ir para o início <ArrowRight className="h-4 w-4" />
          </Link>
          <button type="button" onClick={() => go(items.length - 1)} className="min-h-10 text-xs font-semibold text-white/60 hover:underline">
            Rever minhas respostas
          </button>
        </div>
      </section>
    );
  }

  const saved = answers[String(index)];
  const isMatch = item.type === "match";
  const part = isMatch ? "Confrontos" : "Times";
  const sameKind = items.filter((other) => other.type === item.type);
  const position = sameKind.indexOf(item) + 1;

  const roster = (team: SurveySide, compact: boolean) => (
    <ul className={compact ? "space-y-1.5" : "grid grid-cols-2 gap-2"}>
      {team.players.map((id) => {
        const player = players[id] ?? { name: "Jogador", avatar: null };
        const setter = id === team.setter;
        return (
          <li key={id} className={`flex min-w-0 items-center gap-2 rounded-xl border px-2 py-1.5 ${setter ? "border-amber-300/50 bg-amber-300/10" : "border-white/10 bg-white/[0.03]"}`}>
            <Avatar src={player.avatar} name={player.name} size="sm" />
            <span className="min-w-0 flex-1">
              <span className={`block break-words font-semibold leading-tight text-white ${compact ? "text-xs" : "text-sm"}`}>{player.name}</span>
              {setter && (compact ? <span className="text-[9px] font-black uppercase text-amber-200">Levantador</span> : <span className="mt-0.5 inline-block"><SetterBadge /></span>)}
            </span>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div ref={top} className="scroll-mt-24 space-y-3">
      <div>
        <div className="flex items-center justify-between text-xs font-bold text-white/65">
          <span>{part} · {position} de {sameKind.length}</span>
          <span>{answered}/{items.length} respondidas</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-purple-400 to-pink-400 transition-all duration-300" style={{ width: `${(answered / items.length) * 100}%` }} />
        </div>
      </div>

      <section key={index} className="rounded-3xl border border-white/10 bg-white/[0.02] p-3">
        {item.type === "team" ? (
          <>
            <h2 className="mb-2.5 text-center text-base font-black text-white">Como é este time?</h2>
            {roster(item, false)}
          </>
        ) : (
          <>
            <h2 className="mb-2.5 text-center text-base font-black text-white">Olhe este confronto</h2>
            <div className="grid grid-cols-2 gap-2">
              {(["a", "b"] as const).map((key) => (
                <div key={key} className={`rounded-2xl border p-1.5 ${key === "a" ? "border-sky-300/40" : "border-orange-300/40"}`}>
                  <p className={`mb-1.5 text-center text-sm font-black ${key === "a" ? "text-sky-200" : "text-orange-200"}`}>Time {key.toUpperCase()}</p>
                  {roster(item[key], true)}
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {item.type === "team" ? (
        <div className="grid grid-cols-3 gap-2">
          {RATINGS.map((rating) => (
            <button key={rating.value} type="button" disabled={saving} onClick={() => submit({ rating: rating.value })} className={choice(Boolean(saved && "rating" in saved && saved.rating === rating.value), rating.tone)}>
              {rating.label}
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <fieldset>
            <legend className="mb-1.5 text-sm font-bold text-white">O jogo está:</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["equilibrado", "desequilibrado"] as const).map((value) => (
                <button key={value} type="button" disabled={saving} aria-pressed={draft.balance === value} onClick={() => setDraft((current) => ({ ...current, balance: value }))} className={choice(draft.balance === value)}>
                  {value === "equilibrado" ? "Equilibrado" : "Desequilibrado"}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1.5 text-sm font-bold text-white">Quem ganha?</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["a", "b"] as const).map((value) => (
                <button key={value} type="button" disabled={saving} aria-pressed={draft.winner === value} onClick={() => setDraft((current) => ({ ...current, winner: value }))} className={choice(draft.winner === value, value === "a" ? "border-sky-300 bg-sky-300 text-sky-950" : "border-orange-300 bg-orange-300 text-orange-950")}>
                  Time {value.toUpperCase()}
                </button>
              ))}
            </div>
          </fieldset>
          <button
            type="button"
            disabled={saving || !draft.balance || !draft.winner}
            onClick={() => submit({ balance: draft.balance!, winner: draft.winner! })}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-purple text-sm font-black text-white hover:bg-brand-purple-dark disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" strokeWidth={3} />} Confirmar
          </button>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <button type="button" disabled={saving || index === 0} onClick={() => go(index - 1)} className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-xs font-bold text-white/60 hover:text-white disabled:opacity-30">
          <ArrowLeft className="h-4 w-4" /> Voltar
        </button>
        <button type="button" disabled={saving} onClick={() => submit({ unknown: true })} className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold disabled:opacity-60 ${saved && "unknown" in saved ? "border-white/50 bg-white/15 text-white" : "border-white/15 text-white/70 hover:bg-white/5"}`}>
          {saving && item.type === "team" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CircleHelp className="h-4 w-4" />} Não conheço o suficiente
        </button>
      </div>
    </div>
  );
}
