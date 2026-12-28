"use server";

import { userError } from "@/lib/userError";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { expireSharedRanking } from "@/lib/sharedRead";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizer } from "@/lib/auth";
import { sendPushToProfiles } from "@/lib/push";
import { getActiveCommunity } from "@/lib/community";
import type { EventGameStyle } from "@/lib/eventGameStyle";
import { registrationOpensAtFromForm, spotBatchesFromForm } from "@/lib/registrationSchedule";
import { COPA_PATH, linkEventToCup } from "@/lib/copaVpa";
import { setterSpotsFor } from "@/lib/rachaSpots";

function validateRegistrationSchedule(registrationOpensAt: string, eventDate: string, eventTime: string | null) {
  const eventStartsAt = new Date(`${eventDate}T${eventTime ?? "23:59"}:00-03:00`);
  if (new Date(registrationOpensAt).getTime() >= eventStartsAt.getTime()) {
    throw userError("As inscrições precisam abrir antes do início do racha. Confira a data e o horário em “Abertura das inscrições”.");
  }
}

function parseRegistrationSchedule(formData: FormData, eventDate: string, eventTime: string | null) {
  const registrationOpensAt = registrationOpensAtFromForm(
    String(formData.get("registrationOpenDate") ?? ""),
    String(formData.get("registrationOpenTime") ?? ""),
  );
  validateRegistrationSchedule(registrationOpensAt, eventDate, eventTime);
  return registrationOpensAt;
}

/** Racha especial só faz sentido quando os jogos entram no ranking. */
function parseSpecialRankBonus(formData: FormData, countsForRanking: boolean) {
  const special = String(formData.get("specialRankBonus")) === "true";
  if (special && !countsForRanking) {
    throw userError("O racha especial precisa contar para o ranking. Marque “Conta para o ranking” em “Mais opções”.");
  }
  return special;
}

function parseEventCapacity(formData: FormData) {
  const numTeams = Number(formData.get("numTeams") ?? 2);
  const teamSize = Number(formData.get("teamSize") ?? 6);
  const maxPlayers = Number(formData.get("maxPlayers") ?? 0);
  const newcomerReservedSpots = Number(formData.get("newcomerReservedSpots") ?? 0);
  const newcomerSetterSpots = newcomerReservedSpots > 0 ? Number(formData.get("newcomerSetterSpots") ?? 0) : 0;
  const countsForRanking = String(formData.get("countsForRanking") ?? "true") !== "false";
  const teamCapacity = numTeams * teamSize;
  const gameStyle = String(formData.get("gameStyle") ?? "casual") as EventGameStyle;

  if (!Number.isInteger(numTeams) || numTeams < 2) throw userError("Informe pelo menos 2 times.");
  if (![3, 4, 6].includes(teamSize)) throw userError("Escolha Trio, Quarteto ou Sexteto.");
  if (!["casual", "mini_tournament", "pre_tournament"].includes(gameStyle)) {
    throw userError("Escolha um estilo de jogo válido.");
  }
  if (gameStyle !== "casual" && numTeams < 4) {
    throw userError("Liga VPA e pré-torneio precisam de pelo menos 4 times.");
  }
  if (!Number.isInteger(maxPlayers) || maxPlayers < 1 || maxPlayers > teamCapacity) {
    throw userError(`As vagas precisam ficar entre 1 e ${teamCapacity} para esse formato.`);
  }
  if (
    !Number.isInteger(newcomerReservedSpots) ||
    newcomerReservedSpots < 0 ||
    newcomerReservedSpots > maxPlayers
  ) {
    throw userError("A quantidade de vagas para novatos não pode ultrapassar o total de vagas.");
  }
  const setterReservedSpots = setterSpotsFor(maxPlayers);
  if (newcomerReservedSpots + setterReservedSpots > maxPlayers) {
    throw userError(`Reserve no máximo ${maxPlayers - setterReservedSpots} vagas para novatos: ${setterReservedSpots} já ficam protegidas para levantadores.`);
  }

  if (
    !Number.isInteger(newcomerSetterSpots) ||
    newcomerSetterSpots < 0 ||
    newcomerSetterSpots > 2 ||
    newcomerSetterSpots > newcomerReservedSpots ||
    newcomerSetterSpots > setterReservedSpots
  ) {
    throw userError("Levantadores novatos: escolha 0, 1 ou 2, dentro das vagas de novato e das vagas de levantador.");
  }

  return { numTeams, teamSize, maxPlayers, newcomerReservedSpots, newcomerSetterSpots, countsForRanking, gameStyle };
}

