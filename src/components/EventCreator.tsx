"use client";

import { useState } from "react";
import { CalendarDays, MapPin } from "lucide-react";
import { ActionForm } from "@/components/ActionForm";
import { EventLogo } from "@/components/EventLogo";
import { DEFAULT_LOGO_ID, DEFAULT_THEME_ID, EVENT_KINDS, EVENT_LOGOS, EVENT_THEMES, eventTheme, themedCardStyle, type EventKind } from "@/lib/eventStyle";

export type EventFormValues = {
  campaignId?: string;
  kind: EventKind;
  title: string;
  description: string;
  goal: string;
  logoId: string;
  themeId: string;
  /** Vazio = valor livre. */
  minAmount: string;
  eventDate: string;
  eventTime: string;
  location: string;
  showOnHome: boolean;
};

export const EMPTY_EVENT: EventFormValues = {
  kind: "confra",
  title: "",
  description: "",
  goal: "",
  logoId: DEFAULT_LOGO_ID,
  themeId: DEFAULT_THEME_ID,
  minAmount: "",
  eventDate: "",
  eventTime: "",
  location: "",
  showOnHome: true,
};

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const inputClass = "mt-1 block min-h-11 w-full rounded-xl border border-white/15 bg-[#21123d] px-3 text-sm text-white placeholder:text-white/30 focus:border-purple-300 focus:outline-none";

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-2">
      <legend className="flex items-center gap-2 text-sm font-bold text-white">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-[11px] font-black text-white/80">{n}</span> {title}
      </legend>
      {children}
    </fieldset>
  );
}

