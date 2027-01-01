"use server";

import { userError } from "@/lib/userError";

import { withConfirmedSetterSpots } from "@/lib/eventSetters";
import { revalidatePath } from "next/cache";
import { expireSharedRanking } from "@/lib/sharedRead";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizer } from "@/lib/auth";
import { getAllRatings, getRatingWeights } from "@/lib/ratings";
import { finalScoresForPlayer, overallScore } from "@/lib/scoring";
import { balanceTeams, type PlayerInput } from "@/lib/balanceTeams";
import { teamCompositionSignature, varySimulatedTeams } from "@/lib/teamSimulation";
import { assignTeamNames } from "@/lib/teamNames";
import { generateRoundRobinPairs, computeStandings } from "@/lib/torneioStandings";
import { sendPushToProfiles } from "@/lib/push";
import { clearCupQualificationsFromEvent, COPA_PATH, qualifyCupChampions } from "@/lib/copaVpa";

async function ensureTeamHasSpace(supabase: SupabaseClient, teamId: string) {
  const { data: team, error: teamError } = await supabase
    .from("teams")
    .select("generation_id")
    .eq("id", teamId)
    .maybeSingle();
  if (teamError) throw userError(teamError.message);
  if (!team) throw userError("Time não encontrado.");

  const [{ data: generation, error: generationError }, { count, error: countError }] = await Promise.all([
    supabase.from("team_generations").select("event_id").eq("id", team.generation_id).maybeSingle(),
    supabase.from("team_members").select("id", { count: "exact", head: true }).eq("team_id", teamId),
  ]);
  if (generationError) throw userError(generationError.message);
  if (countError) throw userError(countError.message);
  if (!generation) throw userError("Geração de times não encontrada.");

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("team_size")
    .eq("id", generation.event_id)
    .maybeSingle();
  if (eventError) throw userError(eventError.message);
  if (!event) throw userError("Racha não encontrado.");
  if ((count ?? 0) >= event.team_size) {
    throw userError(`Esse ${event.team_size === 3 ? "trio" : event.team_size === 4 ? "quarteto" : "sexteto"} já está completo.`);
  }

  return { eventId: generation.event_id, generationId: team.generation_id };
}

type PersistableEvent = { date: string; is_pre_torneio: boolean; is_mini_torneio: boolean };

/** Grava uma formação de times como a geração oficial do racha (usada por "Gerar" e por "Usar estes times"). */
async function persistTeamGeneration(
  supabase: SupabaseClient,
  organizerId: string,
  eventId: string,
  event: PersistableEvent,
  result: { teamNumber: number; memberProfileIds: string[] }[],
  teamNames: string[],
) {
  const { data: generation, error: genError } = await supabase
    .from("team_generations")
    .insert({ event_id: eventId, generated_by: organizerId })
    .select("id")
    .single();
  if (genError) throw userError(genError.message);

  const { data: teamRows, error: teamsError } = await supabase
    .from("teams")
    .insert(
      result.map((t, index) => ({ generation_id: generation.id, team_number: t.teamNumber, name: teamNames[index] })),
    )
    .select("id, team_number, name");
  if (teamsError) throw userError(teamsError.message);

  const teamIdByNumber = new Map(teamRows.map((t) => [t.team_number, t.id]));
  const memberRows = result.flatMap((t) =>
    t.memberProfileIds.map((profileId) => ({
      team_id: teamIdByNumber.get(t.teamNumber)!,
      profile_id: profileId,
    })),
  );

  const { error: membersError } = await supabase.from("team_members").insert(memberRows);
  if (membersError) throw userError(membersError.message);

  if (event.is_pre_torneio) {
    // Sem placar lançado (checado acima), então é seguro limpar e recriar
    // os confrontos de grupo pros times novos.
    await supabase.from("tournament_matches").delete().eq("event_id", eventId);
    const newTeamIds = teamRows.map((t) => t.id);
    const pairs = generateRoundRobinPairs(newTeamIds);
    const { error: matchesError } = await supabase
      .from("tournament_matches")
      .insert(pairs.map(([teamAId, teamBId]) => ({ event_id: eventId, team_a_id: teamAId, team_b_id: teamBId, stage: "group" })));
    if (matchesError) throw userError(matchesError.message);
  } else if (event.is_mini_torneio) {
    // A tabela da Liga VPA é criada pelo organizador na tela de Confrontos.
    // Ao gerar times novos, uma tabela antiga ainda sem placar deixa de valer.
    const { error: clearMatchesError } = await supabase.from("tournament_matches").delete().eq("event_id", eventId);
    if (clearMatchesError) throw userError(clearMatchesError.message);
  }

  // Só sai de "aberto": refazer os times com o racha rolando não pode "desiniciar" o evento.
  const { data: firstGeneration } = await supabase.from("events").update({ status: "teams_generated" }).eq("id", eventId).eq("status", "open").select("id");

  // Refazer os times não avisa de novo: só a primeira geração tira o racha de "aberto".
  if (firstGeneration?.length) {
    const { data: confirmed } = await supabase.from("attendance").select("profile_id").eq("event_id", eventId).eq("status", "confirmed");
    await sendPushToProfiles(supabase, (confirmed ?? []).map((row) => row.profile_id), {
      title: "Times prontos! Quem vai ser o campeão? 🏐",
      body: "Veja seu time e dê seu palpite. O prazo é curto, e quem acertar ganha moedas VPA.",
      url: `/racha/${eventId}/times`,
    });
  }

  const dateLabel = new Date(`${event.date}T00:00:00`).toLocaleDateString("pt-BR");
  await sendPushToProfiles(
    supabase,
    result.flatMap((t) => t.memberProfileIds).filter((id) => id !== organizerId),
    { title: "Os times já estão prontos!", body: `Confira os times do racha de ${dateLabel}.`, url: `/racha/${eventId}/times` },
  );

  expireSharedRanking();
  revalidatePath(`/racha/${eventId}/times`);

  revalidatePath(`/racha/${eventId}/confrontos`);
}