export async function createEvent(formData: FormData) {
  const organizer = await requireOrganizer();
  const supabase = await createClient();
  const community = await getActiveCommunity();

  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "") || null;
  const location = String(formData.get("location") ?? "").trim() || null;
  const registrationOpensAt = parseRegistrationSchedule(formData, date, time);
  const { numTeams, teamSize, maxPlayers, newcomerReservedSpots, newcomerSetterSpots, countsForRanking, gameStyle } = parseEventCapacity(formData);
  const spotBatches = spotBatchesFromForm(formData, maxPlayers, registrationOpensAt, date);
  const specialRankBonus = parseSpecialRankBonus(formData, countsForRanking);
  const pricePerPlayerRaw = String(formData.get("pricePerPlayer") ?? "").trim();
  const pricePerPlayer = pricePerPlayerRaw ? Number(pricePerPlayerRaw) : null;
  const pixPaymentEnabled = String(formData.get("pixPaymentEnabled")) === "true";
  if (pricePerPlayer !== null && (!Number.isFinite(pricePerPlayer) || pricePerPlayer < 0)) {
    throw userError("Informe um valor válido por jogador.");
  }
  if (pixPaymentEnabled && !(pricePerPlayer !== null && pricePerPlayer > 0)) {
    throw userError("Para ativar o Pix automático, informe o valor por jogador (maior que zero).");
  }
  const isPreTorneio = gameStyle === "pre_tournament";
  const isMiniTorneio = gameStyle === "mini_tournament";

  if (!date || numTeams < 1) {
    throw userError("Data e número de times são obrigatórios.");
  }

  const { data, error } = await supabase
    .from("events")
    .insert({
      date,
      time,
      location,
      num_teams: numTeams,
      team_size: teamSize,
      price_per_player: pricePerPlayer,
      pix_payment_enabled: pixPaymentEnabled,
      max_players: maxPlayers,
      newcomer_reserved_spots: newcomerReservedSpots,
      newcomer_setter_spots: newcomerSetterSpots,
      counts_for_ranking: countsForRanking,
      special_rank_bonus: specialRankBonus,
      community,
      is_pre_torneio: isPreTorneio,
      is_mini_torneio: isMiniTorneio,
      registration_opens_at: registrationOpensAt,
      ...spotBatches,
      created_by: organizer.id,
      official_list_open: false,
    })
    .select("id")
    .single();

  if (error) throw userError(error.message);

  // Racha criado numa data da Copa VPA vira classificatória (ou a final, que
  // já recebe os classificados na lista) sem passo extra do organizador.
  try {
    await linkEventToCup(supabase, { id: data.id, date, community });
  } catch (linkError) {
    console.error("[copa] Não foi possível ligar o racha à copa", linkError instanceof Error ? linkError.message : linkError);
  }

  const { data: approvedProfiles } = await supabase
    .from("profiles")
    .select("id")
    .eq("status", "approved")
    .contains("communities", [community])
    .neq("id", organizer.id);
  const dateLabel = new Date(`${date}T00:00:00`).toLocaleDateString("pt-BR");
  await sendPushToProfiles(
    supabase,
    (approvedProfiles ?? []).map((p) => p.id),
    { title: `Novo racha de quadra!`, body: `Racha de ${dateLabel}. Diga se você vai.`, url: `/racha/${data.id}` },
  );

  revalidatePath("/admin/rachas");
  revalidatePath("/racha");
  revalidatePath("/");
  revalidatePath(COPA_PATH);
  redirect(`/racha/${data.id}?criado=1`);
}