/** Criador (e editor) de eventos de apoio: tipo, nome, logo, cor, data, valor e card na tela inicial, com prévia ao vivo. */
export function EventCreator({
  action,
  initial = EMPTY_EVENT,
  submitLabel,
  successMessage,
  resetOnSuccess = false,
}: {
  action: (formData: FormData) => Promise<void | string>;
  initial?: EventFormValues;
  submitLabel: string;
  successMessage: string;
  resetOnSuccess?: boolean;
}) {
  const [values, setValues] = useState<EventFormValues>(initial);
  const [priceMode, setPriceMode] = useState<"free" | "min">(initial.minAmount ? "min" : "free");
  const set = <K extends keyof EventFormValues>(key: K, value: EventFormValues[K]) => setValues((current) => ({ ...current, [key]: value }));
  const theme = eventTheme(values.themeId);
  const minNumber = Number(values.minAmount.replace(",", "."));
  const dateLabel = values.eventDate
    ? new Date(`${values.eventDate}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", "")
    : null;

  return (
    <ActionForm
      action={action}
      successMessage={successMessage}
      resetOnSuccess={resetOnSuccess}
      onSuccess={resetOnSuccess ? () => { setValues(EMPTY_EVENT); setPriceMode("free"); } : undefined}
      className="space-y-4"
    >
      {values.campaignId && <input type="hidden" name="campaignId" value={values.campaignId} />}
      <input type="hidden" name="kind" value={values.kind} />
      <input type="hidden" name="logoId" value={values.logoId} />
      <input type="hidden" name="themeId" value={values.themeId} />
      <input type="hidden" name="priceMode" value={priceMode} />

      {/* Prévia ao vivo */}
      <div>
        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-white/45">Como vai aparecer</p>
        <div className="rounded-2xl border p-4" style={themedCardStyle(theme)}>
          <div className="flex items-start gap-3">
            <EventLogo logoId={values.logoId} themeId={values.themeId} size={64} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-black uppercase tracking-[0.18em]" style={{ color: theme.accent }}>{EVENT_KINDS.find((kind) => kind.id === values.kind)?.label}</p>
              <p className="text-lg font-black leading-tight text-white">{values.title.trim() || "Nome do evento"}</p>
              {(dateLabel || values.location.trim()) && (
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-semibold text-white/75">
                  {dateLabel && <span className="inline-flex items-center gap-1 capitalize"><CalendarDays className="h-3.5 w-3.5" /> {dateLabel}{values.eventTime ? ` · ${values.eventTime}` : ""}</span>}
                  {values.location.trim() && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {values.location.trim()}</span>}
                </p>
              )}
              {values.description.trim() && <p className="mt-1.5 line-clamp-3 whitespace-pre-line text-sm leading-relaxed text-white/70">{values.description.trim()}</p>}
            </div>
          </div>
          <p className="mt-3 rounded-lg px-3 py-2 text-xs font-bold text-white" style={{ background: theme.deep }}>
            {priceMode === "min" && Number.isFinite(minNumber) && minNumber > 0 ? `Valor mínimo ${money.format(minNumber)}` : "Valor livre"} · Pix
          </p>
        </div>
      </div>

      <Step n={1} title="Tipo">
        <div className="grid grid-cols-3 gap-2">
          {EVENT_KINDS.map((kind) => (
            <button key={kind.id} type="button" aria-pressed={values.kind === kind.id} onClick={() => set("kind", kind.id)} className={`min-h-11 rounded-xl border px-2 text-sm font-bold transition ${values.kind === kind.id ? "border-purple-300 bg-purple-500/25 text-white" : "border-white/15 bg-white/[0.03] text-white/70 hover:bg-white/10"}`}>
              {kind.label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-white/45">{EVENT_KINDS.find((kind) => kind.id === values.kind)?.hint}</p>
      </Step>

      <Step n={2} title="Nome e descrição">
        <input name="title" required minLength={2} maxLength={80} value={values.title} onChange={(event) => set("title", event.target.value)} placeholder="Ex.: Confra de fim de ano do VPA" aria-label="Nome" className={inputClass} />
        <textarea name="description" maxLength={600} rows={3} value={values.description} onChange={(event) => set("description", event.target.value)} placeholder="O que vai ter, o que está incluso, como funciona…" aria-label="Descrição" className={`${inputClass} py-2`} />
      </Step>

      <Step n={3} title="Logo">
        <div className="grid grid-cols-5 gap-2">
          {EVENT_LOGOS.map((logo) => (
            <button key={logo.id} type="button" aria-pressed={values.logoId === logo.id} aria-label={logo.label} onClick={() => set("logoId", logo.id)} className={`flex min-w-0 flex-col items-center gap-1 rounded-xl border px-0.5 py-1.5 transition ${values.logoId === logo.id ? "border-white/70 bg-white/10" : "border-white/10 hover:bg-white/5"}`}>
              <EventLogo logoId={logo.id} themeId={values.themeId} size={44} />
              <span className="whitespace-nowrap text-[9px] font-semibold tracking-tight text-white/60 sm:text-[10px]">{logo.label}</span>
            </button>
          ))}
        </div>
      </Step>

      <Step n={4} title="Cor">
        <div className="grid grid-cols-5 gap-2">
          {EVENT_THEMES.map((option) => (
            <button key={option.id} type="button" aria-pressed={values.themeId === option.id} aria-label={option.label} onClick={() => set("themeId", option.id)} className={`flex min-w-0 flex-col items-center gap-1 rounded-xl border px-0.5 py-1.5 transition ${values.themeId === option.id ? "border-white/70 bg-white/10" : "border-white/10 hover:bg-white/5"}`}>
              <span className="h-8 w-full rounded-lg" style={{ background: `linear-gradient(135deg, ${option.from}, ${option.to})` }} />
              <span className="whitespace-nowrap text-[9px] font-semibold tracking-tight text-white/60 sm:text-[10px]">{option.label}</span>
            </button>
          ))}
        </div>
      </Step>

      <Step n={5} title="Quando e onde (opcional)">
        {/* Um embaixo do outro: no celular os campos nativos de data e hora têm largura mínima e se sobrepunham lado a lado. */}
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block min-w-0 text-xs font-semibold text-white/60">
            Data
            <input type="date" name="eventDate" value={values.eventDate} onChange={(event) => set("eventDate", event.target.value)} className={`${inputClass} min-w-0 appearance-none [color-scheme:dark]`} />
          </label>
          <label className="block min-w-0 text-xs font-semibold text-white/60">
            Horário
            <input type="time" name="eventTime" value={values.eventTime} onChange={(event) => set("eventTime", event.target.value)} className={`${inputClass} min-w-0 appearance-none [color-scheme:dark]`} />
          </label>
        </div>
        <input name="location" maxLength={80} value={values.location} onChange={(event) => set("location", event.target.value)} placeholder="Local" aria-label="Local" className={inputClass} />
      </Step>

      <Step n={6} title="Valor no Pix">
        <div className="grid grid-cols-2 gap-2">
          {([["free", "Valor livre"], ["min", "Valor mínimo"]] as const).map(([mode, label]) => (
            <button key={mode} type="button" aria-pressed={priceMode === mode} onClick={() => setPriceMode(mode)} className={`min-h-11 rounded-xl border text-sm font-bold transition ${priceMode === mode ? "border-purple-300 bg-purple-500/25 text-white" : "border-white/15 bg-white/[0.03] text-white/70 hover:bg-white/10"}`}>
              {label}
            </button>
          ))}
        </div>
        {priceMode === "min" ? (
          <label className="block text-xs font-semibold text-white/60">
            Mínimo por pessoa (R$)
            <input name="minAmount" inputMode="decimal" required value={values.minAmount} onChange={(event) => set("minAmount", event.target.value)} placeholder="Ex.: 30" className={inputClass} />
          </label>
        ) : (
          <p className="text-[11px] text-white/45">Cada pessoa paga quanto quiser (a partir de R$ 1,00).</p>
        )}
        <label className="block text-xs font-semibold text-white/60">
          Meta em R$ (opcional)
          <input name="goal" inputMode="decimal" value={values.goal} onChange={(event) => set("goal", event.target.value)} placeholder="Ex.: 1500" className={inputClass} />
        </label>
      </Step>

      <Step n={7} title="Tela inicial">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/15 bg-white/[0.03] px-3 text-sm font-semibold text-white/85">
          <input type="checkbox" name="showOnHome" checked={values.showOnHome} onChange={(event) => set("showOnHome", event.target.checked)} className="h-5 w-5 accent-purple-400" />
          Mostrar o card deste evento na tela inicial
        </label>
      </Step>

      <button type="submit" className="min-h-12 w-full rounded-xl bg-purple-500 font-bold text-white hover:bg-purple-400">{submitLabel}</button>
    </ActionForm>
  );
}
