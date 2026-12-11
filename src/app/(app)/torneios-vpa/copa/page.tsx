import type { ReactNode } from "react";
import Link from "@/components/AppLink";
import {
  ArrowRight,
  BadgeCheck,
  ChevronDown,
  ClipboardCheck,
  Crown,
  ListChecks,
  Medal,
  RefreshCw,
  Target,
  Trophy,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getActiveCommunity, COMMUNITY_INFO } from "@/lib/community";
import { confirmDeadlineFor, cupCapacity, cupFinalDateLabel, daysUntilInBrazil, getCupExcludedIds, getCupRankingQueue, getEventChampionIds, getFeaturedCup, missingSetterSlots, type Cup, type CupQualifiedSource } from "@/lib/copaVpa";
import { Avatar } from "@/components/Avatar";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmActionButton } from "@/components/ConfirmActionButton";
import { FormSelect } from "@/components/FormSelect";
import { SetterBadge } from "@/components/SetterBadge";
import { TorneiosVpaTabs } from "@/components/TorneiosVpaTabs";
import { CopaHero } from "@/components/CopaHero";
import { reconcileAllCupPaymentsWithinBudget } from "@/lib/copaConfirm";
import { CopaConfirmCard } from "@/components/CopaConfirmCard";
import {
  addCupPlayer,
  addCupQualifier,
  createCup,
  fillCupSpotFromRanking,
  removeCupPlayer,
  removeCupQualifier,
  reprocessQualifier,
  setCupFinalDate,
  setCupFinalEvent,
  syncCupFinal,
} from "./actions";
import { clearCupPresence, markCupPresencePaid, markCupRefunded, setCupConfirmation } from "./confirmar-organizador-actions";

type EventInfo = { id: string; date: string; time: string | null; status: string };
type QualifiedRow = {
  profile_id: string;
  source: CupQualifiedSource;
  source_event_id: string | null;
  replaces_profile_id: string | null;
  ranking_position: number | null;
  added_at: string;
  plays_as_setter: boolean;
  player: { full_name: string; avatar_url: string | null; is_setter: boolean } | null;
  replaced: { full_name: string } | null;
};

const QUEUE_PREVIEW = 8;

function shortDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function longDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
}

function formatTime(time: string | null) {
  return time ? time.slice(0, 5).replace(":", "h") : null;
}