export async function generateTeams(formData: FormData) {
  const organizer = await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));

  const { data: event } = await supabase
    .from("events")
    .select("date, num_teams, team_size, max_players, official_list_open, is_pre_torneio, is_mini_torneio, status")
    .eq("id", eventId)
    .maybeSingle();
  if (!event) throw userError("Racha não encontrado.");
  if (event.status === "finished" || event.status === "cancelled") {
    throw userError("Esse racha não aceita uma nova geração de times.");
  }
  const { data: existingGeneration, error: generationError } = await supabase
    .from("team_generations")
    .select("id")
    .eq("event_id", eventId)
    .order("generated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (generationError) throw userError(generationError.message);

  // Depois que os times existem, o organizador ainda pode refazê-los mesmo
  // com a lista fechada. Isso é necessário para corrigir uma mudança antes
  // do primeiro placar; os bloqueios de resultados abaixo continuam valendo.
  if (!event.official_list_open && !existingGeneration) {
    throw userError("Abra a lista oficial antes de gerar os times.");
  }

  if (event.is_pre_torneio || event.is_mini_torneio) {
    const { count: playedCount } = await supabase
      .from("tournament_matches")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .not("score_a", "is", null);
    if (playedCount) {
      throw userError(
        'Já tem placar lançado nesse torneio. Use "Reiniciar fase de grupos" antes de gerar os times de novo.',
      );
    }
  } else {
    const { count: confrontationCount } = await supabase
      .from("match_wins")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .not("loser_team_id", "is", null);
    if (confrontationCount) {
      throw userError("Desfaça os confrontos registrados antes de gerar novos times.");
    }
  }

  const { data: confirmed } = await supabase
    .from("attendance")
    .select("profile_id, profiles(is_setter)")
    .eq("event_id", eventId)
    .eq("status", "confirmed");

  if (!confirmed?.length) throw userError("Nenhum jogador confirmado ainda.");
  const { data: setterOverrideRows } = await supabase
    .from("event_setter_overrides")
    .select("profile_id, is_setter")
    .eq("event_id", eventId);
  const setterOverrides = await withConfirmedSetterSpots(supabase, eventId, new Map((setterOverrideRows ?? []).map((row) => [row.profile_id, row.is_setter])));
  const teamCapacity = event.num_teams * event.team_size;
  if (confirmed.length > teamCapacity) {
    throw userError(
      `Há ${confirmed.length} confirmados, mas ${event.num_teams} times desse formato comportam no máximo ${teamCapacity}.`,
    );
  }

  const [{ selfByProfile, organizerByProfile }, weights] = await Promise.all([
    getAllRatings(supabase),
    getRatingWeights(supabase),
  ]);

  const players: PlayerInput[] = confirmed.map((row) => {
    const self = selfByProfile.get(row.profile_id) ?? {};
    const organizer = organizerByProfile.get(row.profile_id) ?? {};
    const scores = finalScoresForPlayer(self, organizer, weights.selfWeight, weights.organizerWeight);
    const profileSetter = (row.profiles as unknown as { is_setter: boolean } | null)?.is_setter ?? false;
    const isSetter = setterOverrides.get(row.profile_id) ?? profileSetter;
    return {
      profileId: row.profile_id,
      overall: overallScore(scores),
      settingScore: scores.setting,
      isSetter,
    };
  });

  const fixedTeamProfileIds = formData.getAll("fixedTeamProfileIds").map(String).filter(Boolean);
  const result = balanceTeams(players, event.num_teams, event.team_size, Math.random, fixedTeamProfileIds.length ? fixedTeamProfileIds : undefined);
  const teamNames = assignTeamNames(result.length);

  await persistTeamGeneration(supabase, organizer.id, eventId, event, result, teamNames);
}

/**
 * "Usar estes times": grava como oficial a formação exata que o organizador
 * viu na simulação. Revalida tudo no servidor (confirmados de agora, tamanhos,
 * sem resultados lançados) e não confia só no que o navegador mandou.
 */
