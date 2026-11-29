import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { COPA_PATH, type Cup } from "@/lib/copaVpa";
import { getRatingWeights, getRatingsFor } from "@/lib/ratings";
import { finalScoresForPlayer, overallScore } from "@/lib/scoring";
import { sendPushToProfiles } from "@/lib/push";
import { COPA_TEAMS, computeStandings, matchWinner, planDraw, roundRobin, scheduleAt, shuffled, teamIdentity, type DrawPick } from "@/lib/copaDraw";
import { userError } from "@/lib/userError";

export type CupTeam = { id: string; slug: string; name: string; position: number };
export type CupMember = {
  profile_id: string;
  team_id: string;
  pot: number;
  pick_order: number;
  revealed_at: string | null;
  player: { full_name: string; avatar_url: string | null; avatar_frame: string | null; is_setter: boolean } | null;
};
export type CupMatch = {
  id: string;
  stage: "group" | "bronze" | "final";
  round: number;
  slot: number;
  team_a_id: string;
  team_b_id: string;
  score_a: number | null;
  score_b: number | null;
  scheduled_at: string | null;
};

export const MEMBER_SELECT =
  "profile_id, team_id, pot, pick_order, revealed_at, player:profiles!cup_team_members_profile_id_fkey(full_name, avatar_url, avatar_frame, is_setter)";

export async function loadCupDay(supabase: SupabaseClient, cupId: string) {
  const [{ data: teams }, { data: members }, { data: matches }] = await Promise.all([
    supabase.from("cup_teams").select("id, slug, name, position").eq("cup_id", cupId).order("position"),
    supabase.from("cup_team_members").select(MEMBER_SELECT).eq("cup_id", cupId).order("pick_order"),
    supabase.from("cup_matches").select("id, stage, round, slot, team_a_id, team_b_id, score_a, score_b, scheduled_at").eq("cup_id", cupId).order("slot"),
  ]);
  return {
    teams: (teams ?? []) as CupTeam[],
    members: (members ?? []) as unknown as CupMember[],
    matches: (matches ?? []) as CupMatch[],
  };
}

export type DrawReadiness = {
  /** Jogadores que o sorteio precisa (times × jogadores por time). */
  needed: number;
  /** Quantos já podem entrar no sorteio agora. */
  ready: number;
  qualified: number;
  /** Com prazo de confirmação aberto, só entra quem confirmou (e pagou, se houver valor). */
  usesConfirmation: boolean;
  /** Levantadores entre os que entram. */
  setters: number;
};

/**
 * Quem entra no sorteio: com confirmação configurada, só os classificados que
 * confirmaram presença (quem desistiu ou não pagou fica de fora); sem
 * confirmação, todos os classificados.
 */
export async function getDrawPool(supabase: SupabaseClient, cup: Pick<Cup, "id" | "num_teams" | "team_size" | "confirm_deadline">) {
  const [{ data: qualified, error }, { data: confirmations, error: confirmError }] = await Promise.all([
    supabase.from("cup_qualified_players").select("profile_id, plays_as_setter").eq("cup_id", cup.id),
    supabase.from("cup_confirmations").select("profile_id").eq("cup_id", cup.id).eq("status", "confirmed"),
  ]);
  if (error) throw new Error(error.message);
  if (confirmError) throw new Error(confirmError.message);
  const confirmed = new Set((confirmations ?? []).map((row) => row.profile_id as string));
  const usesConfirmation = Boolean(cup.confirm_deadline);
  const rows = (qualified ?? []).map((row) => ({
    profileId: row.profile_id as string,
    isSetter: Boolean(row.plays_as_setter),
  }));
  const pool = usesConfirmation ? rows.filter((row) => confirmed.has(row.profileId)) : rows;
  const readiness: DrawReadiness = {
    needed: cup.num_teams * cup.team_size,
    ready: pool.length,
    qualified: rows.length,
    usesConfirmation,
    setters: pool.filter((row) => row.isSetter).length,
  };
  return { pool, readiness };
}

/**
 * Nota geral de cada jogador (média das categorias, juntando autoavaliação e
 * nota do organizador com os pesos configurados), a mesma usada para montar
 * os times dos rachas. É ela que equilibra os times da Copa.
 */
