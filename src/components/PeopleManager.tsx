"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, Search, TriangleAlert, UserRoundCheck } from "lucide-react";
import { ActionForm } from "@/components/ActionForm";
import { Avatar } from "@/components/Avatar";
import { NicknameBadge } from "@/components/NicknameBadge";
import { RemoveMemberButton } from "@/components/RemoveMemberButton";
import { SkillSlider } from "@/components/SkillSlider";
import { SKILL_CATEGORIES, SKILL_LABELS, type RatingsByCategory } from "@/lib/scoring";
import { removeMember, restoreMember, setInvitedBy, setOrganizerRatings, setPlayerPosition, updatePlayerProfile } from "@/app/(app)/admin/jogadores/actions";

export type ManagedPerson = {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  nickname: string | null;
  isOrganizer: boolean;
  /** Levantador (true) ou atacante (false). */
  isSetter: boolean;
  /** Rachas encerrados em que a pessoa jogou. */
  played: number;
  lastDate: string | null;
  daysAway: number | null;
  joinedAt: string;
  /** Fins de semana seguidos sem vir (organizadores não entram na regra). */
  streak: number;
  /** Nota geral; só vem preenchida para quem pode ver notas. */
  overall: number | null;
  hasRating: boolean;
  ratings: RatingsByCategory;
  /** Quem chamou a pessoa para o grupo. */
  invitedBy: string | null;
};

export type OutsidePerson = {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  kind: "faltas" | "removido" | "suspenso";
  /** Data da remoção por faltas. */
  since: string | null;
};

export type PeopleFilter = "todos" | "levantadores" | "atacantes" | "risco" | "sumidos" | "nunca" | "semnota" | "fora";

const PAGE_SIZE = 40;
const AWAY_DAYS = 60;