export async function applySimulatedTeams(
  eventId: string,
  teams: { teamNumber: number; name: string; memberProfileIds: string[] }[],
) {
  const organizer = await requireOrganizer();
  const supabase = await createClient();

  const { data: event } = await supabase
    .from("events")
    .select("date, num_teams, team_size, official_list_open, is_pre_torneio, is_mini_torneio, status")
    .eq("id", eventId)
    .maybeSingle();
  if (!event) throw userError("Racha não encontrado.");
  if (event.status === "finished" || event.status === "cancelled") {
    throw userError("Esse racha não aceita uma nova geração de times.");
  }
  const { data: existingGeneration, error: generationError } = await supabase
    .from("team_generations")
    .select("id")
    .eq("event_id", eventId)
    .limit(1)
    .maybeSingle();
  if (generationError) throw userError(generationError.message);
  if (!event.official_list_open && !existingGeneration) {
    throw userError("Abra a lista oficial antes de usar os times.");
  }

  if (event.is_pre_torneio || event.is_mini_torneio) {
    const { count: playedCount } = await supabase
      .from("tournament_matches")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .not("score_a", "is", null);
    if (playedCount) {
      throw userError('Já tem placar lançado nesse torneio. Use "Reiniciar fase de grupos" antes de usar outros times.');
    }
  } else {
    const { count: confrontationCount } = await supabase
      .from("match_wins")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .not("loser_team_id", "is", null);
    if (confrontationCount) throw userError("Desfaça os confrontos registrados antes de usar novos times.");
  }

  const { data: confirmed } = await supabase
    .from("attendance")
    .select("profile_id")
    .eq("event_id", eventId)
    .eq("status", "confirmed");
  const confirmedIds = new Set((confirmed ?? []).map((row) => row.profile_id));

  const chosen = teams.flatMap((t) => t.memberProfileIds);
  const sameTeamsAsConfirmed =
    teams.length > 0 &&
    teams.length <= event.num_teams &&
    new Set(teams.map((t) => t.teamNumber)).size === teams.length &&
    new Set(chosen).size === chosen.length &&
    chosen.length === confirmedIds.size &&
    chosen.every((id) => confirmedIds.has(id)) &&
    teams.every((t) => t.memberProfileIds.length > 0 && t.memberProfileIds.length <= event.team_size);
  if (!sameTeamsAsConfirmed) {
    throw userError("A lista de confirmados mudou desde a simulação. Simule de novo para usar os times.");
  }

  const defaultNames = assignTeamNames(teams.length);
  const teamNames = teams.map((t, index) => t.name?.trim().slice(0, 40) || defaultNames[index]);

  await persistTeamGeneration(supabase, organizer.id, eventId, event, teams, teamNames);
}

export async function cancelTeams(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  if (!eventId) throw userError("Racha não informado.");

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("status")
    .eq("id", eventId)
    .maybeSingle();
  if (eventError) throw userError(eventError.message);
  if (!event) throw userError("Racha não encontrado.");
  if (event.status === "finished" || event.status === "cancelled") {
    throw userError("Não é possível cancelar os times de um racha encerrado.");
  }

  const [{ count: recordedWins, error: winsError }, { count: recordedScores, error: scoresError }] =
    await Promise.all([
      supabase.from("match_wins").select("id", { count: "exact", head: true }).eq("event_id", eventId),
      supabase
        .from("tournament_matches")
        .select("id", { count: "exact", head: true })
        .eq("event_id", eventId)
        .or("score_a.not.is.null,score_b.not.is.null"),
    ]);
  if (winsError) throw userError(winsError.message);
  if (scoresError) throw userError(scoresError.message);
  if ((recordedWins ?? 0) > 0 || (recordedScores ?? 0) > 0) {
    throw userError("Já existem resultados registrados. Desfaça os confrontos ou placares antes de cancelar os times.");
  }

  const { error: matchesError } = await supabase.from("tournament_matches").delete().eq("event_id", eventId);
  if (matchesError) throw userError(matchesError.message);

  const { error: generationsError } = await supabase.from("team_generations").delete().eq("event_id", eventId);
  if (generationsError) throw userError(generationsError.message);

  const { error: statusError } = await supabase.from("events").update({ status: "open" }).eq("id", eventId);
  if (statusError) throw userError(statusError.message);

  expireSharedRanking();
  revalidatePath(`/racha/${eventId}`);
  revalidatePath(`/racha/${eventId}/times`);
  revalidatePath(`/racha/${eventId}/confrontos`);
}

export type SimulatedTeam = {
  teamNumber: number;
  name: string;
  sum: number;
  members: { profileId: string; fullName: string; avatarUrl: string | null; overall: number; isSetter: boolean }[];
};

/**
 * "E se a gente gerasse os times agora?" -- calcula o balanceamento com quem
 * está confirmado nesse exato momento, sem gravar nada no banco (não cria
 * team_generations/teams/team_members, não mexe no status do racha). Não
 * exige lista oficial publicada nem racha iniciado -- é só uma prévia
 * descartável pro organizador ter uma noção; fechar a prévia no navegador já
 * "apaga" ela, porque nunca existiu de verdade em lugar nenhum.
 */
