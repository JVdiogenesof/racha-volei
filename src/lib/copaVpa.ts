import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Community } from "@/lib/community";
import { getSeasonRanking } from "@/lib/seasonRanking";
import { sendPushToProfiles } from "@/lib/push";
import { userError } from "@/lib/userError";

export const COPA_PATH = "/torneios-vpa/copa";

/** Copa VPA escondida do site (aba, card da Início e páginas). Os dados continuam no banco; para voltar, troque para true. */
export const COPA_ENABLED = false;

export type Cup = {
  id: string;
  community: Community;
  name: string;
  /** Nula enquanto a organização ainda não decidiu o dia da final. */
  final_date: string | null;
  qualifier_dates: string[];
  num_teams: number;
  team_size: number;
  final_event_id: string | null;
  /** Valor da confirmação de presença (Pix); nulo = confirmação gratuita. */
  confirm_amount: number | null;
  /** Fim do prazo de confirmação; nulo = confirmação ainda não aberta. */
  confirm_deadline: string | null;
  /** Quando a confirmação/pagamento abre; nulo = abre na hora. */
  confirm_opens_at: string | null;
  /** Horário do primeiro jogo da final (HH:MM:SS). */
  day_start?: string | null;
};

export type CupQualifiedSource = "champion" | "ranking" | "manual";

export type RankingCandidate = {
  profileId: string;
  fullName: string;
  avatarUrl: string | null;
  isSetter: boolean;
  /** Posição no Índice VPA (só para quem já está classificado no índice). */
  position: number | null;
  averageIndex: number;
  eligible: boolean;
};

const CUP_COLUMNS = "id, community, name, final_date, qualifier_dates, num_teams, team_size, final_event_id, confirm_amount, confirm_deadline, confirm_opens_at, day_start";