const shortDate = (date: string) => new Date(date.length > 10 ? date : `${date}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza" });
const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("pt-BR");
const score = (value: number) => value.toFixed(1).replace(".", ",");

export function PeopleManager({
  people,
  outside,
  alertAt,
  removeAt,
  initialFilter = "todos",
  initialOpenId = null,
}: {
  people: ManagedPerson[];
  outside: OutsidePerson[];
  alertAt: number;
  removeAt: number;
  initialFilter?: PeopleFilter;
  initialOpenId?: string | null;
}) {
  const [filter, setFilter] = useState<PeopleFilter>(initialFilter);
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(initialOpenId);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const matches = (name: string) => normalize(name).includes(normalize(query.trim()));
  // Regra de faltas e tempo sem jogar não valem para organizadores.
  const tests: Record<Exclude<PeopleFilter, "fora">, (person: ManagedPerson) => boolean> = {
    todos: () => true,
    levantadores: (person) => person.isSetter,
    atacantes: (person) => !person.isSetter,
    risco: (person) => person.streak >= alertAt,
    sumidos: (person) => !person.isOrganizer && person.played > 0 && (person.daysAway ?? 0) >= AWAY_DAYS,
    nunca: (person) => !person.isOrganizer && person.played === 0,
    semnota: (person) => !person.hasRating,
  };
  const chips: [PeopleFilter, string, number][] = [
    ["todos", "Todos", people.length],
    ["levantadores", "Levantadores", people.filter(tests.levantadores).length],
    ["atacantes", "Atacantes", people.filter(tests.atacantes).length],
    ["risco", "Perto de sair", people.filter(tests.risco).length],
    ["sumidos", `${AWAY_DAYS}+ dias sem vir`, people.filter(tests.sumidos).length],
    ["nunca", "Nunca jogaram", people.filter(tests.nunca).length],
    ["semnota", "Sem nota", people.filter(tests.semnota).length],
    ["fora", "Fora do grupo", outside.length],
  ];

  const list = filter === "fora"
    ? []
    : people.filter((person) => tests[filter](person) && matches(person.fullName)).sort((a, b) =>
      filter === "risco" ? b.streak - a.streak || a.fullName.localeCompare(b.fullName, "pt-BR")
        : filter === "sumidos" ? (b.daysAway ?? 0) - (a.daysAway ?? 0)
          : a.fullName.localeCompare(b.fullName, "pt-BR"));
  // Na busca em "Todos", quem está fora do grupo também aparece.
  const outsideList = filter === "fora" || (filter === "todos" && query.trim()) ? outside.filter((person) => matches(person.fullName)) : [];

  function pick(next: PeopleFilter) {
    setFilter(next);
    setOpenId(null);
    setLimit(PAGE_SIZE);
  }

  return (
    <div className="space-y-3">
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
        <input
          type="search"
          value={query}
          onChange={(event) => { setQuery(event.target.value); setLimit(PAGE_SIZE); }}
          placeholder="Buscar pessoa"
          aria-label="Buscar pessoa"
          className="min-h-11 w-full rounded-xl border border-white/15 bg-white/[0.04] pl-9 pr-3 text-sm text-white placeholder:text-white/35 focus:border-purple-300/50 focus:outline-none"
        />
      </label>

      <div role="group" aria-label="Filtro" className="flex flex-wrap gap-1.5">
        {chips.map(([key, label, count]) => {
          const active = filter === key;
          const alert = key === "risco" && count > 0;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => pick(key)}
              className={`min-h-9 rounded-full px-3 text-xs font-bold transition ${active ? "bg-brand-purple text-white" : alert ? "border border-red-400/40 bg-red-500/10 text-red-100" : "border border-white/10 bg-white/[0.035] text-white/60 hover:bg-white/10"}`}
            >
              {label} <span className="tabular-nums opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      {list.length > 0 && (
        <ul className="divide-y divide-white/8 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]">
          {list.slice(0, limit).map((person) => (
            <PersonRow key={person.id} members={people} person={person} open={openId === person.id} onToggle={() => setOpenId(openId === person.id ? null : person.id)} alertAt={alertAt} removeAt={removeAt} />
          ))}
        </ul>
      )}
      {list.length > limit && (
        <button type="button" onClick={() => setLimit(limit + PAGE_SIZE)} className="min-h-11 w-full rounded-xl border border-white/15 text-sm font-semibold text-white/75 hover:bg-white/5">
          Mostrar mais ({list.length - limit})
        </button>
      )}

      {outsideList.length > 0 && (
        <section className="space-y-1.5">
          {filter !== "fora" && <h2 className="px-0.5 text-[11px] font-black uppercase tracking-[0.12em] text-white/40">Fora do grupo</h2>}
          <ul className="divide-y divide-white/8 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]">
            {outsideList.map((person) => (
              <li key={person.id} className="flex min-w-0 items-center gap-3 px-3 py-2.5">
                <Avatar src={person.avatarUrl} name={person.fullName} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sm font-bold leading-tight text-white">{person.fullName}</span>
                  <span className={`mt-0.5 block text-[11px] font-semibold ${person.kind === "faltas" ? "text-red-200" : person.kind === "suspenso" ? "text-amber-200" : "text-white/50"}`}>
                    {person.kind === "faltas" ? `Saiu por faltas${person.since ? ` em ${shortDate(person.since)}` : ""}` : person.kind === "suspenso" ? "Suspensão" : "Removido pela organização"}
                  </span>
                </span>
                <ActionForm action={restoreMember} successMessage={`${person.fullName} recuperou o acesso.`} className="shrink-0">
                  <input type="hidden" name="profileId" value={person.id} />
                  <button type="submit" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-emerald-300/30 bg-emerald-500/15 px-3 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25">
                    <UserRoundCheck className="h-4 w-4" /> Restaurar
                  </button>
                </ActionForm>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!list.length && !outsideList.length && (
        <p className="rounded-2xl border border-white/10 px-4 py-8 text-center text-sm text-white/50">
          {query.trim() ? "Ninguém com esse nome neste filtro." : "Ninguém neste filtro."}
        </p>
      )}
    </div>
  );
}

function PersonRow({ person, members, open, onToggle, alertAt, removeAt }: { members: ManagedPerson[]; person: ManagedPerson; open: boolean; onToggle: () => void; alertAt: number; removeAt: number }) {
  const [editingProfile, setEditingProfile] = useState(false);
  const atRisk = person.streak >= alertAt;
  const away = person.daysAway === null ? "Ainda não jogou" : person.daysAway === 0 ? "Jogou hoje" : person.daysAway === 1 ? "Jogou ontem" : `Jogou há ${person.daysAway} dias`;

  return (
    <li className={open ? "bg-white/[0.04]" : ""}>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full min-w-0 items-center gap-3 px-3 py-2.5 text-left hover:bg-white/5">
        <Avatar src={person.avatarUrl} name={person.fullName} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-bold leading-tight text-white">{person.fullName}</span>
          {atRisk ? (
            <span className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-red-200">
              <TriangleAlert className="h-3 w-3 shrink-0" strokeWidth={2.5} /> {person.streak >= removeAt ? `${person.streak} fins de semana sem vir · passou do limite` : `${person.streak}/${removeAt} fins de semana sem vir`}
            </span>
          ) : (
            <span className="mt-0.5 block text-[11px] text-white/50">
              {person.isOrganizer ? "Organização · " : ""}<span className={person.isSetter ? "font-bold text-sky-200" : "font-bold text-orange-200"}>{person.isSetter ? "Levantador" : "Atacante"}</span> · {away}
            </span>
          )}
        </span>
        {!person.hasRating ? (
          <span className="shrink-0 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">sem nota</span>
        ) : person.overall !== null ? (
          <span className="shrink-0 rounded-lg bg-purple-400/15 px-2 py-1 text-sm font-black tabular-nums text-purple-100">{score(person.overall)}</span>
        ) : null}
        <ChevronDown className={`h-4 w-4 shrink-0 text-white/35 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="space-y-4 px-3 pb-4 pt-1">
          <dl className="grid grid-cols-3 gap-1.5">
            <Fact label="Rachas">{person.played}</Fact>
            <Fact label={person.lastDate ? "Última vez" : "Cadastro"}>{shortDate(person.lastDate ?? person.joinedAt)}</Fact>
            <Fact label="Sem vir" alert={atRisk}>{person.isOrganizer ? "—" : person.streak >= removeAt ? person.streak : `${person.streak}/${removeAt}`}</Fact>
          </dl>
          {atRisk && (
            <p className="rounded-xl bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-100">
              {person.streak >= removeAt
                ? "Já passou do limite: a remoção automática acontece quando o próximo racha for encerrado."
                : removeAt - person.streak === 1 ? "Falta 1 fim de semana para a remoção automática." : `Faltam ${removeAt - person.streak} fins de semana para a remoção automática.`}
            </p>
          )}

          <ActionForm action={setPlayerPosition} successMessage={`${person.fullName} agora é ${person.isSetter ? "atacante" : "levantador"}.`} className="space-y-2">
            <input type="hidden" name="profileId" value={person.id} />
            <input type="hidden" name="position" value={person.isSetter ? "attacker" : "setter"} />
            <h3 className="text-[11px] font-black uppercase tracking-[0.12em] text-white/50">Posição</h3>
            <div className="flex items-center gap-3">
              <span className={`rounded-full px-3 py-1.5 text-xs font-black ${person.isSetter ? "bg-sky-400/15 text-sky-100" : "bg-orange-400/15 text-orange-100"}`}>{person.isSetter ? "Levantador" : "Atacante"}</span>
              <button type="submit" className="min-h-10 flex-1 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-bold text-white hover:bg-white/10">
                Mudar para {person.isSetter ? "atacante" : "levantador"}
              </button>
            </div>
          </ActionForm>

          <ActionForm action={setOrganizerRatings} successMessage={`Nota de ${person.fullName} salva!`} className="space-y-3">
            <input type="hidden" name="profileId" value={person.id} />
            <h3 className="text-[11px] font-black uppercase tracking-[0.12em] text-white/50">Nota do organizador</h3>
            <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
              {SKILL_CATEGORIES.map((category) => (
                <SkillSlider key={category} name={category} label={SKILL_LABELS[category]} defaultValue={person.ratings[category] ?? 2.5} />
              ))}
            </div>
            <button type="submit" className="min-h-11 w-full rounded-xl bg-brand-purple px-4 text-sm font-bold text-white hover:bg-brand-purple-dark">Salvar nota</button>
          </ActionForm>

          <div className="border-t border-white/10 pt-3">
            <button type="button" aria-expanded={editingProfile} onClick={() => setEditingProfile(!editingProfile)} className="flex min-h-10 w-full items-center justify-between gap-2 text-left text-sm font-bold text-white/80">
              <span className="flex min-w-0 flex-wrap items-center gap-2">Nome e insígnia <NicknameBadge text={person.nickname} /></span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-white/35 transition-transform ${editingProfile ? "rotate-180" : ""}`} />
            </button>
            {editingProfile && (
              <ActionForm action={updatePlayerProfile} successMessage={`Perfil de ${person.fullName} atualizado!`} className="mt-2 space-y-3">
                <input type="hidden" name="profileId" value={person.id} />
                <label className="block text-xs font-medium text-white/60">
                  Nome completo
                  <input name="fullName" defaultValue={person.fullName} required className="mt-1 w-full rounded-lg border border-white/15 bg-transparent px-3 py-2 text-sm text-white" />
                </label>
                <label className="block text-xs font-medium text-white/60">
                  Insígnia (apelido divertido)
                  <input name="nicknameBadge" defaultValue={person.nickname ?? ""} maxLength={40} placeholder="ex: só tenho ataque 🔥" className="mt-1 w-full rounded-lg border border-white/15 bg-transparent px-3 py-2 text-sm text-white" />
                </label>
                <button type="submit" className="min-h-10 w-full rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-bold text-white hover:bg-white/10">Salvar nome e insígnia</button>
              </ActionForm>
            )}
          </div>

          {/* Só faz sentido para quem está começando (ou já tem a indicação marcada). */}
          {(person.played <= 2 || person.invitedBy) && !person.isOrganizer && (
            <ActionForm action={setInvitedBy} successMessage="Indicação salva." className="space-y-2 border-t border-white/10 pt-3">
              <input type="hidden" name="profileId" value={person.id} />
              <label className="block text-xs font-medium text-white/60">
                Quem indicou
                <select key={person.invitedBy ?? "ninguem"} name="invitedBy" defaultValue={person.invitedBy ?? ""} className="mt-1 min-h-11 w-full rounded-lg border border-white/15 bg-[#171122] px-3 text-sm text-white">
                  <option value="">Ninguém marcado</option>
                  {members.filter((member) => member.id !== person.id).map((member) => <option key={member.id} value={member.id}>{member.fullName}</option>)}
                </select>
              </label>
              <p className="text-[11px] leading-relaxed text-white/45">Quem indicou ganha moedas quando a pessoa jogar 2 rachas. Só vale para quem começou a jogar a partir de 01/12.</p>
              <button type="submit" className="min-h-10 w-full rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-bold text-white hover:bg-white/10">Salvar indicação</button>
            </ActionForm>
          )}

          {!person.isOrganizer && (
            <div className="flex justify-end border-t border-white/10 pt-3">
              <RemoveMemberButton profileId={person.id} fullName={person.fullName} action={removeMember} />
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function Fact({ label, children, alert = false }: { label: string; children: ReactNode; alert?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl bg-black/20 px-2 py-2 text-center">
      <dt className="text-[10px] font-bold uppercase tracking-wide text-white/40">{label}</dt>
      <dd className={`mt-0.5 text-sm font-black tabular-nums ${alert ? "text-red-200" : "text-white"}`}>{children}</dd>
    </div>
  );
}