export async function simulateTeams(eventId: string, previousSignature?: string, fixedTeamProfileIds?: string[]): Promise<SimulatedTeam[]> {
  await requireOrganizer();
  const supabase = await createClient();

  const { data: event } = await supabase.from("events").select("num_teams, team_size").eq("id", eventId).maybeSingle();
  if (!event) throw userError("Racha não encontrado.");

  const { data: confirmed } = await supabase
    .from("attendance")
    .select("profile_id, profiles(full_name, avatar_url, is_setter)")
    .eq("event_id", eventId)
    .eq("status", "confirmed");

  if (!confirmed?.length) throw userError("Nenhum jogador confirmado ainda pra simular.");
  const { data: setterOverrideRows } = await supabase
    .from("event_setter_overrides")
    .select("profile_id, is_setter")
    .eq("event_id", eventId);
  const setterOverrides = await withConfirmedSetterSpots(supabase, eventId, new Map((setterOverrideRows ?? []).map((row) => [row.profile_id, row.is_setter])));
  const teamCapacity = event.num_teams * event.team_size;
  if (confirmed.length > teamCapacity) {
    throw userError(`Esse formato comporta no máximo ${teamCapacity} jogadores.`);
  }

  const [{ selfByProfile, organizerByProfile }, weights] = await Promise.all([
    getAllRatings(supabase),
    getRatingWeights(supabase),
  ]);

  const profileById = new Map(
    confirmed.map((row) => [
      row.profile_id,
      row.profiles as unknown as { full_name: string; avatar_url: string | null; is_setter: boolean } | null,
    ]),
  );

  const players: PlayerInput[] = confirmed.map((row) => {
    const self = selfByProfile.get(row.profile_id) ?? {};
    const organizer = organizerByProfile.get(row.profile_id) ?? {};
    const scores = finalScoresForPlayer(self, organizer, weights.selfWeight, weights.organizerWeight);
    const isSetter = setterOverrides.get(row.profile_id) ?? profileById.get(row.profile_id)?.is_setter ?? false;
    return { profileId: row.profile_id, overall: overallScore(scores), settingScore: scores.setting, isSetter };
  });
  const overallByProfile = new Map(players.map((p) => [p.profileId, p.overall]));

  const fixedIds = fixedTeamProfileIds?.length ? fixedTeamProfileIds : undefined;
  if (fixedIds) {
    const missing = fixedIds.filter((id) => !players.some((p) => p.profileId === id));
    if (missing.length) throw userError("Algum jogador do time fixo não está confirmado nesse racha.");
  }

  // Cada simulação começa por uma nova escalação equilibrada. Caso o sorteio
  // ainda repita a formação que estava aberta, tenta novas combinações antes
  // de recorrer à troca equilibrada já existente. Com time fixo, só
  // sorteia de novo (a troca equilibrada não sabe preservar o time fixo).
  let baseTeams = balanceTeams(players, event.num_teams, event.team_size, Math.random, fixedIds);
  for (let attempt = 0; attempt < 12 && previousSignature && teamCompositionSignature(baseTeams) === previousSignature; attempt += 1) {
    baseTeams = balanceTeams(players, event.num_teams, event.team_size, Math.random, fixedIds);
  }
  const result = !fixedIds && previousSignature && teamCompositionSignature(baseTeams) === previousSignature
    ? varySimulatedTeams(baseTeams, players, previousSignature)
    : baseTeams;
  const teamNames = assignTeamNames(result.length);

  return result.map((t, index) => {
    const members = t.memberProfileIds.map((profileId) => {
      const p = profileById.get(profileId);
      return {
        profileId,
        fullName: p?.full_name ?? "?",
        avatarUrl: p?.avatar_url ?? null,
        overall: overallByProfile.get(profileId) ?? 0,
        isSetter: setterOverrides.get(profileId) ?? p?.is_setter ?? false,
      };
    });
    return { teamNumber: t.teamNumber, name: teamNames[index], sum: members.reduce((s, m) => s + m.overall, 0), members };
  });
}