async function playerNotes(supabase: SupabaseClient, profileIds: string[]) {
  const [{ selfByProfile, organizerByProfile }, weights] = await Promise.all([getRatingsFor(supabase, profileIds), getRatingWeights(supabase)]);
  return new Map(
    profileIds.map((id) => [
      id,
      overallScore(finalScoresForPlayer(selfByProfile.get(id) ?? {}, organizerByProfile.get(id) ?? {}, weights.selfWeight, weights.organizerWeight)),
    ]),
  );
}

/** Monta o sorteio com quem pode jogar e grava tudo escondido (nada é revelado ainda). */
export async function prepareCupDraw(supabase: SupabaseClient, cup: Cup) {
  const { pool, readiness } = await getDrawPool(supabase, cup);
  if (readiness.ready !== readiness.needed) {
    const who = readiness.usesConfirmation ? `${readiness.ready} confirmados (de ${readiness.qualified} classificados)` : `${readiness.ready} classificados`;
    throw userError(`Para sortear são necessários ${readiness.needed} jogadores e hoje há ${who}.`);
  }

  const notes = await playerNotes(supabase, pool.map((row) => row.profileId));
  const players = pool.map((row) => ({
    profileId: row.profileId,
    isSetter: row.isSetter,
    strength: notes.get(row.profileId) ?? 0,
  }));
  const picks = planDraw(players, cup.num_teams, cup.team_size);

  return writeDrawPlan(supabase, cup, picks);
}

/** Grava o plano escondido (nada revelado): times novos + jogadores com pote e ordem de revelação. */
async function writeDrawPlan(supabase: SupabaseClient, cup: Cup, picks: DrawPick[]) {
  // Refaz do zero: placar e times antigos de um sorteio anterior saem junto.
  const { error: clearError } = await supabase.from("cup_teams").delete().eq("cup_id", cup.id);
  if (clearError) throw new Error(clearError.message);

  const identities = COPA_TEAMS.slice(0, cup.num_teams);
  if (identities.length < cup.num_teams) throw userError("Há mais times na copa do que identidades cadastradas.");
  const { data: teams, error: teamsError } = await supabase
    .from("cup_teams")
    .insert(identities.map((team, index) => ({ cup_id: cup.id, slug: team.slug, name: team.name, position: index + 1 })))
    .select("id, position");
  if (teamsError) throw new Error(teamsError.message);
  const teamIdByIndex = new Map((teams ?? []).map((team) => [team.position - 1, team.id as string]));

  const { error: membersError } = await supabase.from("cup_team_members").insert(
    picks.map((pick) => ({
      cup_id: cup.id,
      team_id: teamIdByIndex.get(pick.teamIndex)!,
      profile_id: pick.profileId,
      pot: pick.pot,
      pick_order: pick.pickOrder,
    })),
  );
  if (membersError) throw new Error(membersError.message);
  return picks.length;
}

/**
 * Times montados pelos organizadores (a partir da simulação, com trocas).
 * Só vale com todos os jogadores do sorteio confirmados e antes da revelação começar.
 * Pote k = k-ésimo jogador de cada time (levantador primeiro, depois por nota),
 * e a ordem de revelação dentro de cada pote é embaralhada, como no sorteio automático.
 */
export async function saveManualDrawPlan(supabase: SupabaseClient, cup: Cup, teamsInput: string[][]) {
  const { count: revealedCount, error: revealedError } = await supabase
    .from("cup_team_members")
    .select("id", { count: "exact", head: true })
    .eq("cup_id", cup.id)
    .not("revealed_at", "is", null);
  if (revealedError) throw new Error(revealedError.message);
  if ((revealedCount ?? 0) > 0) throw userError("A revelação já começou. Use Refazer antes de trocar os times.");

  const { pool, readiness } = await getDrawPool(supabase, cup);
  if (readiness.ready !== readiness.needed) {
    const who = readiness.usesConfirmation ? `${readiness.ready} confirmados` : `${readiness.ready} classificados`;
    throw userError(`Para salvar os times são necessários ${readiness.needed} jogadores e hoje há ${who}.`);
  }
  if (teamsInput.length !== cup.num_teams || teamsInput.some((team) => team.length !== cup.team_size)) {
    throw userError(`Cada um dos ${cup.num_teams} times precisa de ${cup.team_size} jogadores.`);
  }
  const poolById = new Map(pool.map((row) => [row.profileId, row]));
  const all = teamsInput.flat();
  if (new Set(all).size !== all.length) throw userError("Tem jogador repetido em dois times.");
  if (all.some((id) => !poolById.has(id))) throw userError("Tem jogador que não está no sorteio (confirmação mudou). Simule de novo.");

  const notes = await playerNotes(supabase, all);
  const strength = (id: string) => notes.get(id) ?? 0;
  const ordered = teamsInput.map((team) =>
    [...team].sort((a, b) => Number(poolById.get(b)!.isSetter) - Number(poolById.get(a)!.isSetter) || strength(b) - strength(a)),
  );
  const picks: DrawPick[] = [];
  let pickOrder = 1;
  for (let pot = 0; pot < cup.team_size; pot += 1) {
    const slice = ordered.map((team, teamIndex) => ({ profileId: team[pot]!, teamIndex }));
    for (const item of shuffled(slice)) {
      picks.push({ profileId: item.profileId, teamIndex: item.teamIndex, pot, pickOrder });
      pickOrder += 1;
    }
  }
  return writeDrawPlan(supabase, cup, picks);
}