export async function updateEvent(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();

  const eventId = String(formData.get("eventId"));
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "") || null;
  const location = String(formData.get("location") ?? "").trim() || null;
  const registrationOpenDate = String(formData.get("registrationOpenDate") ?? "");
  const registrationOpenTime = String(formData.get("registrationOpenTime") ?? "");
  if ((registrationOpenDate && !registrationOpenTime) || (!registrationOpenDate && registrationOpenTime)) {
    throw userError("Preencha data e horário da abertura, ou deixe os dois em branco para manter o agendamento atual.");
  }

  const { data: currentEvent, error: currentEventError } = await supabase
    .from("events")
    .select("registration_opens_at")
    .eq("id", eventId)
    .maybeSingle();
  if (currentEventError) throw userError(currentEventError.message);
  if (!currentEvent) throw userError("Racha não encontrado.");

  const registrationOpensAt = registrationOpenDate && registrationOpenTime
    ? parseRegistrationSchedule(formData, date, time)
    : currentEvent.registration_opens_at;
  if (registrationOpensAt) validateRegistrationSchedule(registrationOpensAt, date, time);
  const { numTeams, teamSize, maxPlayers, newcomerReservedSpots, newcomerSetterSpots, countsForRanking, gameStyle } = parseEventCapacity(formData);
  const spotBatches = spotBatchesFromForm(formData, maxPlayers, registrationOpensAt, date);
  const specialRankBonus = parseSpecialRankBonus(formData, countsForRanking);
  const pricePerPlayerRaw = String(formData.get("pricePerPlayer") ?? "").trim();
  const pricePerPlayer = pricePerPlayerRaw ? Number(pricePerPlayerRaw) : null;
  const pixPaymentEnabled = String(formData.get("pixPaymentEnabled")) === "true";
  if (pricePerPlayer !== null && (!Number.isFinite(pricePerPlayer) || pricePerPlayer < 0)) {
    throw userError("Informe um valor válido por jogador.");
  }
  if (pixPaymentEnabled && !(pricePerPlayer !== null && pricePerPlayer > 0)) {
    throw userError("Para ativar o Pix automático, informe o valor por jogador (maior que zero).");
  }
  const isPreTorneio = gameStyle === "pre_tournament";
  const isMiniTorneio = gameStyle === "mini_tournament";

  if (!date || numTeams < 1) {
    throw userError("Data e número de times são obrigatórios.");
  }

  const { data: confirmedRows, error: confirmedError } = await supabase
    .from("attendance")
    .select("profile_id, uses_newcomer_spot, uses_setter_spot")
    .eq("event_id", eventId)
    .eq("status", "confirmed");
  if (confirmedError) throw userError(confirmedError.message);

  const confirmed = confirmedRows ?? [];
  const setterCount = confirmed.filter((row) => row.uses_setter_spot).length;
  const newcomerCount = confirmed.filter((row) => row.uses_newcomer_spot).length;
  const newcomerSetterCount = confirmed.filter((row) => row.uses_setter_spot && row.uses_newcomer_spot).length;
  const memberSetterCount = setterCount - newcomerSetterCount;
  const newcomerRegularCount = newcomerCount - newcomerSetterCount;
  const setterReservedSpots = setterSpotsFor(maxPlayers);
  // Novato além da cota de novatos ocupa vaga comum (mesma regra do banco), então
  // não bloqueia a edição: só entra na conta das vagas comuns.
  const regularCount = confirmed.length - setterCount - Math.min(newcomerRegularCount, newcomerReservedSpots - newcomerSetterSpots);
  if (confirmed.length > maxPlayers) {
    throw userError(`Já existem ${confirmed.length} confirmados. Aumente o total de vagas antes de salvar.`);
  }
  if (memberSetterCount > setterReservedSpots - newcomerSetterSpots) {
    throw userError(`Já existem ${memberSetterCount} levantadores do grupo confirmados. Mantenha ao menos ${(memberSetterCount + newcomerSetterSpots) * 6} vagas ou ajuste a lista antes de salvar.`);
  }
  if (newcomerSetterCount > newcomerSetterSpots) {
    throw userError(`Já existem ${newcomerSetterCount} levantadores novatos confirmados. Mantenha ao menos essa quantidade de vagas de levantador novato.`);
  }
  if (regularCount > maxPlayers - newcomerReservedSpots - setterReservedSpots + newcomerSetterSpots) {
    throw userError(
      `Já existem ${regularCount} jogadores nas vagas comuns. Reduza as vagas protegidas ou aumente o total de vagas.`,
    );
  }

  const { error } = await supabase
    .from("events")
    .update({
      date,
      time,
      location,
      num_teams: numTeams,
      team_size: teamSize,
      price_per_player: pricePerPlayer,
      pix_payment_enabled: pixPaymentEnabled,
      max_players: maxPlayers,
      newcomer_reserved_spots: newcomerReservedSpots,
      newcomer_setter_spots: newcomerSetterSpots,
      counts_for_ranking: countsForRanking,
      special_rank_bonus: specialRankBonus,
      is_pre_torneio: isPreTorneio,
      is_mini_torneio: isMiniTorneio,
      registration_opens_at: registrationOpensAt,
      ...spotBatches,
    })
    .eq("id", eventId);

  if (error) throw userError(error.message);
  expireSharedRanking();
  revalidatePath("/admin/rachas");
  revalidatePath("/racha");
  revalidatePath(`/racha/${eventId}`);
  revalidatePath("/");
}

export async function markAsPreTorneio(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));

  // Só liga a flag -- número de times e vagas ficam do jeito que o
  // organizador já configurou, ajustáveis à parte pelo formulário de edição.
  const { error } = await supabase
    .from("events")
    .update({ is_pre_torneio: true, is_mini_torneio: false })
    .eq("id", eventId);

  if (error) throw userError(error.message);
  expireSharedRanking();
  revalidatePath("/admin/rachas");
  revalidatePath("/racha");
  revalidatePath(`/racha/${eventId}`);
  revalidatePath("/");
}

export async function cancelEvent(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));

  const { error } = await supabase.from("events").update({ status: "cancelled" }).eq("id", eventId);

  if (error) throw userError(error.message);
  expireSharedRanking();
  revalidatePath("/admin/rachas");
  revalidatePath("/racha");
  revalidatePath(`/racha/${eventId}`);
  revalidatePath("/");
}

export async function deleteEvent(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));

  const { error } = await supabase.from("events").delete().eq("id", eventId);

  if (error) throw userError(error.message);
  expireSharedRanking();
  revalidatePath("/admin/rachas");
  revalidatePath("/racha");
  revalidatePath("/");
}