export async function addToTeam(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const teamId = String(formData.get("teamId"));
  const profileId = String(formData.get("profileId"));

  if (!eventId || !teamId || !profileId) throw userError("Escolha uma pessoa para completar o time.");

  const teamContext = await ensureTeamHasSpace(supabase, teamId);
  if (teamContext.eventId !== eventId) throw userError("Esse time não pertence ao racha informado.");

  const [{ data: generationTeams, error: teamsError }, { data: attendance, error: attendanceError }] = await Promise.all([
    supabase.from("teams").select("id").eq("generation_id", teamContext.generationId),
    supabase
      .from("attendance")
      .select("status")
      .eq("event_id", eventId)
      .eq("profile_id", profileId)
      .maybeSingle(),
  ]);
  if (teamsError) throw userError(teamsError.message);
  if (attendanceError) throw userError(attendanceError.message);
  if (!attendance || (attendance.status !== "confirmed" && attendance.status !== "interested")) {
    throw userError("Essa pessoa precisa estar confirmada ou na lista de interessados.");
  }

  const generationTeamIds = (generationTeams ?? []).map((team) => team.id);
  if (generationTeamIds.length > 0) {
    const { count: existingCount, error: existingError } = await supabase
      .from("team_members")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", profileId)
      .in("team_id", generationTeamIds);
    if (existingError) throw userError(existingError.message);
    if (existingCount) throw userError("Essa pessoa já está em outro time desta geração.");
  }

  if (attendance.status === "interested") {
    const { error: confirmationError } = await supabase.rpc("confirm_event_participant", {
      p_event_id: eventId,
      p_profile_id: profileId,
    });
    if (confirmationError) throw userError(confirmationError.message);
  }

  // Pra completar um time que ficou com menos gente (ex: alguém saiu e ainda
  // não tinha substituto) sem precisar "substituir" ninguém que já está lá.
  const { error } = await supabase.from("team_members").insert({ team_id: teamId, profile_id: profileId });

  if (error) throw userError(error.message);
  expireSharedRanking();
  revalidatePath(`/racha/${eventId}`);
  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}/times`);
  revalidatePath(`/racha/${eventId}/confrontos`);
}

export async function moveMember(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const teamMemberId = String(formData.get("teamMemberId"));
  const targetTeamId = String(formData.get("targetTeamId"));

  const { data: currentMember, error: currentMemberError } = await supabase
    .from("team_members")
    .select("team_id")
    .eq("id", teamMemberId)
    .maybeSingle();
  if (currentMemberError) throw userError(currentMemberError.message);
  if (!currentMember) throw userError("Jogador não encontrado no time.");
  if (currentMember.team_id === targetTeamId) return;

  await ensureTeamHasSpace(supabase, targetTeamId);

  const { error } = await supabase
    .from("team_members")
    .update({ team_id: targetTeamId })
    .eq("id", teamMemberId);

  if (error) throw userError(error.message);
  expireSharedRanking();
  revalidatePath(`/racha/${eventId}/times`);
  revalidatePath(`/racha/${eventId}/confrontos`);
}

export async function swapMembers(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const memberIdA = String(formData.get("teamMemberId"));
  const memberIdB = String(formData.get("swapWithTeamMemberId"));

  if (!memberIdB || memberIdA === memberIdB) return;

  const { data: rows, error: fetchError } = await supabase
    .from("team_members")
    .select("id, team_id")
    .in("id", [memberIdA, memberIdB]);
  if (fetchError) throw userError(fetchError.message);

  const a = rows?.find((r) => r.id === memberIdA);
  const b = rows?.find((r) => r.id === memberIdB);
  if (!a || !b) throw userError("Jogador não encontrado.");
  if (a.team_id === b.team_id) throw userError("Esses dois jogadores já estão no mesmo time.");

  const { error: e1 } = await supabase.from("team_members").update({ team_id: b.team_id }).eq("id", a.id);
  if (e1) throw userError(e1.message);

  const { error: e2 } = await supabase.from("team_members").update({ team_id: a.team_id }).eq("id", b.id);
  if (e2) throw userError(e2.message);

  expireSharedRanking();
  revalidatePath(`/racha/${eventId}/times`);

  revalidatePath(`/racha/${eventId}/confrontos`);
}

export async function replaceMember(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const teamMemberId = String(formData.get("teamMemberId"));
  const newProfileId = String(formData.get("newProfileId"));

  // Cobre o caso de alguém sair da lista de confirmados depois dos times já
  // gerados: quem entrou no lugar dela nunca teve uma linha em team_members,
  // então não dava pra "trocar" com ela (swapMembers exige as duas linhas já
  // existirem) — aqui só troca o dono do lugar que já existe no time.
  const { error } = await supabase.from("team_members").update({ profile_id: newProfileId }).eq("id", teamMemberId);

  if (error) throw userError(error.message);
  expireSharedRanking();
  revalidatePath(`/racha/${eventId}/times`);
  revalidatePath(`/racha/${eventId}/confrontos`);
}

export async function removeFromTeam(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const teamMemberId = String(formData.get("teamMemberId"));

  // Cobre o caso de alguém sair da lista de confirmados depois dos times já
  // gerados e ainda não ter ninguém pra colocar no lugar — aí não dá pra
  // "substituir", só sobra tirar ela do time mesmo.
  const { error } = await supabase.from("team_members").delete().eq("id", teamMemberId);

  if (error) throw userError(error.message);
  expireSharedRanking();
  revalidatePath(`/racha/${eventId}/times`);
  revalidatePath(`/racha/${eventId}/confrontos`);
}

export async function recordNormalMatch(formData: FormData) {
  const organizer = await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const teamAId = String(formData.get("teamAId"));
  const teamBId = String(formData.get("teamBId"));
  const scoreA = Number(formData.get("scoreA"));
  const scoreB = Number(formData.get("scoreB"));

  if (!eventId || !teamAId || !teamBId) {
    throw userError("Escolha os dois times do confronto.");
  }
  if (teamAId === teamBId) throw userError("Escolha dois times diferentes.");
  if (!Number.isFinite(scoreA) || !Number.isFinite(scoreB) || scoreA < 0 || scoreB < 0) {
    throw userError("Placar inválido.");
  }
  if (scoreA === scoreB) {
    throw userError("Vôlei não empata — os placares não podem ser iguais.");
  }
  const winnerTeamId = scoreA > scoreB ? teamAId : teamBId;

  const [{ data: event }, { data: generation }] = await Promise.all([
    supabase.from("events").select("is_pre_torneio, is_mini_torneio").eq("id", eventId).maybeSingle(),
    supabase
      .from("team_generations")
      .select("id")
      .eq("event_id", eventId)
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (!event) throw userError("Racha não encontrado.");
  if (event.is_pre_torneio || event.is_mini_torneio) {
    throw userError("Use a tabela automática para registrar os confrontos deste torneio.");
  }
  if (!generation) throw userError("Gere os times antes de registrar um confronto.");

  const { data: selectedTeams } = await supabase
    .from("teams")
    .select("id")
    .eq("generation_id", generation.id)
    .in("id", [teamAId, teamBId]);
  if (selectedTeams?.length !== 2) throw userError("Escolha dois times da geração atual.");

  const loserTeamId = winnerTeamId === teamAId ? teamBId : teamAId;
  const { data: memberRows, error: memberError } = await supabase
    .from("team_members")
    .select("team_id, profile_id")
    .in("team_id", [winnerTeamId, loserTeamId]);
  if (memberError) throw userError(memberError.message);

  const winningProfileIds = (memberRows ?? [])
    .filter((member) => member.team_id === winnerTeamId)
    .map((member) => member.profile_id);
  const losingProfileIds = (memberRows ?? [])
    .filter((member) => member.team_id === loserTeamId)
    .map((member) => member.profile_id);
  if (!winningProfileIds.length || !losingProfileIds.length) {
    throw userError("Os dois times precisam ter jogadores antes do confronto.");
  }

  const winnerScore = Math.max(scoreA, scoreB);
  const loserScore = Math.min(scoreA, scoreB);
  const { error } = await supabase.from("match_wins").insert({
    event_id: eventId,
    team_id: winnerTeamId,
    loser_team_id: loserTeamId,
    winning_profile_ids: winningProfileIds,
    losing_profile_ids: losingProfileIds,
    recorded_by: organizer.id,
    winner_score: winnerScore,
    loser_score: loserScore,
  });

  if (error) throw userError(error.message);
  expireSharedRanking();
  revalidatePath(`/racha/${eventId}/times`);
  revalidatePath(`/racha/${eventId}/confrontos`);
  revalidatePath("/ranking");
  revalidatePath("/jogadores");
  revalidatePath("/perfil");
}

export async function undoNormalMatch(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const matchWinId = String(formData.get("matchWinId"));

  const { data: confrontation } = await supabase
    .from("match_wins")
    .select("id, loser_team_id, events(is_pre_torneio, is_mini_torneio)")
    .eq("id", matchWinId)
    .eq("event_id", eventId)
    .maybeSingle();

  const event = confrontation?.events as unknown as { is_pre_torneio: boolean; is_mini_torneio: boolean } | null;
  if (!confrontation?.loser_team_id || event?.is_pre_torneio || event?.is_mini_torneio) {
    throw userError("Confronto normal não encontrado.");
  }

  const { error } = await supabase.from("match_wins").delete().eq("id", confrontation.id);
  if (error) throw userError(error.message);
  expireSharedRanking();
  revalidatePath(`/racha/${eventId}/times`);
  revalidatePath(`/racha/${eventId}/confrontos`);
  revalidatePath("/ranking");
  revalidatePath("/jogadores");
  revalidatePath("/perfil");
}

export async function generateMiniTournamentSchedule(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));

  const [{ data: event, error: eventError }, { data: generation, error: generationError }] = await Promise.all([
    supabase
      .from("events")
      .select("is_mini_torneio, status")
      .eq("id", eventId)
      .maybeSingle(),
    supabase
      .from("team_generations")
      .select("id")
      .eq("event_id", eventId)
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (eventError) throw userError(eventError.message);
  if (generationError) throw userError(generationError.message);
  if (!event?.is_mini_torneio) throw userError("Esse racha não está configurado como Liga VPA.");
  if (event.status === "finished" || event.status === "cancelled") {
    throw userError("Esse racha não aceita uma nova tabela de jogos.");
  }
  if (!generation) throw userError("Gere os times antes de criar a tabela de jogos.");

  const [{ data: teamRows, error: teamsError }, { count: existingCount, error: matchesError }] = await Promise.all([
    supabase.from("teams").select("id").eq("generation_id", generation.id).order("team_number"),
    supabase.from("tournament_matches").select("id", { count: "exact", head: true }).eq("event_id", eventId),
  ]);
  if (teamsError) throw userError(teamsError.message);
  if (matchesError) throw userError(matchesError.message);
  if ((existingCount ?? 0) > 0) throw userError("A tabela dessa Liga VPA já foi gerada.");

  const teamIds = (teamRows ?? []).map((team) => team.id);
  if (teamIds.length < 4) throw userError("A Liga VPA precisa de pelo menos 4 times.");
  const pairs = generateRoundRobinPairs(teamIds);
  const { error } = await supabase.from("tournament_matches").insert(
    pairs.map(([teamAId, teamBId]) => ({
      event_id: eventId,
      team_a_id: teamAId,
      team_b_id: teamBId,
      stage: "group",
    })),
  );
  if (error) throw userError(error.message);

  revalidatePath(`/racha/${eventId}/times`);

  revalidatePath(`/racha/${eventId}/confrontos`);
}

/**
 * Depois que todo mundo jogou a fase de grupos (todos os confrontos "group"
 * com placar), calcula a classificação e cria o confronto da final (1º x 2º
 * colocado) e, se tiver 4 times ou mais, a disputa de 3º lugar (3º x 4º) --
 * cada um só se ainda não existir. A disputa de 3º lugar é opcional pro
 * organizador jogar ("se der tempo"), então não bloqueia nada se ficar sem
 * placar.
 */
async function maybeCreateFinal(supabase: SupabaseClient, eventId: string) {
  const { data: groupMatches } = await supabase
    .from("tournament_matches")
    .select("id, team_a_id, team_b_id, score_a, score_b")
    .eq("event_id", eventId)
    .eq("stage", "group");
  if (!groupMatches?.length) return;
  if (!groupMatches.every((m) => m.score_a != null && m.score_b != null)) return;

  const teamIds = [...new Set(groupMatches.flatMap((m) => [m.team_a_id, m.team_b_id]))];
  const { data: teamRows } = await supabase.from("teams").select("id, team_number, name").in("id", teamIds);
  const standings = computeStandings(
    (teamRows ?? []).map((t) => ({ id: t.id, teamNumber: t.team_number, name: t.name })),
    groupMatches.map((m) => ({ teamAId: m.team_a_id, teamBId: m.team_b_id, scoreA: m.score_a, scoreB: m.score_b })),
  );
  const [first, second, third, fourth] = standings;
  if (!first || !second) return;

  const { data: existingRows } = await supabase
    .from("tournament_matches")
    .select("stage")
    .eq("event_id", eventId)
    .in("stage", ["final", "third_place"]);
  const hasFinal = (existingRows ?? []).some((m) => m.stage === "final");
  const hasThirdPlace = (existingRows ?? []).some((m) => m.stage === "third_place");

  const toInsert: { event_id: string; team_a_id: string; team_b_id: string; stage: "final" | "third_place" }[] = [];
  if (!hasFinal) {
    toInsert.push({ event_id: eventId, team_a_id: first.teamId, team_b_id: second.teamId, stage: "final" });
  }
  if (!hasThirdPlace && third && fourth) {
    toInsert.push({ event_id: eventId, team_a_id: third.teamId, team_b_id: fourth.teamId, stage: "third_place" });
  }
  if (!toInsert.length) return;

  const { error } = await supabase.from("tournament_matches").insert(toInsert);
  if (error) throw userError(error.message);
}

/**
 * Final decidida: o time campeão garante as 6 vagas no Torneio VPA -- mesmo
 * padrão de upsert + push que existia em reserveWinningTeam (racha/[id]/actions.ts),
 * só que disparado na hora que a final é lançada em vez de no fim do racha.
 */
async function reserveChampionTeam(supabase: SupabaseClient, eventId: string, matchId: string, organizerId: string) {
  const { data: event } = await supabase.from("events").select("community").eq("id", eventId).maybeSingle();
  if (!event) return;
  const { data: match } = await supabase
    .from("tournament_matches")
    .select("team_a_id, team_b_id, score_a, score_b")
    .eq("id", matchId)
    .maybeSingle();
  if (!match || match.score_a == null || match.score_b == null) return;

  const championTeamId = match.score_a > match.score_b ? match.team_a_id : match.team_b_id;

  const { data: memberRows } = await supabase
    .from("team_members")
    .select("profile_id")
    .eq("team_id", championTeamId);
  const profileIds = [...new Set((memberRows ?? []).map((m) => m.profile_id))];
  if (!profileIds.length) return;

  const { data: reserved } = await supabase
    .from("tournament_reserved_players")
    .upsert(
      profileIds.map((profileId) => ({ profile_id: profileId, community: event.community, source_event_id: eventId, added_by: organizerId })),
      { onConflict: "profile_id,community", ignoreDuplicates: true },
    )
    .select("profile_id");

  const newlyReservedIds = (reserved ?? []).map((r) => r.profile_id);
  if (newlyReservedIds.length) {
    await sendPushToProfiles(supabase, newlyReservedIds, {
      title: "Vaga garantida! 🏆",
      body: "Seu time venceu a final do pré-torneio! Você já tem vaga garantida no próximo Torneio VPA.",
      url: "/torneios-vpa",
    });
  }
}

export async function recordTournamentMatchScore(formData: FormData) {
  const organizer = await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const matchId = String(formData.get("matchId"));
  const scoreA = Number(formData.get("scoreA"));
  const scoreB = Number(formData.get("scoreB"));

  if (!Number.isFinite(scoreA) || !Number.isFinite(scoreB) || scoreA < 0 || scoreB < 0) {
    throw userError("Placar inválido.");
  }
  if (scoreA === scoreB) {
    throw userError("Vôlei não empata — os placares não podem ser iguais.");
  }

  const [{ data: match, error: matchError }, { data: event, error: eventError }] = await Promise.all([
    supabase
      .from("tournament_matches")
      .select("id, stage, team_a_id, team_b_id")
      .eq("id", matchId)
      .eq("event_id", eventId)
      .maybeSingle(),
    supabase
      .from("events")
      .select("is_pre_torneio, is_mini_torneio")
      .eq("id", eventId)
      .maybeSingle(),
  ]);
  if (matchError) throw userError(matchError.message);
  if (eventError) throw userError(eventError.message);
  if (!match) throw userError("Confronto não encontrado.");
  if (!event || (!event.is_pre_torneio && !event.is_mini_torneio)) {
    throw userError("Esse racha não usa a tabela de torneio.");
  }
  const { error } = await supabase
    .from("tournament_matches")
    .update({ score_a: scoreA, score_b: scoreB, played_at: new Date().toISOString() })
    .eq("id", matchId)
    .eq("event_id", eventId);
  if (error) throw userError(error.message);

  // Cada confronto vencido conta pro ranking de vitórias igual um racha
  // normal (recordMatchWin manual) -- apaga o que já tinha sido creditado
  // aqui antes, cobrindo o caso de corrigir um placar já lançado.
  //
  // O snapshot de loser_team_id/winning_profile_ids/losing_profile_ids vale
  // tanto pro pré-torneio quanto pra Liga VPA -- sem ele a partida fica
  // sem perdedor registrado e rankings.ts/seasonRanking.ts (Índice VPA)
  // ignoram o confronto inteiro (continue por falta de loser_team_id), então
  // ninguém que só jogou esse torneio entra no índice.
  await supabase.from("match_wins").delete().eq("match_id", matchId);
  const winnerTeamId = scoreA > scoreB ? match.team_a_id : match.team_b_id;
  const loserTeamId = winnerTeamId === match.team_a_id ? match.team_b_id : match.team_a_id;
  const { data: memberRows, error: memberError } = await supabase
    .from("team_members")
    .select("team_id, profile_id")
    .in("team_id", [winnerTeamId, loserTeamId]);
  if (memberError) throw userError(memberError.message);
  const winningProfileIds = (memberRows ?? [])
    .filter((member) => member.team_id === winnerTeamId)
    .map((member) => member.profile_id);
  const losingProfileIds = (memberRows ?? [])
    .filter((member) => member.team_id === loserTeamId)
    .map((member) => member.profile_id);
  if (!winningProfileIds.length || !losingProfileIds.length) {
    throw userError("Os dois times precisam ter jogadores antes do confronto.");
  }
  const { error: winError } = await supabase
    .from("match_wins")
    .insert({
      event_id: eventId,
      team_id: winnerTeamId,
      recorded_by: organizer.id,
      match_id: matchId,
      loser_team_id: loserTeamId,
      winning_profile_ids: winningProfileIds,
      losing_profile_ids: losingProfileIds,
    });
  if (winError) throw userError(winError.message);

  if (match.stage === "group") {
    await maybeCreateFinal(supabase, eventId);
  } else if (match.stage === "final") {
    if (event.is_pre_torneio) await reserveChampionTeam(supabase, eventId, matchId, organizer.id);
    await qualifyCupChampions(supabase, eventId, winningProfileIds, organizer.id);
  }

  expireSharedRanking();
  revalidatePath(`/racha/${eventId}/times`);

  revalidatePath(`/racha/${eventId}/confrontos`);
  revalidatePath("/torneios-vpa");
  revalidatePath(COPA_PATH);
  revalidatePath("/ranking");
  revalidatePath("/jogadores");
  revalidatePath("/perfil");
}

/**
 * Apaga todos os confrontos (grupo e final) desse pré-torneio e gera a fase
 * de grupos de novo a partir dos times atuais -- e desfaz qualquer vaga já
 * reservada a partir desse racha, já que a final (se existia) some junto.
 */
export async function resetGroupStage(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));

  const { data: generation } = await supabase
    .from("team_generations")
    .select("id")
    .eq("event_id", eventId)
    .order("generated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!generation) throw userError("Gere os times antes de reiniciar a fase de grupos.");

  const { data: teamRows } = await supabase.from("teams").select("id").eq("generation_id", generation.id);
  const teamIds = (teamRows ?? []).map((t) => t.id);
  if (!teamIds.length) throw userError("Nenhum time encontrado pra esse racha.");

  await supabase.from("tournament_reserved_players").delete().eq("source_event_id", eventId);
  await clearCupQualificationsFromEvent(supabase, eventId);
  await supabase.from("tournament_matches").delete().eq("event_id", eventId);

  const pairs = generateRoundRobinPairs(teamIds);
  const { error } = await supabase
    .from("tournament_matches")
    .insert(pairs.map(([teamAId, teamBId]) => ({ event_id: eventId, team_a_id: teamAId, team_b_id: teamBId, stage: "group" })));
  if (error) throw userError(error.message);

  expireSharedRanking();
  revalidatePath(`/racha/${eventId}/times`);

  revalidatePath(`/racha/${eventId}/confrontos`);
  revalidatePath("/torneios-vpa");
  revalidatePath(COPA_PATH);
  revalidatePath("/ranking");
}

/**
 * Desfaz a final e a disputa de 3º lugar (mantém os placares de grupo). Se a
 * final já tinha placar, desfaz também a reserva de vaga que veio desse
 * racha -- reserva manual ou vinda de outro pré-torneio não é tocada. Na
 * próxima vez que um placar de grupo for salvo, maybeCreateFinal recria os
 * dois confrontos com a classificação corrigida.
 */
export async function undoFinal(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));

  const { data: final } = await supabase
    .from("tournament_matches")
    .select("id, score_a, score_b")
    .eq("event_id", eventId)
    .eq("stage", "final")
    .maybeSingle();

  if (final?.score_a != null && final?.score_b != null) {
    await supabase.from("tournament_reserved_players").delete().eq("source_event_id", eventId);
    await clearCupQualificationsFromEvent(supabase, eventId);
  }

  const { error } = await supabase
    .from("tournament_matches")
    .delete()
    .eq("event_id", eventId)
    .in("stage", ["final", "third_place"]);
  if (error) throw userError(error.message);

  expireSharedRanking();
  revalidatePath(`/racha/${eventId}/times`);

  revalidatePath(`/racha/${eventId}/confrontos`);
  revalidatePath("/torneios-vpa");
  revalidatePath(COPA_PATH);
  revalidatePath("/ranking");
}