/** Recusa começar a revelação se os times salvos têm quem saiu da Copa ou deixam de fora quem confirmou. */
async function assertPlanMatchesPool(supabase: SupabaseClient, cup: Cup) {
  const [{ pool, readiness }, { data: members, error }] = await Promise.all([
    getDrawPool(supabase, cup),
    supabase.from("cup_team_members").select("profile_id").eq("cup_id", cup.id),
  ]);
  if (error) throw new Error(error.message);
  const poolIds = new Set(pool.map((row) => row.profileId));
  const planIds = new Set((members ?? []).map((row) => row.profile_id as string));
  const gone = [...planIds].filter((id) => !poolIds.has(id));
  const missing = [...poolIds].filter((id) => !planIds.has(id));
  if (!gone.length && !missing.length) return;

  const { data: people } = await supabase.from("profiles").select("id, full_name").in("id", [...gone, ...missing]);
  const name = (id: string) => (people ?? []).find((row) => row.id === id)?.full_name ?? "um jogador";
  const parts: string[] = [];
  if (gone.length) parts.push(`${gone.map(name).join(", ")} está nos times salvos mas não está mais confirmado na Copa`);
  if (missing.length) parts.push(`${missing.map(name).join(", ")} confirmou e não está em nenhum time`);
  const short = readiness.ready < readiness.needed ? ` Hoje há ${readiness.ready} de ${readiness.needed} confirmados.` : "";
  throw userError(`Os times salvos estão desatualizados: ${parts.join("; ")}.${short} Use "Editar times salvos" antes de começar.`);
}

/** Revela a próxima escolha. Ao revelar a última, a tabela de jogos é criada e os jogadores avisados. */
export async function revealNextPick(supabase: SupabaseClient, cup: Cup) {
  const { data: next, error } = await supabase
    .from("cup_team_members")
    .select("id, pick_order")
    .eq("cup_id", cup.id)
    .is("revealed_at", null)
    .order("pick_order")
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!next) {
    // Todos revelados mas sem jogos: a criação falhou na última escolha; tenta de novo.
    const [{ count: members }, { count: matches }] = await Promise.all([
      supabase.from("cup_team_members").select("id", { count: "exact", head: true }).eq("cup_id", cup.id),
      supabase.from("cup_matches").select("id", { count: "exact", head: true }).eq("cup_id", cup.id),
    ]);
    if (!members || matches) return { remaining: 0, finished: false };
    await createGroupFixtures(supabase, cup);
    await notifyTeams(supabase, cup);
    return { remaining: 0, finished: true };
  }

  // Antes da primeira revelação, confere se os times salvos ainda batem com
  // quem está na Copa (desistência, substituto que ainda não pagou).
  if (next.pick_order === 1) await assertPlanMatchesPool(supabase, cup);

  const { error: updateError } = await supabase
    .from("cup_team_members")
    .update({ revealed_at: new Date().toISOString() })
    .eq("id", next.id)
    .is("revealed_at", null);
  if (updateError) throw new Error(updateError.message);

  const { count } = await supabase
    .from("cup_team_members")
    .select("id", { count: "exact", head: true })
    .eq("cup_id", cup.id)
    .is("revealed_at", null);
  const remaining = count ?? 0;
  if (remaining === 0) {
    await createGroupFixtures(supabase, cup);
    await notifyTeams(supabase, cup);
  }
  return { remaining, finished: remaining === 0 };
}