export default async function CopaVpaPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const community = await getActiveCommunity();
  const cup = await getFeaturedCup(supabase, community);

  if (!cup) {
    return (
      <div className="space-y-6">
        <TorneiosVpaTabs />
        <section className="rounded-2xl border border-white/10 p-8 text-center">
          <Medal className="mx-auto h-12 w-12 text-white/25" strokeWidth={1.5} />
          <h1 className="mt-4 text-2xl font-bold text-white">Copa VPA</h1>
          <p className="mt-2 text-sm text-white/60">Nenhuma copa marcada em {COMMUNITY_INFO[community].shortLabel.toLowerCase()} por enquanto.</p>
        </section>
        {profile.is_organizer && <CreateCupForm />}
      </div>
    );
  }

  // Reconhece Pix já pagos que o aviso do Mercado Pago ainda não trouxe (pessoa pagou no banco e saiu do site).
  await reconcileAllCupPaymentsWithinBudget(cup.id);

  const capacity = cupCapacity(cup);
  const [{ data: qualifierRows }, { data: qualifiedRows }, { data: finalEvent }, { data: confirmationRows }, { data: myPending }] = await Promise.all([
    supabase.from("cup_qualifiers").select("event_id, events(id, date, time, status)").eq("cup_id", cup.id),
    supabase
      .from("cup_qualified_players")
      .select(
        "profile_id, source, source_event_id, replaces_profile_id, ranking_position, added_at, plays_as_setter, player:profiles!cup_qualified_players_profile_id_fkey(full_name, avatar_url, is_setter), replaced:profiles!cup_qualified_players_replaces_profile_id_fkey(full_name)",
      )
      .eq("cup_id", cup.id)
      .order("added_at", { ascending: true }),
    cup.final_event_id
      ? supabase.from("events").select("id, date, time, status").eq("id", cup.final_event_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("cup_confirmations").select("profile_id, status, payment_source").eq("cup_id", cup.id),
    supabase
      .from("cup_payment_intents")
      .select("id")
      .eq("cup_id", cup.id)
      .eq("profile_id", profile.id)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString())
      .limit(1)
      .maybeSingle(),
  ]);
  const { count: matchCount } = await supabase.from("cup_matches").select("id", { count: "exact", head: true }).eq("cup_id", cup.id);
  // Depois do sorteio a tela vira a do dia: classificação e vagas ficam recolhidas.
  const drawDone = (matchCount ?? 0) > 0;
  const confirmations = new Map(
    (confirmationRows ?? []).map((row) => [row.profile_id as string, row as { profile_id: string; status: "confirmed" | "declined"; payment_source: "pix" | "free" | "manual" | null }]),
  );
  const myConfirmation = confirmations.get(profile.id) ?? null;

  const qualifierEvents = (qualifierRows ?? [])
    .map((row) => row.events as unknown as EventInfo | null)
    .filter((event): event is EventInfo => Boolean(event))
    .sort((a, b) => a.date.localeCompare(b.date));
  const qualified = (qualifiedRows ?? []) as unknown as QualifiedRow[];
  const qualifiedIds = new Set(qualified.map((row) => row.profile_id));

  const qualifierEventIds = qualifierEvents.map((event) => event.id);
  const [{ data: finalMatches }, rankingQueue, { data: finalLocks }, finalChampionIds] = await Promise.all([
    qualifierEventIds.length
      ? supabase
          .from("tournament_matches")
          .select("event_id, score_a, score_b")
          .in("event_id", qualifierEventIds)
          .eq("stage", "final")
      : Promise.resolve({ data: [] as { event_id: string; score_a: number | null; score_b: number | null }[] }),
    getCupExcludedIds(supabase, cup.id).then((excluded) => getCupRankingQueue(supabase, community, new Set([...qualifiedIds, ...excluded]))),
    cup.final_event_id
      ? supabase.from("event_locked_players").select("profile_id").eq("event_id", cup.final_event_id)
      : Promise.resolve({ data: [] as { profile_id: string }[] }),
    cup.final_event_id ? getEventChampionIds(supabase, cup.final_event_id) : Promise.resolve(null),
  ]);

  const decidedQualifiers = new Set(
    (finalMatches ?? []).filter((match) => match.score_a != null && match.score_b != null).map((match) => match.event_id),
  );
  const finalLockedIds = new Set((finalLocks ?? []).map((row) => row.profile_id));
  const missingFromFinal = cup.final_event_id ? qualified.filter((row) => !finalLockedIds.has(row.profile_id)).length : 0;

  // Datas planejadas sem racha criado ainda aparecem como "aguardando".
  const eventByDate = new Map(qualifierEvents.map((event) => [event.date, event]));
  const qualifierSlots = [...new Set([...cup.qualifier_dates, ...qualifierEvents.map((event) => event.date)])]
    .sort()
    .map((date, index) => ({ round: index + 1, date, event: eventByDate.get(date) ?? null }));

  const rowsByEvent = new Map<string, QualifiedRow[]>();
  for (const row of qualified) {
    if (!row.source_event_id) continue;
    rowsByEvent.set(row.source_event_id, [...(rowsByEvent.get(row.source_event_id) ?? []), row]);
  }
  const eventDateById = new Map(qualifierEvents.map((event) => [event.id, event.date]));

  const myRow = qualified.find((row) => row.profile_id === profile.id) ?? null;
  const rankingSetters = rankingQueue.filter((candidate) => candidate.isSetter);
  const rankingPlayers = rankingQueue.filter((candidate) => !candidate.isSetter);
  const myQueueIndex = (rankingQueue.find((candidate) => candidate.profileId === profile.id)?.isSetter ? rankingSetters : rankingPlayers).findIndex(
    (candidate) => candidate.profileId === profile.id,
  );
  const settersQualified = qualified.filter((row) => row.plays_as_setter).length;
  const setterSlots = missingSetterSlots(cup, settersQualified);
  const lastQualifierDate = [...cup.qualifier_dates, ...qualifierEvents.map((event) => event.date)].sort().at(-1) ?? null;
  const lastQualifierLabel = lastQualifierDate ? shortDate(lastQualifierDate) : null;
  const remaining = cup.final_date ? daysUntilInBrazil(cup.final_date) : null;
  const monthReference = cup.final_date ?? cup.qualifier_dates[0] ?? qualifierEvents[0]?.date ?? null;
  const finalLabel = cupFinalDateLabel(cup);
  const finalChampions = finalChampionIds ? qualified.filter((row) => finalChampionIds.includes(row.profile_id)) : [];

  const sortedQualified = [...qualified].sort((a, b) => {
    const sourceOrder = { champion: 0, ranking: 1, manual: 2 } as const;
    const dateA = a.source_event_id ? (eventDateById.get(a.source_event_id) ?? "9999") : "9999";
    const dateB = b.source_event_id ? (eventDateById.get(b.source_event_id) ?? "9999") : "9999";
    return dateA.localeCompare(dateB) || sourceOrder[a.source] - sourceOrder[b.source] || a.added_at.localeCompare(b.added_at);
  });
  const emptySlots = Math.max(0, capacity - sortedQualified.length);
  const publicConfirmed = qualified.filter((row) => confirmations.get(row.profile_id)?.status === "confirmed").length;

  return (
    <div className="space-y-6">
      <TorneiosVpaTabs />

      <CopaHero
        name={cup.name}
        eyebrow={`${COMMUNITY_INFO[community].shortLabel}${monthReference ? ` · Dinâmica de ${new Date(`${monthReference}T00:00:00`).toLocaleDateString("pt-BR", { month: "long" })}` : ""}`}
        finalDateShort={cup.final_date ? shortDate(cup.final_date) : null}
        finalWeekday={cup.final_date ? longDate(cup.final_date).split(",")[0].replace(/^./, (letter) => letter.toUpperCase()) : null}
        qualifierCount={qualifierSlots.length}
        remaining={remaining}
        numTeams={cup.num_teams}
        teamSize={cup.team_size}
        capacity={capacity}
        qualifiedCount={qualified.length}
        compact={drawDone}
      />

      {/* Dia da Copa: o que se usa na quadra fica no topo */}
      <section className="grid grid-cols-3 gap-2">
        <DayLink href="/torneios-vpa/copa/jogos" icon={Trophy} title="Jogos" detail="Horários e placar" highlight={drawDone} />
        <DayLink href="/torneios-vpa/copa/chamada" icon={ClipboardCheck} title="Chamada" detail="Quem chegou" highlight={drawDone} />
        <DayLink href="/torneios-vpa/copa/sorteio" icon={Crown} title={drawDone ? "Times" : "Sorteio"} detail={drawDone ? "Como ficaram" : "Ao vivo"} />
      </section>

      {/* Campeões da copa */}
      {finalChampions.length > 0 && cup.final_event_id && (
        <section className="rounded-2xl border border-pink-400/40 bg-gradient-to-br from-pink-400/20 to-transparent p-5 text-center">
          <Crown className="mx-auto h-8 w-8 text-pink-300" strokeWidth={1.8} />
          <h2 className="mt-2 text-xl font-black text-white">Campeões da {cup.name}</h2>
          <ul className="mt-4 flex flex-wrap justify-center gap-3">
            {finalChampions.map((row) => (
              <li key={row.profile_id} className="flex w-20 flex-col items-center gap-1.5">
                <Avatar src={row.player?.avatar_url} name={row.player?.full_name ?? "?"} size="lg" ring="ring-pink-300/70" />
                <span className="break-words text-xs font-semibold text-white">{row.player?.full_name}</span>
              </li>
            ))}
          </ul>
          <Link href={`/racha/${cup.final_event_id}/resumo`} className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-pink-200 hover:underline">
            Ver resultado completo <ArrowRight className="h-3 w-3" strokeWidth={2} />
          </Link>
        </section>
      )}

      {/* Sua situação */}
      {!drawDone && <MyStatus
        row={myRow}
        queueIndex={myQueueIndex}
        isSetter={Boolean(rankingQueue[myQueueIndex]?.isSetter)}
        eventDateById={eventDateById}
        finalDate={cup.final_date}
      />}

      {myRow && !(drawDone && myConfirmation?.status === "confirmed") && (
        <CopaConfirmCard
          cupId={cup.id}
          cupName={cup.name}
          amount={cup.confirm_amount == null ? null : Number(cup.confirm_amount)}
          deadline={confirmDeadlineFor(cup, myRow.added_at)}
          opensAt={cup.confirm_opens_at}
          status={myConfirmation?.status ?? null}
          source={myConfirmation?.payment_source ?? null}
          activePix={Boolean(myPending)}
        />
      )}

      {/* Classificados */}
      <Collapse icon={BadgeCheck} title={drawDone ? `Jogadores da copa · ${publicConfirmed} confirmados` : `Classificados · ${qualified.length}/${capacity}${cup.confirm_deadline ? ` · ${publicConfirmed} confirmados` : ""}`} open={!drawDone}>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {sortedQualified.map((row) => (
            <li key={row.profile_id} className={`flex min-w-0 items-center gap-3 rounded-xl border px-3 py-2.5 ${row.profile_id === profile.id ? "border-pink-300/50 bg-pink-400/10" : "border-white/10 bg-white/[0.02]"}`}>
              <Avatar src={row.player?.avatar_url} name={row.player?.full_name ?? "?"} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold text-white">{row.player?.full_name}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <SourceChip row={row} eventDateById={eventDateById} />
                  {row.plays_as_setter && <SetterBadge />}
                  {cup.confirm_deadline && confirmations.get(row.profile_id)?.status === "confirmed" && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                      <BadgeCheck className="h-3 w-3" strokeWidth={2.25} /> Confirmado
                    </span>
                  )}
                  {cup.confirm_deadline && confirmations.get(row.profile_id)?.status === "declined" && (
                    <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-semibold text-red-200">Desistiu</span>
                  )}
                  {cup.final_event_id && !finalLockedIds.has(row.profile_id) && profile.is_organizer && (
                    <span className="rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] font-semibold text-orange-200">Fora da lista</span>
                  )}
                </div>
              </div>
              {profile.is_organizer && (
                <ConfirmActionButton
                  action={removeCupPlayer}
                  fields={{ cupId: cup.id, profileId: row.profile_id }}
                  confirmMessage={`Tirar ${row.player?.full_name ?? "essa pessoa"} da ${cup.name}? Se ela já estiver na lista da final e não tiver pago, sai de lá também.`}
                  successMessage="Removido(a) da copa."
                  ariaLabel={`Remover ${row.player?.full_name ?? ""}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/40 hover:bg-red-500/15 hover:text-red-400"
                >
                  <UserMinus className="h-4 w-4" strokeWidth={2} />
                </ConfirmActionButton>
              )}
            </li>
          ))}
          {Array.from({ length: emptySlots }, (_, index) => (
            <li key={`empty-${index}`} className="flex items-center gap-3 rounded-xl border border-dashed border-white/10 px-3 py-2.5 text-white/30">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-dashed border-white/15 text-xs font-bold">
                {sortedQualified.length + index + 1}
              </span>
              <span className="text-sm">Vaga em disputa</span>
            </li>
          ))}
        </ul>
      </Collapse>

      {/* Classificatórias */}
      <Collapse icon={ListChecks} title="Rachas classificatórios">
        <div className="grid gap-3 sm:grid-cols-2">
          {qualifierSlots.map(({ round, date, event }) => {
            const rows = event ? (rowsByEvent.get(event.id) ?? []) : [];
            const champions = rows.filter((row) => row.source === "champion");
            const rankingRows = rows.filter((row) => row.source === "ranking");
            const decided = event ? decidedQualifiers.has(event.id) : false;
            const status = !event
              ? { label: "Racha ainda não criado", tone: "text-white/45 bg-white/5" }
              : event.status === "cancelled"
                ? { label: "Cancelado", tone: "text-red-200 bg-red-500/15" }
                : decided
                  ? { label: "Campeão definido", tone: "text-emerald-200 bg-emerald-500/15" }
                  : event.status === "open"
                    ? { label: "Inscrições", tone: "text-cyan-200 bg-cyan-500/15" }
                    : { label: "Em disputa", tone: "text-pink-200 bg-pink-500/15" };
            return (
              <article key={date} className="flex min-w-0 flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-white/45">Classificatória {round}</p>
                    <p className="mt-0.5 text-lg font-black text-white">
                      {shortDate(date)}
                      {event?.time && <span className="ml-2 text-sm font-semibold text-white/50">{formatTime(event.time)}</span>}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${status.tone}`}>{status.label}</span>
                </div>

                {champions.length > 0 || rankingRows.length > 0 ? (
                  <div className="mt-3 space-y-3">
                    <ul className="flex flex-wrap gap-2">
                      {champions.map((row) => (
                        <li key={row.profile_id} className="flex min-w-0 items-center gap-2 rounded-full bg-pink-400/10 py-1 pl-1 pr-3">
                          <Avatar src={row.player?.avatar_url} name={row.player?.full_name ?? "?"} size="sm" ring="ring-pink-300/50" />
                          <span className="break-words text-xs font-semibold text-white">{row.player?.full_name}</span>
                        </li>
                      ))}
                    </ul>
                    {rankingRows.length > 0 && (
                      <ul className="space-y-1.5 rounded-xl border border-cyan-300/20 bg-cyan-400/5 p-2.5 text-xs text-cyan-50/85">
                        {rankingRows.map((row) => (
                          <li key={row.profile_id} className="flex flex-wrap items-center gap-1">
                            <span className="font-semibold text-white">{row.replaced?.full_name ?? "Um campeão"}</span>
                            já estava classificado(a) → vaga para
                            <span className="font-semibold text-cyan-200">{row.player?.full_name}</span>
                            {row.ranking_position && <span className="text-cyan-100/60">(Nº {row.ranking_position} do ranking)</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="mt-3 text-xs leading-relaxed text-white/50">
                    {decided ? "Final decidida — os classificados aparecem aqui." : "Os campeões aparecem aqui assim que a final do racha for lançada."}
                  </p>
                )}

                <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                  {event && (
                    <Link href={`/racha/${event.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-purple-300 hover:underline">
                      Ver racha <ArrowRight className="h-3 w-3" strokeWidth={2} />
                    </Link>
                  )}
                  {profile.is_organizer && event && decided && (
                    <ConfirmActionButton
                      action={reprocessQualifier}
                      fields={{ cupId: cup.id, eventId: event.id }}
                      confirmMessage="Recalcular as vagas desta classificatória a partir da final lançada? Vagas do ranking também são refeitas."
                      successMessage="Classificatória recalculada."
                      className="ml-auto inline-flex min-h-8 items-center gap-1 rounded-lg border border-white/15 px-2.5 text-[11px] font-semibold text-white/70 hover:bg-white/5"
                    >
                      <RefreshCw className="h-3 w-3" strokeWidth={2.25} /> Recalcular
                    </ConfirmActionButton>
                  )}
                  {profile.is_organizer && event && (
                    <ConfirmActionButton
                      action={removeCupQualifier}
                      fields={{ cupId: cup.id, eventId: event.id }}
                      confirmMessage="Tirar este racha das classificatórias? As vagas que vieram dele saem da copa."
                      successMessage="Racha removido das classificatórias."
                      className={`${decided ? "" : "ml-auto "}inline-flex min-h-8 items-center rounded-lg px-2.5 text-[11px] font-semibold text-red-300/80 hover:bg-red-500/10`}
                    >
                      Desvincular
                    </ConfirmActionButton>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </Collapse>

      {/* Fila do ranking: perde o sentido depois do sorteio */}
      {!drawDone && (
        <Collapse icon={Medal} title="Vagas pelo ranking">
        <div className="rounded-2xl border border-amber-300/25 bg-amber-400/10 p-3.5 text-sm leading-relaxed text-amber-50/85">
          <p className="font-bold text-amber-50">Lista provisória: muda a cada racha</p>
          <p className="mt-0.5">
            O Índice VPA segue mudando até o último racha classificatório{lastQualifierLabel ? ` (${lastQualifierLabel})` : ""}. Só depois dele saberemos quantas vagas vêm pelo ranking e quem fica com elas.
          </p>
        </div>
        <QueueList
          title={`Levantadores · ${setterSlots === 0 ? "nenhuma vaga prevista" : `até ${setterSlots} ${setterSlots === 1 ? "vaga" : "vagas"}`}`}
          note={`A copa tem ${cup.num_teams} times e precisa de 1 levantador por time. Já ${settersQualified === 1 ? "há 1 classificado" : `há ${settersQualified} classificados`}: ${setterSlots === 0 ? "o ranking não traz levantador." : `as vagas de levantador do ranking são só ${setterSlots}.`}`}
          candidates={rankingSetters}
          meId={profile.id}
          highlight={setterSlots}
          preview={QUEUE_PREVIEW}
        />
        <QueueList
          title="Jogadores"
          note="As demais vagas do ranking vão para os jogadores de linha, na ordem do Índice VPA."
          candidates={rankingPlayers}
          meId={profile.id}
          highlight={0}
          preview={QUEUE_PREVIEW}
        />
        <Link href="/ranking" className="inline-flex items-center gap-1 text-xs font-semibold text-purple-300 hover:underline">
          Ver Índice VPA completo <ArrowRight className="h-3 w-3" strokeWidth={2} />
        </Link>
        </Collapse>
      )}

      {/* Final: só quando existe um racha da final ligado à copa */}
      {finalEvent && (
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
          <SectionTitle icon={Trophy} title={`A final · ${cup.final_date ? longDate(cup.final_date) : "data a definir"}`} subtitle={`${cup.num_teams} times com ${cup.team_size} jogadores cada, montados com os ${capacity} classificados.`} />
          {finalEvent ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Link href={`/racha/${finalEvent.id}/confirmar`} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand-purple px-4 text-sm font-bold text-white hover:bg-brand-purple-dark">
                Lista da final <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </Link>
              <Link href={`/racha/${finalEvent.id}/times`} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/15 px-4 text-sm font-semibold text-white hover:bg-white/5">
                Times e jogos
              </Link>
              {formatTime(finalEvent.time) && <span className="text-xs text-white/50">Começa às {formatTime(finalEvent.time)}</span>}
            </div>
          ) : (
            <p className="mt-3 text-sm text-white/55">O racha da final ainda não foi criado. Quando for, os classificados entram na lista automaticamente.</p>
          )}
        </section>
      )}

      {/* Regulamento */}
      <Collapse icon={ListChecks} title="Como funciona">
        {drawDone ? (
          <ol className="space-y-2.5 text-sm leading-relaxed text-white/75">
            <Rule n={1}>Todos contra todos na fase de grupos, com jogos até 18 pontos.</Rule>
            <Rule n={2}>Os 2 melhores fazem a final; o 3º e o 4º disputam o 3º lugar. Esses dois jogos vão até 25 pontos.</Rule>
            <Rule n={3}>Desempate: vitórias, saldo de pontos, pontos pró e confronto direto.</Rule>
            <Rule n={4}>O time campeão leva o troféu.</Rule>
          </ol>
        ) : (
        <ol className="mt-3 space-y-2.5 text-sm leading-relaxed text-white/75">
          <Rule n={1}>
            Os rachas classificatórios são {qualifierSlots.length ? qualifierSlots.map((slot) => shortDate(slot.date)).join(", ").replace(/, ([^,]*)$/, " e $1") : "definidos pela organização"}.
            O time campeão de cada um garante vaga na {cup.name}.
          </Rule>
          <Rule n={2}>Quem já se classificou pode continuar jogando as classificatórias seguintes normalmente.</Rule>
          <Rule n={3}>Se um classificado vencer de novo, a vaga dele vai para o ranking (Índice VPA): entra o próximo melhor colocado que ainda não está na copa. Essas vagas só são definidas depois da última classificatória, com o ranking final.</Rule>
          <Rule n={4}>As vagas do ranking completam primeiro os levantadores (1 por time); as demais vão para os jogadores de linha.</Rule>
          <Rule n={5}>
            Os {capacity} classificados entram automaticamente na lista da final{cup.final_date ? ` (${finalLabel})` : ", com data ainda a definir,"} e disputam a copa em {cup.num_teams} times.
          </Rule>
          <Rule n={6}>A copa marca a estreia oficial do uniforme VPA, e o time campeão leva troféu.</Rule>
        </ol>
        )}
      </Collapse>

      {profile.is_organizer && (
        <Collapse icon={RefreshCw} title="Painel da organização">
        <OrganizerPanel
          cup={cup}
          qualifiedIds={qualifiedIds}
          capacity={capacity}
          missingFromFinal={missingFromFinal}
          qualified={sortedQualified}
          confirmations={confirmations}
        />
        </Collapse>
      )}
    </div>
  );
}

function DayLink({ href, icon: Icon, title, detail, highlight = false }: { href: string; icon: typeof Trophy; title: string; detail: string; highlight?: boolean }) {
  return (
    <Link
      href={href}
      className={`flex min-w-0 flex-col items-center gap-1 rounded-2xl border px-1.5 py-3 text-center transition active:scale-[0.98] ${highlight ? "border-pink-300/50 bg-pink-400/15 hover:bg-pink-400/25" : "border-white/10 bg-white/[0.03] hover:bg-white/5"}`}
    >
      <Icon className="h-5 w-5 text-pink-200" strokeWidth={2} />
      <span className="text-sm font-black text-white">{title}</span>
      <span className="text-[11px] leading-tight text-white/55">{detail}</span>
    </Link>
  );
}

/** Seção que abre ao tocar: deixa a tela curta sem tirar nenhuma informação. */
function Collapse({ icon: Icon, title, open = false, children }: { icon: typeof Trophy; title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group rounded-2xl border border-white/10 bg-white/[0.02]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-bold text-white [&::-webkit-details-marker]:hidden">
        <Icon className="h-4 w-4 shrink-0 text-pink-300" strokeWidth={2.25} />
        <span className="min-w-0 flex-1">{title}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-white/50 transition group-open:rotate-180" />
      </summary>
      <div className="space-y-3 px-3 pb-3">{children}</div>
    </details>
  );
}

function SectionTitle({ icon: Icon, title, subtitle }: { icon: typeof Trophy; title: string; subtitle?: string }) {
  return (
    <div>
      <h2 className="flex items-center gap-2 text-base font-bold text-white">
        <Icon className="h-4 w-4 text-pink-300" strokeWidth={2.25} />
        {title}
      </h2>
      {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-white/55">{subtitle}</p>}
    </div>
  );
}

function Rule({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-400/15 text-xs font-black text-pink-200">{n}</span>
      <span>{children}</span>
    </li>
  );
}

function SourceChip({ row, eventDateById }: { row: QualifiedRow; eventDateById: Map<string, string> }) {
  const eventDate = row.source_event_id ? eventDateById.get(row.source_event_id) : undefined;
  if (row.source === "champion") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-pink-400/15 px-2 py-0.5 text-[10px] font-semibold text-pink-200">
        <Crown className="h-3 w-3" strokeWidth={2.25} /> Campeão {eventDate ? shortDate(eventDate) : ""}
      </span>
    );
  }
  if (row.source === "ranking") {
    return (
      <span className="rounded-full bg-cyan-400/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
        Ranking{row.ranking_position ? ` · Nº ${row.ranking_position}` : ""}
      </span>
    );
  }
  return <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white/70">Organização</span>;
}

function QueueList({
  title,
  note,
  candidates,
  meId,
  highlight,
  preview,
}: {
  title: string;
  note: string;
  candidates: Awaited<ReturnType<typeof getCupRankingQueue>>;
  meId: string;
  /** Quantos do topo estão "na zona de vaga" se a lista fechasse hoje. */
  highlight: number;
  preview: number;
}) {
  return (
    <div>
      <p className="text-sm font-bold text-white">{title}</p>
      <p className="mb-2 mt-0.5 text-xs leading-relaxed text-white/50">{note}</p>
      {candidates.length ? (
        <ol className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/10">
          {candidates.slice(0, preview).map((candidate, index) => (
            <li key={candidate.profileId} className={`flex items-center gap-3 px-3 py-2.5 ${candidate.profileId === meId ? "bg-pink-400/10" : index < highlight ? "bg-cyan-400/5" : ""}`}>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${index < highlight ? "bg-cyan-400 text-cyan-950" : "bg-white/10 text-white/70"}`}>
                {index + 1}
              </span>
              <Avatar src={candidate.avatarUrl} name={candidate.fullName} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold text-white">{candidate.fullName}</p>
                <p className="text-[11px] text-white/45">
                  {candidate.position ? `Nº ${candidate.position} no Índice VPA · ${candidate.averageIndex.toFixed(1)} pts` : "Em classificação no Índice VPA"}
                </p>
              </div>
              {candidate.isSetter && <SetterBadge />}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-white/50">Ninguém nesta lista agora.</p>
      )}
    </div>
  );
}

function MyStatus({
  row,
  queueIndex,
  isSetter,
  eventDateById,
  finalDate,
}: {
  row: QualifiedRow | null;
  queueIndex: number;
  isSetter: boolean;
  eventDateById: Map<string, string>;
  finalDate: string | null;
}) {
  if (row) {
    const eventDate = row.source_event_id ? eventDateById.get(row.source_event_id) : undefined;
    const how =
      row.source === "champion"
        ? `Seu time venceu a classificatória${eventDate ? ` de ${shortDate(eventDate)}` : ""}.`
        : row.source === "ranking"
          ? "Você herdou uma vaga pelo ranking."
          : "Vaga garantida pela organização.";
    return (
      <section className="flex items-start gap-3 rounded-2xl border border-emerald-300/30 bg-emerald-400/10 p-4">
        <BadgeCheck className="mt-0.5 h-6 w-6 shrink-0 text-emerald-300" strokeWidth={2} />
        <div>
          <p className="font-bold text-emerald-50">Você está classificado(a)!</p>
          <p className="mt-0.5 text-sm leading-relaxed text-emerald-50/75">
            {how} Seu nome já entra na lista da final{finalDate ? ` de ${shortDate(finalDate)}` : " (data a definir)"}. Você pode continuar jogando as classificatórias — se vencer de novo, sua vaga extra vai pro ranking (definido só depois da última classificatória).
          </p>
        </div>
      </section>
    );
  }
  return (
    <section className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <Target className="mt-0.5 h-6 w-6 shrink-0 text-pink-300" strokeWidth={2} />
      <div>
        <p className="font-bold text-white">Ainda não classificado(a)</p>
        <p className="mt-0.5 text-sm leading-relaxed text-white/65">
          Vença uma classificatória pra garantir sua vaga.
          {queueIndex >= 0 && ` Hoje, pelo ranking, você é o Nº ${queueIndex + 1} entre ${isSetter ? "os levantadores" : "os jogadores"} (provisório: muda até o último racha).`}
        </p>
      </div>
    </section>
  );
}

async function OrganizerPanel({
  cup,
  qualifiedIds,
  capacity,
  missingFromFinal,
  qualified,
  confirmations,
}: {
  cup: Cup;
  qualifiedIds: Set<string>;
  capacity: number;
  missingFromFinal: number;
  qualified: QualifiedRow[];
  confirmations: Map<string, { status: "confirmed" | "declined"; payment_source: "pix" | "free" | "manual" | null }>;
}) {
  const supabase = await createClient();
  const { data: refundRows } = await supabase
    .from("cup_payment_intents")
    .select("id, amount, paid_at, player:profiles!cup_payment_intents_profile_id_fkey(full_name)")
    .eq("cup_id", cup.id)
    .eq("status", "refund_needed")
    .order("paid_at", { ascending: true });
  const refunds = (refundRows ?? []) as unknown as { id: string; amount: number; paid_at: string | null; player: { full_name: string } | null }[];
  const confirmedCount = qualified.filter((row) => confirmations.get(row.profile_id)?.status === "confirmed").length;
  // O prazo precisa passar do fim do dia da última classificatória (o ranking só fecha depois dela).
  const lastQualifierDay = [...cup.qualifier_dates].sort().at(-1) ?? null;
  const deadlineBeforeLastQualifier =
    cup.confirm_deadline && lastQualifierDay && new Date(cup.confirm_deadline).getTime() < new Date(`${lastQualifierDay}T23:59:00-03:00`).getTime()
      ? new Date(`${lastQualifierDay}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
      : null;
  const deadlineLocal = cup.confirm_deadline
    ? new Date(cup.confirm_deadline).toLocaleString("sv-SE", { timeZone: "America/Fortaleza" }).slice(0, 16).replace(" ", "T")
    : "";
  const windowStart = new Date();
  windowStart.setUTCDate(windowStart.getUTCDate() - 60);
  const [{ data: events }, { data: linked }, { data: players }] = await Promise.all([
    supabase
      .from("events")
      .select("id, date, time, is_mini_torneio, is_pre_torneio")
      .eq("community", cup.community)
      .neq("status", "cancelled")
      .gte("date", windowStart.toISOString().slice(0, 10))
      .order("date", { ascending: true }),
    supabase.from("cup_qualifiers").select("event_id"),
    supabase.from("profiles").select("id, full_name").eq("status", "approved").contains("communities", [cup.community]).order("full_name"),
  ]);
  const linkedIds = new Set((linked ?? []).map((row) => row.event_id));
  const qualifierOptions = (events ?? []).filter((event) => !linkedIds.has(event.id) && event.id !== cup.final_event_id && (!cup.final_date || event.date < cup.final_date));
  const finalOptions = (events ?? []).filter((event) => !linkedIds.has(event.id));
  const playerOptions = (players ?? []).filter((player) => !qualifiedIds.has(player.id));
  const eventLabel = (event: { date: string; time: string | null; is_mini_torneio: boolean; is_pre_torneio: boolean }) =>
    `${new Date(`${event.date}T00:00:00`).toLocaleDateString("pt-BR")}${event.time ? ` ${formatTime(event.time)}` : ""}${event.is_mini_torneio ? " · Liga VPA" : event.is_pre_torneio ? " · pré-torneio" : ""}`;

  const buttonClass = "inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light";

  return (
    <section className="space-y-4 rounded-2xl border border-red-300/20 bg-red-500/[0.04] p-4 sm:p-5">
      <div>
        <h2 className="text-base font-bold text-white">Painel da organização</h2>
        <p className="mt-0.5 text-xs leading-relaxed text-white/55">
          Rachas criados nas datas da copa entram sozinhos como classificatória ou final. Use os controles abaixo para ajustes.
          A classificatória precisa ser Liga VPA ou pré-torneio, pra ter final.
        </p>
      </div>

      <ActionForm action={setCupFinalDate} successMessage="Data da final atualizada." className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <input type="hidden" name="cupId" value={cup.id} />
        <label className="block min-w-0 flex-1 text-xs font-medium text-white/60">
          Data da final <span className="text-white/30">(em branco = a definir)</span>
          <input
            type="date"
            name="finalDate"
            defaultValue={cup.final_date ?? ""}
            className="mt-1.5 min-h-10 w-full rounded-xl border border-white/15 bg-white/[0.03] px-3 text-sm text-white"
          />
        </label>
        <button type="submit" className={buttonClass}>Salvar data</button>
      </ActionForm>

      <ActionForm action={setCupFinalEvent} successMessage="Final atualizada." className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <input type="hidden" name="cupId" value={cup.id} />
        <div className="min-w-0 flex-1">
          <FormSelect id="copa-final" name="eventId" label="Racha da final" defaultValue={cup.final_event_id ?? ""}>
            <option value="">Nenhum (ainda não criado)</option>
            {finalOptions.map((event) => (
              <option key={event.id} value={event.id}>{eventLabel(event)}</option>
            ))}
          </FormSelect>
        </div>
        <button type="submit" className={buttonClass}>Salvar final</button>
      </ActionForm>

      {cup.final_event_id && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 px-3 py-2.5">
          <p className="min-w-0 flex-1 text-sm text-white/70">
            {missingFromFinal ? `${missingFromFinal} classificado(s) ainda fora da lista da final.` : "Todos os classificados estão na lista da final."}
          </p>
          <ConfirmActionButton
            action={syncCupFinal}
            fields={{ cupId: cup.id }}
            successMessage="Lista da final sincronizada."
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-semibold text-white hover:bg-white/5"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={2.25} /> Colocar na lista
          </ConfirmActionButton>
        </div>
      )}

      <div className="space-y-3 rounded-xl border border-pink-300/20 bg-pink-400/5 p-3">
        <div>
          <p className="text-sm font-bold text-white">Confirmação de presença</p>
          <p className="mt-0.5 text-xs leading-relaxed text-white/55">
            Os classificados confirmam até o prazo. Com valor, a confirmação é por Pix automático; sem valor, é só um toque. Sem prazo = confirmação fechada.
            No sorteio dos times entra só quem confirmou.
          </p>
        </div>
        {deadlineBeforeLastQualifier && (
          <p className="rounded-lg border border-amber-300/40 bg-amber-400/15 p-2.5 text-xs font-semibold leading-relaxed text-amber-50">
            Atenção: o prazo termina antes da última classificatória ({deadlineBeforeLastQualifier}). Quem se classificar nela e quem herdar vaga pelo ranking não vai conseguir confirmar.
            Coloque o prazo depois dessa data.
          </p>
        )}
        <ActionForm action={setCupConfirmation} successMessage="Confirmação configurada." className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <input type="hidden" name="cupId" value={cup.id} />
          <label className="block min-w-0 flex-1 text-xs font-medium text-white/60">
            Valor (R$) <span className="text-white/30">(em branco = gratuita)</span>
            <input type="text" inputMode="decimal" name="amount" defaultValue={cup.confirm_amount == null ? "" : String(cup.confirm_amount).replace(".", ",")} placeholder="Ex.: 20,00" className="mt-1.5 min-h-10 w-full rounded-xl border border-white/15 bg-white/[0.03] px-3 text-sm text-white" />
          </label>
          <label className="block min-w-0 flex-1 text-xs font-medium text-white/60">
            Prazo <span className="text-white/30">(horário de Brasília)</span>
            <input type="datetime-local" name="deadline" defaultValue={deadlineLocal} className="mt-1.5 min-h-10 w-full rounded-xl border border-white/15 bg-white/[0.03] px-3 text-sm text-white" />
          </label>
          <button type="submit" className={buttonClass}>Salvar</button>
        </ActionForm>

        {qualified.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-white/70">Confirmados: {confirmedCount}/{qualified.length}</p>
            <ul className="mt-2 divide-y divide-white/5">
              {qualified.map((row) => {
                const confirmation = confirmations.get(row.profile_id);
                const label = confirmation?.status === "confirmed"
                  ? { text: confirmation.payment_source === "pix" ? "Confirmado · Pix" : confirmation.payment_source === "manual" ? "Confirmado · manual" : "Confirmado", tone: "text-emerald-200 bg-emerald-500/15" }
                  : confirmation?.status === "declined"
                    ? { text: "Desistiu", tone: "text-red-200 bg-red-500/15" }
                    : { text: "Pendente", tone: "text-amber-200 bg-amber-500/15" };
                return (
                  <li key={row.profile_id} className="flex flex-wrap items-center gap-2 py-2">
                    <span className="min-w-0 flex-1 truncate text-sm text-white">{row.player?.full_name ?? "Jogador"}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${label.tone}`}>{label.text}</span>
                    {confirmation?.status === "confirmed" ? (
                      <ConfirmActionButton
                        action={clearCupPresence}
                        fields={{ cupId: cup.id, profileId: row.profile_id }}
                        confirmMessage="Remover a confirmação? Se foi paga por Pix, lembre de devolver o valor."
                        successMessage="Confirmação removida."
                        className="inline-flex min-h-8 items-center rounded-lg border border-white/15 px-2.5 text-xs font-semibold text-white/80 hover:bg-white/5"
                      >
                        Remover
                      </ConfirmActionButton>
                    ) : (
                      <ConfirmActionButton
                        action={markCupPresencePaid}
                        fields={{ cupId: cup.id, profileId: row.profile_id }}
                        confirmMessage="Marcar como confirmado (pago fora do app)?"
                        successMessage="Presença confirmada manualmente."
                        className="inline-flex min-h-8 items-center rounded-lg bg-emerald-500/80 px-2.5 text-xs font-bold text-white hover:bg-emerald-500"
                      >
                        Marcar pago
                      </ConfirmActionButton>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {refunds.length > 0 && (
          <div className="rounded-lg border border-amber-300/30 bg-amber-400/10 p-3">
            <p className="text-xs font-bold text-amber-100">Devoluções pendentes</p>
            <p className="mt-0.5 text-xs text-amber-50/70">Pix recebido depois do prazo ou sem vaga. Devolva pelo app do banco e marque aqui.</p>
            <ul className="mt-2 space-y-1.5">
              {refunds.map((refund) => (
                <li key={refund.id} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm text-white">
                    {refund.player?.full_name ?? "Jogador"} · {Number(refund.amount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                  </span>
                  <ConfirmActionButton
                    action={markCupRefunded}
                    fields={{ intentId: refund.id }}
                    confirmMessage="Confirmar que o valor já foi devolvido?"
                    successMessage="Devolução registrada."
                    className="inline-flex min-h-8 items-center rounded-lg border border-amber-200/40 px-2.5 text-xs font-semibold text-amber-50 hover:bg-white/5"
                  >
                    Já devolvi
                  </ConfirmActionButton>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <ActionForm action={addCupQualifier} successMessage="Classificatória adicionada!" className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <input type="hidden" name="cupId" value={cup.id} />
        <div className="min-w-0 flex-1">
          <FormSelect id="copa-qualifier" name="eventId" label="Adicionar racha classificatório" defaultValue="" required>
            <option value="" disabled>Escolher racha...</option>
            {qualifierOptions.map((event) => (
              <option key={event.id} value={event.id}>{eventLabel(event)}</option>
            ))}
          </FormSelect>
        </div>
        <button type="submit" className={buttonClass}>Adicionar</button>
      </ActionForm>

      <ActionForm action={addCupPlayer} successMessage="Classificado(a) pela organização!" className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <input type="hidden" name="cupId" value={cup.id} />
        <div className="min-w-0 flex-1">
          <FormSelect id="copa-player" name="profileId" label="Classificar alguém direto" defaultValue="" required>
            <option value="" disabled>Escolher jogador...</option>
            {playerOptions.map((player) => (
              <option key={player.id} value={player.id}>{player.full_name}</option>
            ))}
          </FormSelect>
        </div>
        <button type="submit" className={buttonClass}>
          <UserPlus className="h-4 w-4" strokeWidth={2} /> Classificar
        </button>
      </ActionForm>

      {qualifiedIds.size < capacity && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-cyan-300/20 bg-cyan-400/5 px-3 py-2.5">
          <p className="min-w-0 flex-1 text-sm text-cyan-50/80">Alguém desistiu? Preencha a vaga com o 1º da fila do ranking.</p>
          <ConfirmActionButton
            action={fillCupSpotFromRanking}
            fields={{ cupId: cup.id }}
            confirmMessage="Classificar o 1º da fila do ranking?"
            successMessage="Vaga preenchida pelo ranking."
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-cyan-500 px-3 text-xs font-bold text-cyan-950 hover:bg-cyan-400"
          >
            Puxar do ranking
          </ConfirmActionButton>
        </div>
      )}

      <details className="rounded-xl border border-white/10 px-3 py-2.5">
        <summary className="cursor-pointer text-sm font-semibold text-white/80">Criar uma nova copa</summary>
        <div className="mt-3">
          <CreateCupForm embedded />
        </div>
      </details>
    </section>
  );
}

function CreateCupForm({ embedded = false }: { embedded?: boolean }) {
  return (
    <ActionForm
      action={createCup}
      successMessage="Copa criada!"
      className={`grid gap-3 sm:grid-cols-2 ${embedded ? "" : "rounded-2xl border border-white/10 p-4"}`}
    >
      <label className="block text-xs font-medium text-white/60">
        Nome
        <input name="name" defaultValue="Copa VPA" maxLength={80} className="mt-1.5 min-h-10 w-full rounded-xl border border-white/15 bg-white/[0.03] px-3 text-sm text-white" />
      </label>
      <label className="block text-xs font-medium text-white/60">
        Data da final <span className="text-white/30">(opcional)</span>
        <input type="date" name="finalDate" className="mt-1.5 min-h-10 w-full rounded-xl border border-white/15 bg-white/[0.03] px-3 text-sm text-white" />
      </label>
      <label className="block text-xs font-medium text-white/60 sm:col-span-2">
        Datas das classificatórias (ex.: 01/11, 08/11, 15/11, 22/11)
        <input name="qualifierDates" placeholder="01/11, 08/11, 15/11, 22/11" className="mt-1.5 min-h-10 w-full rounded-xl border border-white/15 bg-white/[0.03] px-3 text-sm text-white" />
      </label>
      <label className="block text-xs font-medium text-white/60">
        Times na final
        <input type="number" name="numTeams" defaultValue={4} min={2} max={8} className="mt-1.5 min-h-10 w-full rounded-xl border border-white/15 bg-white/[0.03] px-3 text-sm text-white" />
      </label>
      <label className="block text-xs font-medium text-white/60">
        Jogadores por time
        <input type="number" name="teamSize" defaultValue={6} min={2} max={12} className="mt-1.5 min-h-10 w-full rounded-xl border border-white/15 bg-white/[0.03] px-3 text-sm text-white" />
      </label>
      <button type="submit" className="min-h-10 rounded-xl bg-brand-purple px-4 text-sm font-bold text-white hover:bg-brand-purple-dark sm:col-span-2">
        Criar copa
      </button>
    </ActionForm>
  );
}