/** Dias corridos até a data, contando pelo calendário de Brasília. */
export function daysUntilInBrazil(date: string) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  return Math.round((new Date(`${date}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86_400_000);
}

export function cupCapacity(cup: Pick<Cup, "num_teams" | "team_size">) {
  return cup.num_teams * cup.team_size;
}

/** "29/11", ou "a definir" enquanto a data da final não foi decidida. */
export function cupFinalDateLabel(cup: Pick<Cup, "final_date">) {
  return cup.final_date
    ? new Date(`${cup.final_date}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
    : "a definir";
}

/** Copa em andamento: final ainda sem data ou ainda por vir. A mais próxima primeiro. */
async function getUpcomingCup(supabase: SupabaseClient, community: Community): Promise<Cup | null> {
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await supabase
    .from("cups")
    .select(CUP_COLUMNS)
    .eq("community", community)
    .or(`final_date.is.null,final_date.gte.${today}`)
    .order("final_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as Cup | null) ?? null;
}

/** A copa em destaque: a em andamento, ou a mais recente se todas já passaram. */
export async function getFeaturedCup(supabase: SupabaseClient, community: Community): Promise<Cup | null> {
  const upcoming = await getUpcomingCup(supabase, community);
  if (upcoming) return upcoming;
  const { data: latest } = await supabase
    .from("cups")
    .select(CUP_COLUMNS)
    .eq("community", community)
    .order("final_date", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  return (latest as Cup | null) ?? null;
}

/**
 * Prazo de confirmação de um classificado. Quem entrou como substituto depois
 * do fim do prazo geral (desistência de última hora) pode pagar até o início
 * da final; é a mesma regra de public.cup_confirm_closes_at no banco.
 */
export function confirmDeadlineFor(cup: Pick<Cup, "confirm_deadline" | "final_date" | "day_start">, addedAt: string | null | undefined) {
  if (!cup.confirm_deadline || !cup.final_date || !addedAt) return cup.confirm_deadline;
  const general = new Date(cup.confirm_deadline).getTime();
  if (new Date(addedAt).getTime() < general) return cup.confirm_deadline;
  const finalStart = new Date(`${cup.final_date}T${(cup.day_start ?? "00:00").slice(0, 5)}:00-03:00`).getTime();
  return new Date(Math.max(general, finalStart)).toISOString();
}

/** Resumo da copa para o card da tela de início (só enquanto a final não passou). */
export async function getCopaHomeSummary(supabase: SupabaseClient, community: Community, profileId: string) {
  const cup = await getUpcomingCup(supabase, community);
  if (!cup) return null;
  const [{ count }, { data: mine }, { data: myConfirmation }, { count: teamCount }, { count: revealedCount }, { count: matchCount }] = await Promise.all([
    supabase.from("cup_qualified_players").select("id", { count: "exact", head: true }).eq("cup_id", cup.id),
    supabase.from("cup_qualified_players").select("id, added_at").eq("cup_id", cup.id).eq("profile_id", profileId).maybeSingle(),
    supabase.from("cup_confirmations").select("status").eq("cup_id", cup.id).eq("profile_id", profileId).maybeSingle(),
    supabase.from("cup_teams").select("id", { count: "exact", head: true }).eq("cup_id", cup.id),
    supabase.from("cup_team_members").select("id", { count: "exact", head: true }).eq("cup_id", cup.id).not("revealed_at", "is", null),
    supabase.from("cup_matches").select("id", { count: "exact", head: true }).eq("cup_id", cup.id),
  ]);
  return {
    cup,
    draw: { hasTeams: (teamCount ?? 0) > 0, revealed: revealedCount ?? 0, finished: (matchCount ?? 0) > 0 }, qualifiedCount: count ?? 0, iAmQualified: Boolean(mine), myDeadline: confirmDeadlineFor(cup, mine?.added_at as string | undefined), myConfirmation: (myConfirmation?.status as "confirmed" | "declined" | undefined) ?? null };
}

/** Chamada de pagamento da Copa para o classificado que ainda não confirmou (tela de início). */
export function copaPaymentCta(cup: Pick<Cup, "confirm_amount" | "confirm_opens_at" | "confirm_deadline">, myConfirmation: "confirmed" | "declined" | null) {
  if (!cup.confirm_deadline || myConfirmation === "confirmed") return null;
  const now = Date.now();
  if (new Date(cup.confirm_deadline).getTime() <= now) return null;
  const when = (iso: string) => {
    const parts = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Fortaleza", weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(iso));
    const g = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
    return { day: `${g("weekday").replace("-feira", "")} (${g("day")}/${g("month")})`, hour: g("minute") === "00" ? `${Number(g("hour"))}h` : `${Number(g("hour"))}h${g("minute")}` };
  };
  const end = when(cup.confirm_deadline);
  const amount = Number(cup.confirm_amount ?? 0);
  const price = amount > 0 ? ` · R$ ${amount.toFixed(2).replace(".", ",")}` : "";
  if (cup.confirm_opens_at && new Date(cup.confirm_opens_at).getTime() > now) {
    const start = when(cup.confirm_opens_at);
    return { title: "Confirme sua vaga pagando o Pix", detail: `Abre ${start.day} às ${start.hour} e vai até ${end.hour}${price}`, open: false };
  }
  return { title: "Pagar e confirmar minha vaga", detail: `Até ${end.day} às ${end.hour}${price}`, open: true };
}

/**
 * Fila de quem herda vagas pelo ranking: Índice VPA vivo, levantadores
 * primeiro (regra da copa), depois os demais. Quem ainda não tem rachas
 * suficientes para entrar no índice só aparece depois de todos os ranqueados.
 */
export async function getCupRankingQueue(
  supabase: SupabaseClient,
  community: Community,
  excludeIds: Set<string>,
): Promise<RankingCandidate[]> {
  const [season, { data: profiles }] = await Promise.all([
    getSeasonRanking(supabase, community),
    supabase
      .from("profiles")
      .select("id, full_name, avatar_url, is_setter")
      .eq("status", "approved")
      .contains("communities", [community]),
  ]);
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));

  const ordered = [...season.values()]
    .filter((score) => profileById.has(score.profileId))
    .sort(
      (a, b) =>
        Number(b.eligible) - Number(a.eligible) ||
        b.averageIndex - a.averageIndex ||
        b.totalWins - a.totalWins ||
        a.profileId.localeCompare(b.profileId),
    );

  let position = 0;
  const candidates = ordered.map((score) => {
    const profile = profileById.get(score.profileId)!;
    if (score.eligible) position += 1;
    return {
      profileId: score.profileId,
      fullName: profile.full_name,
      avatarUrl: profile.avatar_url,
      isSetter: Boolean(profile.is_setter),
      position: score.eligible ? position : null,
      averageIndex: score.averageIndex,
      eligible: score.eligible,
    } satisfies RankingCandidate;
  });

  const available = candidates.filter((candidate) => !excludeIds.has(candidate.profileId));
  const tier = (candidate: RankingCandidate) => (candidate.eligible ? 0 : 2) + (candidate.isSetter ? 0 : 1);
  // sort é estável: dentro de cada faixa, mantém a ordem do índice.
  return available.sort((a, b) => tier(a) - tier(b));
}

/** Levantadores que ainda faltam para ter um por time (as vagas de ranking vão primeiro para eles). */
export function missingSetterSlots(cup: Pick<Cup, "num_teams">, qualifiedSetters: number) {
  return Math.max(0, cup.num_teams - qualifiedSetters);
}

/** Quantos classificados jogam de levantador na copa (um por time, no máximo). */
export async function countQualifiedSetters(supabase: SupabaseClient, cupId: string) {
  const { count, error } = await supabase
    .from("cup_qualified_players")
    .select("profile_id", { count: "exact", head: true })
    .eq("cup_id", cupId)
    .eq("plays_as_setter", true);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/**
 * Só jogam de levantador os primeiros levantadores classificados (um por time):
 * quem entrou no racha numa vaga de levantador vem primeiro, depois a ordem de
 * classificação. Os demais levantadores do cadastro jogam como jogadores normais.
 */
export async function refreshCupSetters(supabase: SupabaseClient, cupId: string) {
  const cup = await getCup(supabase, cupId);
  const { data, error } = await supabase
    .from("cup_qualified_players")
    .select("id, profile_id, source_event_id, added_at, plays_as_setter, player:profiles!cup_qualified_players_profile_id_fkey(is_setter)")
    .eq("cup_id", cupId);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as {
    id: string;
    profile_id: string;
    source_event_id: string | null;
    added_at: string;
    plays_as_setter: boolean;
    player: { is_setter: boolean } | null;
  }[];
  const candidates = rows.filter((row) => row.player?.is_setter);

  const eventIds = [...new Set(candidates.map((row) => row.source_event_id).filter((id): id is string => Boolean(id)))];
  const [{ data: events }, { data: attendance }] = eventIds.length
    ? await Promise.all([
        supabase.from("events").select("id, date").in("id", eventIds),
        supabase
          .from("attendance")
          .select("event_id, profile_id, uses_setter_spot")
          .in("event_id", eventIds)
          .in("profile_id", candidates.map((row) => row.profile_id)),
      ])
    : [{ data: [] as { id: string; date: string }[] }, { data: [] as { event_id: string; profile_id: string; uses_setter_spot: boolean }[] }];
  const dateByEvent = new Map((events ?? []).map((event) => [event.id as string, event.date as string]));
  const usedSetterSpot = new Set(
    (attendance ?? []).filter((row) => row.uses_setter_spot).map((row) => `${row.event_id}:${row.profile_id}`),
  );

  const chosen = new Set(
    [...candidates]
      .sort((a, b) => {
        const spotA = a.source_event_id && usedSetterSpot.has(`${a.source_event_id}:${a.profile_id}`) ? 0 : 1;
        const spotB = b.source_event_id && usedSetterSpot.has(`${b.source_event_id}:${b.profile_id}`) ? 0 : 1;
        const dateA = a.source_event_id ? (dateByEvent.get(a.source_event_id) ?? "9999") : "9999";
        const dateB = b.source_event_id ? (dateByEvent.get(b.source_event_id) ?? "9999") : "9999";
        return spotA - spotB || dateA.localeCompare(dateB) || a.added_at.localeCompare(b.added_at);
      })
      .slice(0, cup.num_teams)
      .map((row) => row.id),
  );

  const turnOn = rows.filter((row) => chosen.has(row.id) && !row.plays_as_setter).map((row) => row.id);
  const turnOff = rows.filter((row) => !chosen.has(row.id) && row.plays_as_setter).map((row) => row.id);
  if (turnOn.length) {
    const { error: onError } = await supabase.from("cup_qualified_players").update({ plays_as_setter: true }).in("id", turnOn);
    if (onError) throw new Error(onError.message);
  }
  if (turnOff.length) {
    const { error: offError } = await supabase.from("cup_qualified_players").update({ plays_as_setter: false }).in("id", turnOff);
    if (offError) throw new Error(offError.message);
  }
}

/**
 * Escolhe quem ocupa `count` vagas do ranking: primeiro os levantadores que
 * faltam (um por time), depois os jogadores de linha; só se não houver
 * jogadores sobra vaga para mais levantadores.
 */
export function pickFromRankingQueue(queue: RankingCandidate[], count: number, setterSlots: number) {
  const setters = queue.filter((candidate) => candidate.isSetter);
  const others = queue.filter((candidate) => !candidate.isSetter);
  const firstSetters = setters.slice(0, Math.min(count, setterSlots));
  const players = others.slice(0, count - firstSetters.length);
  const extraSetters = setters.slice(firstSetters.length, firstSetters.length + (count - firstSetters.length - players.length));
  return [...firstSetters, ...players, ...extraSetters];
}

async function lockIntoFinal(supabase: SupabaseClient, cup: Cup, profileIds: string[]) {
  const failed: string[] = [];
  if (!cup.final_event_id || !profileIds.length) return failed;
  const { data: locked } = await supabase
    .from("event_locked_players")
    .select("profile_id")
    .eq("event_id", cup.final_event_id)
    .in("profile_id", profileIds);
  const alreadyLocked = new Set((locked ?? []).map((row) => row.profile_id));
  for (const profileId of profileIds) {
    if (alreadyLocked.has(profileId)) continue;
    const { error } = await supabase.rpc("lock_event_participant", {
      p_event_id: cup.final_event_id,
      p_profile_id: profileId,
      p_note: `Classificado(a) para a ${cup.name}`,
    });
    if (error) {
      console.error("[copa] Não foi possível garantir a vaga na final", { profileId, message: error.message });
      failed.push(profileId);
    }
  }
  return failed;
}

async function releaseFromFinal(supabase: SupabaseClient, cup: Cup, profileIds: string[]) {
  if (!cup.final_event_id || !profileIds.length) return;
  const { data: locked } = await supabase
    .from("event_locked_players")
    .select("profile_id")
    .eq("event_id", cup.final_event_id)
    .in("profile_id", profileIds);
  for (const row of locked ?? []) {
    const { error } = await supabase.rpc("release_locked_event_participant", {
      p_event_id: cup.final_event_id,
      p_profile_id: row.profile_id,
    });
    // Vaga já paga não é liberada sozinha: fica para o organizador resolver
    // pelo controle de desistência/transferência.
    if (error) console.error("[copa] Vaga na final mantida", { profileId: row.profile_id, message: error.message });
  }
}

async function getCup(supabase: SupabaseClient, cupId: string): Promise<Cup> {
  const { data, error } = await supabase.from("cups").select(CUP_COLUMNS).eq("id", cupId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw userError("Copa não encontrada.");
  return data as Cup;
}

async function getQualifiedIds(supabase: SupabaseClient, cupId: string) {
  const { data, error } = await supabase.from("cup_qualified_players").select("profile_id").eq("cup_id", cupId);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((row) => row.profile_id));
}

/** Quem não vai jogar a copa (desistiu ou não compareceu): sai das vagas e da fila do ranking. */
export async function getCupExcludedIds(supabase: SupabaseClient, cupId: string) {
  const { data, error } = await supabase.from("cup_excluded_players").select("profile_id").eq("cup_id", cupId);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((row) => row.profile_id as string));
}

async function findCupForQualifier(supabase: SupabaseClient, eventId: string): Promise<Cup | null> {
  const { data, error } = await supabase.from("cup_qualifiers").select("cup_id").eq("event_id", eventId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? getCup(supabase, data.cup_id) : null;
}

/** Apaga as vagas do ranking geradas por classificatórias (sem mexer na lista da final). */
async function dropAutoRankingRows(supabase: SupabaseClient, cupId: string) {
  const { data, error } = await supabase
    .from("cup_qualified_players")
    .delete()
    .eq("cup_id", cupId)
    .eq("source", "ranking")
    .not("source_event_id", "is", null)
    .select("profile_id");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => row.profile_id);
}

async function deleteEventQualifications(supabase: SupabaseClient, cupId: string, eventId: string) {
  const { data: removed, error } = await supabase
    .from("cup_qualified_players")
    .delete()
    .eq("cup_id", cupId)
    .eq("source_event_id", eventId)
    .select("profile_id");
  if (error) throw new Error(error.message);
  return (removed ?? []).map((row) => row.profile_id);
}

/** Desfaz as vagas que vieram de uma classificatória (final desfeita). */
export async function clearCupQualificationsFromEvent(supabase: SupabaseClient, eventId: string) {
  const cup = await findCupForQualifier(supabase, eventId);
  if (!cup) return;
  const dropped = await dropAutoRankingRows(supabase, cup.id);
  const removed = await deleteEventQualifications(supabase, cup.id, eventId);
  await releaseFromFinal(supabase, cup, removed.filter((id) => !dropped.includes(id)));
  // Placar desfeito: este racha volta a contar como pendente, então nada sai do ranking até a última final.
  await settleCupRankingSpots(supabase, cup, "", dropped, eventId);
}

/**
 * Final de uma classificatória lançada: cada campeão ainda não classificado
 * ganha a vaga; quem já estava classificado repassa a vaga ao próximo da fila
 * do ranking (levantadores primeiro). Relançar o placar refaz tudo desse racha.
 */
export async function qualifyCupChampions(
  supabase: SupabaseClient,
  eventId: string,
  championIds: string[],
  organizerId: string,
) {
  const cup = await findCupForQualifier(supabase, eventId);
  if (!cup) return;

  // Placar corrigido: refaz as vagas deste racha do zero, mas só tira da
  // lista da final quem realmente perdeu a vaga (sem liberar e reofertar à
  // toa a vaga de quem continua classificado).
  const droppedRanking = await dropAutoRankingRows(supabase, cup.id);
  const previousIds = await deleteEventQualifications(supabase, cup.id, eventId);
  const qualified = await getQualifiedIds(supabase, cup.id);
  const excluded = await getCupExcludedIds(supabase, cup.id);

  const champions = [...new Set(championIds)];
  const newChampions = champions.filter((id) => !qualified.has(id) && !excluded.has(id));

  const rows: {
    cup_id: string;
    profile_id: string;
    source: CupQualifiedSource;
    source_event_id: string;
    replaces_profile_id: string | null;
    ranking_position: number | null;
    added_by: string;
  }[] = newChampions.map((profileId) => ({
    cup_id: cup.id,
    profile_id: profileId,
    source: "champion",
    source_event_id: eventId,
    replaces_profile_id: null,
    ranking_position: null,
    added_by: organizerId,
  }));

  if (rows.length) {
    const { error } = await supabase.from("cup_qualified_players").insert(rows);
    if (error) throw new Error(error.message);
  }

  const currentIds = rows.map((row) => row.profile_id);
  const previous = new Set(previousIds);
  await releaseFromFinal(supabase, cup, previousIds.filter((id) => !currentIds.includes(id) && !droppedRanking.includes(id)));
  await lockIntoFinal(supabase, cup, currentIds);
  const settledRankingIds = await settleCupRankingSpots(supabase, cup, organizerId, droppedRanking);

  const newChampionsToNotify = newChampions.filter((id) => !previous.has(id));
  const rankingIds = settledRankingIds;
  if (!newChampionsToNotify.length && !rankingIds.length) return;

  const finalNote = cup.final_date ? ` Final em ${cupFinalDateLabel(cup)}.` : " A data da final ainda será definida.";
  await sendPushToProfiles(supabase, newChampionsToNotify, {
    title: `Classificado(a) para a ${cup.name}! 🏆`,
    body: `Seu time venceu a classificatória e você está na final.${finalNote}`,
    url: COPA_PATH,
  });
  await sendPushToProfiles(supabase, rankingIds, {
    title: `Vaga na ${cup.name} pelo ranking! 🏆`,
    body: `As classificatórias acabaram e uma vaga sobrou pro ranking: ela veio pra você pelo Índice VPA.${finalNote}`,
    url: COPA_PATH,
  });
}

/**
 * Vagas herdadas pelo ranking (campeão que repetiu a vitória) só são
 * distribuídas depois que TODAS as classificatórias têm final lançada, porque
 * o Índice VPA ainda muda até lá. Antes disso, nenhuma vaga do ranking existe;
 * no fim, ela é recalculada do zero (ordem das datas) com o ranking final.
 * Devolve quem ganhou vaga pelo ranking agora (para avisar).
 */
export async function settleCupRankingSpots(
  supabase: SupabaseClient,
  cup: Cup,
  organizerId: string,
  alreadyDropped: string[] = [],
  undecidedEventId?: string,
): Promise<string[]> {
  const { data: qualifierRows, error } = await supabase
    .from("cup_qualifiers")
    .select("event_id, events(id, date, status)")
    .eq("cup_id", cup.id);
  if (error) throw new Error(error.message);
  const events = (qualifierRows ?? [])
    .map((row) => row.events as unknown as { id: string; date: string; status: string } | null)
    .filter((event): event is { id: string; date: string; status: string } => Boolean(event))
    .sort((a, b) => a.date.localeCompare(b.date));

  const championsByEvent = new Map<string, string[] | null>();
  for (const event of events) {
    championsByEvent.set(event.id, event.id === undecidedEventId ? null : await getEventChampionIds(supabase, event.id));
  }
  const plannedDates = new Set([...cup.qualifier_dates, ...events.map((event) => event.date)]);
  // O Índice só conta rachas encerrados: as vagas do ranking só saem depois que
  // todas as classificatórias têm final lançada E foram encerradas.
  const allDecided =
    events.length > 0 &&
    events.length >= plannedDates.size &&
    events.every((event) => championsByEvent.get(event.id) != null && event.status === "finished");

  // Vagas de ranking geradas automaticamente: sempre refeitas do zero.
  const previousAuto = [...new Set([...alreadyDropped, ...(await dropAutoRankingRows(supabase, cup.id))])];

  const rows: {
    cup_id: string;
    profile_id: string;
    source: CupQualifiedSource;
    source_event_id: string;
    replaces_profile_id: string;
    ranking_position: number | null;
    added_by: string;
  }[] = [];

  if (allDecided) {
    const qualified = await getQualifiedIds(supabase, cup.id);
    const excluded = await getCupExcludedIds(supabase, cup.id);
    const seen = new Set<string>();
    const repeats: { eventId: string; profileId: string }[] = [];
    for (const event of events) {
      for (const id of championsByEvent.get(event.id) ?? []) {
        // Campeão que não vai jogar a copa libera a vaga como quem repetiu a vitória.
        if (excluded.has(id) || seen.has(id)) repeats.push({ eventId: event.id, profileId: id });
        seen.add(id);
      }
    }
    if (repeats.length) {
      const queue = await getCupRankingQueue(supabase, cup.community, new Set([...qualified, ...seen, ...excluded]));
      const setterSlots = missingSetterSlots(cup, await countQualifiedSetters(supabase, cup.id));
      const picks = pickFromRankingQueue(queue, repeats.length, setterSlots);
      repeats.forEach((repeat, index) => {
        const next = picks[index];
        if (!next) return;
        rows.push({
          cup_id: cup.id,
          profile_id: next.profileId,
          source: "ranking",
          source_event_id: repeat.eventId,
          replaces_profile_id: repeat.profileId,
          ranking_position: next.position,
          added_by: organizerId,
        });
      });
    }
  }

  if (rows.length) {
    const { error: insertError } = await supabase.from("cup_qualified_players").insert(rows);
    if (insertError) throw new Error(insertError.message);
  }

  await refreshCupSetters(supabase, cup.id);
  const currentIds = rows.map((row) => row.profile_id);
  await releaseFromFinal(supabase, cup, previousAuto.filter((id) => !currentIds.includes(id)));
  await lockIntoFinal(supabase, cup, currentIds);
  const before = new Set(previousAuto);
  return currentIds.filter((id) => !before.has(id));
}

/**
 * Racha encerrado: o Índice passou a contar esse racha. Se ele é a última
 * classificatória, as vagas do ranking são distribuídas agora, com o ranking final.
 */
export async function settleCupAfterEventFinished(supabase: SupabaseClient, eventId: string, organizerId: string) {
  const cup = await findCupForQualifier(supabase, eventId);
  if (!cup) return;
  const rankingIds = await settleCupRankingSpots(supabase, cup, organizerId);
  if (!rankingIds.length) return;
  const finalNote = cup.final_date ? ` Final em ${cupFinalDateLabel(cup)}.` : " A data da final ainda será definida.";
  await sendPushToProfiles(supabase, rankingIds, {
    title: `Vaga na ${cup.name} pelo ranking! 🏆`,
    body: `As classificatórias acabaram e uma vaga sobrou pro ranking: ela veio pra você pelo Índice VPA.${finalNote}`,
    url: COPA_PATH,
  });
}

/** Membros do time que venceu a final do racha, ou null se a final não tem placar. */
export async function getEventChampionIds(supabase: SupabaseClient, eventId: string): Promise<string[] | null> {
  const { data: final, error } = await supabase
    .from("tournament_matches")
    .select("team_a_id, team_b_id, score_a, score_b")
    .eq("event_id", eventId)
    .eq("stage", "final")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!final || final.score_a == null || final.score_b == null) return null;
  const championTeamId = final.score_a > final.score_b ? final.team_a_id : final.team_b_id;
  const { data: members, error: membersError } = await supabase
    .from("team_members")
    .select("profile_id")
    .eq("team_id", championTeamId);
  if (membersError) throw new Error(membersError.message);
  return [...new Set((members ?? []).map((member) => member.profile_id))];
}

/** Recalcula as vagas de uma classificatória a partir da final já lançada. */
export async function reprocessCupQualifier(supabase: SupabaseClient, eventId: string, organizerId: string) {
  const championIds = await getEventChampionIds(supabase, eventId);
  if (!championIds) return false;
  await qualifyCupChampions(supabase, eventId, championIds, organizerId);
  return true;
}

/** Racha criado (ou já existente) numa data da copa vira classificatória ou final sozinho. */
export async function linkEventToCup(
  supabase: SupabaseClient,
  event: { id: string; date: string; community: Community },
) {
  const { data: cups, error } = await supabase
    .from("cups")
    .select(CUP_COLUMNS)
    .eq("community", event.community)
    .or(`final_date.eq.${event.date},qualifier_dates.cs.{${event.date}}`);
  if (error) throw new Error(error.message);

  for (const cup of (cups ?? []) as Cup[]) {
    if (cup.final_date === event.date) {
      if (cup.final_event_id) continue;
      const { error: updateError } = await supabase.from("cups").update({ final_event_id: event.id }).eq("id", cup.id);
      if (updateError) throw new Error(updateError.message);
      await syncCupFinalList(supabase, { ...cup, final_event_id: event.id });
    } else {
      const { error: insertError } = await supabase
        .from("cup_qualifiers")
        .upsert({ cup_id: cup.id, event_id: event.id }, { onConflict: "event_id", ignoreDuplicates: true });
      if (insertError) throw new Error(insertError.message);
    }
  }
}

/** Garante na lista da final todos os classificados que ainda não estão lá. */
export async function syncCupFinalList(supabase: SupabaseClient, cup: Cup) {
  if (!cup.final_event_id) return { added: 0, failed: 0 };
  const qualified = [...(await getQualifiedIds(supabase, cup.id))];
  const { data: lockedBefore } = await supabase
    .from("event_locked_players")
    .select("profile_id")
    .eq("event_id", cup.final_event_id);
  const before = new Set((lockedBefore ?? []).map((row) => row.profile_id));
  const pending = qualified.filter((id) => !before.has(id));
  const failed = await lockIntoFinal(supabase, cup, pending);
  return { added: pending.length - failed.length, failed: failed.length };
}

export async function releaseCupPlayerFromFinal(supabase: SupabaseClient, cupId: string, profileId: string) {
  await releaseFromFinal(supabase, await getCup(supabase, cupId), [profileId]);
}

export async function lockCupPlayersIntoFinal(supabase: SupabaseClient, cupId: string, profileIds: string[]) {
  return lockIntoFinal(supabase, await getCup(supabase, cupId), profileIds);
}

/** Horário da live do sorteio dos times (hora de Fortaleza). */
export const COPA_DRAW_LIVE_WINDOW = { start: "19:45", end: "20:15" };

/**
 * A tela de início destaca o sorteio das 19h45 (aquecimento) às 20h15, e também enquanto a
 * revelação já começou e ainda não terminou (se a live atrasar). Depois que
 * os jogos são gerados (sorteio concluído) o destaque some.
 */
export function copaDrawIsLive(draw: { hasTeams: boolean; revealed: number; finished: boolean }, now = new Date()) {
  if (!draw.hasTeams || draw.finished) return false;
  if (draw.revealed > 0) return true;
  const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Fortaleza", hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
  return hhmm >= COPA_DRAW_LIVE_WINDOW.start && hhmm < COPA_DRAW_LIVE_WINDOW.end;
}