export async function createGroupFixtures(supabase: SupabaseClient, cup: Cup) {
  const { data: teams } = await supabase.from("cup_teams").select("id, position").eq("cup_id", cup.id).order("position");
  if (!teams?.length) return;
  await supabase.from("cup_matches").delete().eq("cup_id", cup.id);
  const day = cup.final_date ?? new Date().toISOString().slice(0, 10);
  const { data: config } = await supabase.from("cups").select("day_start, match_minutes").eq("id", cup.id).maybeSingle();
  const dayStart = (config?.day_start as string | undefined) ?? "09:00";
  const minutes = (config?.match_minutes as number | undefined) ?? 30;

  const rows = roundRobin(teams.length).map((fixture) => ({
    cup_id: cup.id,
    stage: "group" as const,
    round: fixture.round,
    slot: fixture.slot,
    team_a_id: teams[fixture.teamA].id,
    team_b_id: teams[fixture.teamB].id,
    scheduled_at: scheduleAt(day, dayStart, minutes, fixture.slot - 1),
  }));
  const { error } = await supabase.from("cup_matches").insert(rows);
  if (error) throw new Error(error.message);
}

async function notifyTeams(supabase: SupabaseClient, cup: Cup) {
  const { teams, members } = await loadCupDay(supabase, cup.id);
  for (const team of teams) {
    const ids = members.filter((member) => member.team_id === team.id).map((member) => member.profile_id);
    await sendPushToProfiles(supabase, ids, {
      title: `Você ficou no time ${team.name}! 🏐`,
      body: `Sorteio da ${cup.name} concluído. Veja seu time e os horários dos jogos.`,
      url: `${COPA_PATH}/jogos`,
    });
  }
}

/** Salva o placar; terminando a fase de grupos, cria final e disputa de 3º sozinho. */
export async function saveCupScore(supabase: SupabaseClient, cup: Cup, matchId: string, scoreA: number, scoreB: number) {
  if (scoreA === scoreB) throw userError("Não há empate no vôlei: confira o placar.");
  const { data: match, error } = await supabase.from("cup_matches").select("id, stage").eq("id", matchId).eq("cup_id", cup.id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!match) throw userError("Jogo não encontrado.");
  const { error: updateError } = await supabase.from("cup_matches").update({ score_a: scoreA, score_b: scoreB }).eq("id", matchId);
  if (updateError) throw new Error(updateError.message);
  if (match.stage === "group") await createFinalsIfReady(supabase, cup);
}

export async function createFinalsIfReady(supabase: SupabaseClient, cup: Cup) {
  const { teams, matches } = await loadCupDay(supabase, cup.id);
  const groups = matches.filter((match) => match.stage === "group");
  if (!groups.length || groups.some((match) => match.score_a == null || match.score_b == null)) return false;
  if (matches.some((match) => match.stage !== "group")) return false;

  const order = computeStandings(
    teams.map((team) => team.id),
    groups.map((match) => ({ teamA: match.team_a_id, teamB: match.team_b_id, scoreA: match.score_a, scoreB: match.score_b })),
  );
  if (order.length < 4) return false;
  const { data: config } = await supabase.from("cups").select("day_start, match_minutes").eq("id", cup.id).maybeSingle();
  const day = cup.final_date ?? new Date().toISOString().slice(0, 10);
  const dayStart = (config?.day_start as string | undefined) ?? "09:00";
  const minutes = (config?.match_minutes as number | undefined) ?? 30;
  const base = groups.length;
  const { error } = await supabase.from("cup_matches").insert([
    { cup_id: cup.id, stage: "bronze", round: 4, slot: base + 1, team_a_id: order[2].teamId, team_b_id: order[3].teamId, scheduled_at: scheduleAt(day, dayStart, minutes, base) },
    { cup_id: cup.id, stage: "final", round: 5, slot: base + 2, team_a_id: order[0].teamId, team_b_id: order[1].teamId, scheduled_at: scheduleAt(day, dayStart, minutes, base + 1) },
  ]);
  if (error) throw new Error(error.message);
  return true;
}

export function cupChampion(teams: CupTeam[], matches: CupMatch[]) {
  const final = matches.find((match) => match.stage === "final");
  const winner = final ? matchWinner(final) : null;
  return winner ? (teams.find((team) => team.id === winner) ?? null) : null;
}

export { teamIdentity };

export type SimulatedDrawTeam = {
  slug: string;
  name: string;
  strength: number;
  members: SimulatedDrawMember[];
};
export type SimulatedDrawMember = {
  profileId: string;
  name: string;
  avatarUrl: string | null;
  isSetter: boolean;
  pot: number;
  open: boolean;
  strength: number;
  /** Está num time salvo mas não está mais confirmado na Copa: precisa sair. */
  gone?: boolean;
};
export type SimulatedDraw = {
  teams: SimulatedDrawTeam[];
  /** Quem entrou na conta: só confirmados, ou todos os classificados enquanto a confirmação não fecha. */
  basis: "confirmed" | "qualified";
  players: number;
  openSpots: number;
  /** Confirmados que não estão em nenhum time (só ao editar times salvos). */
  bench?: SimulatedDrawMember[];
};

/**
 * Times já salvos (ainda escondidos), no mesmo formato da simulação, para os
 * organizadores editarem. Depois que a revelação começa, não dá mais.
 */
export async function loadSavedDrawPlan(supabase: SupabaseClient, cup: Cup): Promise<SimulatedDraw> {
  const [{ data: teams, error: teamsError }, { data: members, error: membersError }] = await Promise.all([
    supabase.from("cup_teams").select("id, slug, name, position").eq("cup_id", cup.id).order("position"),
    supabase
      .from("cup_team_members")
      .select("profile_id, team_id, pot, revealed_at, player:profiles!cup_team_members_profile_id_fkey(full_name, avatar_url)")
      .eq("cup_id", cup.id)
      .order("pot"),
  ]);
  if (teamsError) throw new Error(teamsError.message);
  if (membersError) throw new Error(membersError.message);
  const rows = (members ?? []) as unknown as { profile_id: string; team_id: string; pot: number; revealed_at: string | null; player: { full_name: string; avatar_url: string | null } | null }[];
  if (!(teams ?? []).length || !rows.length) throw userError("Ainda não há times salvos.");
  if (rows.some((row) => row.revealed_at)) throw userError("A revelação já começou. Use Refazer antes de editar os times.");

  const [{ data: qualified }, { pool }] = await Promise.all([
    supabase.from("cup_qualified_players").select("profile_id, plays_as_setter").eq("cup_id", cup.id),
    getDrawPool(supabase, cup),
  ]);
  const setter = new Map((qualified ?? []).map((row) => [row.profile_id as string, Boolean(row.plays_as_setter)]));
  const inPool = new Set(pool.map((row) => row.profileId));
  const inPlan = new Set(rows.map((row) => row.profile_id));
  const outside = pool.filter((row) => !inPlan.has(row.profileId));
  const notes = await playerNotes(supabase, [...inPlan, ...outside.map((row) => row.profileId)]);
  let bench: SimulatedDrawMember[] = [];
  if (outside.length) {
    const { data: people, error: peopleError } = await supabase.from("profiles").select("id, full_name, avatar_url").in("id", outside.map((row) => row.profileId));
    if (peopleError) throw new Error(peopleError.message);
    const byId = new Map((people ?? []).map((row) => [row.id as string, row]));
    bench = outside.map((row) => ({
      profileId: row.profileId,
      name: String(byId.get(row.profileId)?.full_name ?? "Jogador"),
      avatarUrl: (byId.get(row.profileId)?.avatar_url as string | null) ?? null,
      isSetter: row.isSetter,
      pot: 0,
      open: false,
      strength: notes.get(row.profileId) ?? 0,
    }));
  }
  const result: SimulatedDrawTeam[] = ((teams ?? []) as CupTeam[]).map((team) => {
    const list = rows.filter((row) => row.team_id === team.id);
    const memberList = list.map((row) => ({
      profileId: row.profile_id,
      name: row.player?.full_name ?? "Jogador",
      avatarUrl: row.player?.avatar_url ?? null,
      isSetter: setter.get(row.profile_id) ?? false,
      pot: row.pot,
      open: false,
      strength: notes.get(row.profile_id) ?? 0,
      gone: !inPool.has(row.profile_id),
    }));
    return { slug: team.slug, name: team.name, strength: memberList.reduce((sum, m) => sum + m.strength, 0), members: memberList };
  });
  return { teams: result, basis: "confirmed", players: rows.length, openSpots: 0, bench };
}

/**
 * Simula o sorteio com o mesmo algoritmo do oficial, sem gravar nada.
 * Se ainda faltam jogadores, as vagas em aberto entram com a força média do grupo,
 * para dar para ver como os times ficariam.
 */
export async function simulateCupDraw(supabase: SupabaseClient, cup: Cup): Promise<SimulatedDraw> {
  const { pool, readiness } = await getDrawPool(supabase, cup);
  const needed = readiness.needed;
  let rows = pool;
  let basis: SimulatedDraw["basis"] = "confirmed";
  if (rows.length < needed) {
    // Confirmação ainda aberta: usa todos os classificados para a prévia.
    const { data, error } = await supabase.from("cup_qualified_players").select("profile_id, plays_as_setter").eq("cup_id", cup.id);
    if (error) throw new Error(error.message);
    rows = (data ?? []).map((row) => ({ profileId: row.profile_id as string, isSetter: Boolean(row.plays_as_setter) }));
    basis = "qualified";
  }
  if (!rows.length) throw userError("Ainda não há jogadores classificados para simular.");
  if (rows.length > needed) rows = rows.slice(0, needed);

  const notes = await playerNotes(supabase, rows.map((row) => row.profileId));
  const real = rows.map((row) => ({
    profileId: row.profileId,
    isSetter: row.isSetter,
    strength: notes.get(row.profileId) ?? 0,
  }));
  const average = real.reduce((sum, player) => sum + player.strength, 0) / real.length;
  const openSpots = needed - real.length;
  const placeholders = Array.from({ length: openSpots }, (_, index) => ({
    profileId: `open-${index + 1}`,
    isSetter: false,
    strength: average,
  }));
  const picks = planDraw([...real, ...placeholders], cup.num_teams, cup.team_size);

  const ids = real.map((player) => player.profileId);
  const { data: profiles, error: profilesError } = await supabase.from("profiles").select("id, full_name, avatar_url").in("id", ids);
  if (profilesError) throw new Error(profilesError.message);
  const profileById = new Map((profiles ?? []).map((row) => [row.id as string, row]));
  const playerById = new Map([...real, ...placeholders].map((player) => [player.profileId, player]));

  const identities = COPA_TEAMS.slice(0, cup.num_teams);
  const teams: SimulatedDrawTeam[] = identities.map((identity) => ({ slug: identity.slug, name: identity.name, strength: 0, members: [] }));
  for (const pick of picks) {
    const player = playerById.get(pick.profileId)!;
    const profile = profileById.get(pick.profileId);
    const team = teams[pick.teamIndex];
    team.strength += player.strength;
    team.members.push({
      profileId: pick.profileId,
      name: profile ? String(profile.full_name) : "Vaga em aberto",
      avatarUrl: profile ? ((profile.avatar_url as string | null) ?? null) : null,
      isSetter: player.isSetter,
      pot: pick.pot,
      open: !profile,
      strength: player.strength,
    });
  }
  return { teams, basis, players: real.length, openSpots };
}

/**
 * O "racha da Copa" da tela de início: existe depois que o sorteio termina
 * (jogos criados) e enquanto houver jogo sem placar.
 */
export async function getCopaDayHome(supabase: SupabaseClient, cup: Pick<Cup, "id" | "final_date" | "day_start">, profileId: string) {
  const [{ teams, members, matches }, { data: checkins }] = await Promise.all([
    loadCupDay(supabase, cup.id),
    supabase.from("cup_checkins").select("profile_id").eq("cup_id", cup.id),
  ]);
  const hasFinal = matches.some((match) => match.stage === "final");
  const pending = matches.filter((match) => match.score_a == null || match.score_b == null);
  if (!matches.length || (hasFinal && !pending.length)) return null;

  const here = new Set((checkins ?? []).map((row) => row.profile_id as string));
  const revealed = members.filter((member) => member.revealed_at);
  const next = pending[0] ?? null;
  const hour = (value: string | null) =>
    value ? new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Fortaleza" }).replace(":", "h") : "";
  const start = (cup.day_start ?? "10:00").slice(0, 5).replace(":00", "h").replace(":", "h");
  const date = cup.final_date
    ? new Date(`${cup.final_date}T12:00:00-03:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "America/Fortaleza" }).replace("-feira", "")
    : "";

  return {
    when: `${date ? `${date} · ` : ""}a partir das ${start}`,
    teams: teams.map((team) => ({
      id: team.id,
      slug: team.slug,
      name: team.name,
      present: revealed.filter((member) => member.team_id === team.id && here.has(member.profile_id)).length,
    })),
    myTeamId: revealed.find((member) => member.profile_id === profileId)?.team_id ?? null,
    nextMatch: next
      ? { teamA: next.team_a_id, teamB: next.team_b_id, time: hour(next.scheduled_at), label: next.stage === "group" ? `Rodada ${next.round}` : next.stage === "final" ? "Final" : "3º lugar" }
      : null,
  };
}
