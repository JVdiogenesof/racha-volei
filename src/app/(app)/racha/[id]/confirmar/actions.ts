"use server";

import { userError } from "@/lib/userError";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireEventParticipant, requireOrganizer, requireProfile } from "@/lib/auth";
import { BUSY_MESSAGE } from "@/lib/busy";
import { removeFromCurrentTeam } from "@/lib/teamCleanup";
import { sendPushToProfiles } from "@/lib/push";
import { offerNextSpot } from "@/lib/spotOffer";
import { isRegistrationOpen } from "@/lib/registrationSchedule";
import { newcomerSetterSpotsFor, setterSpotsFor } from "@/lib/rachaSpots";

/**
 * Vaga de confirmado abriu: oferece pra próxima pessoa da fila de
 * interessados (1h pra pagar, ver advance_spot_offer no banco) e avisa ela
 * por notificação -- sem o aviso, a oferta podia vencer sem ninguém ver.
 */
async function offerFreedSpot(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string) {
  await offerNextSpot(supabase, eventId);
}

export async function setAttendance(formData: FormData) {
  const eventId = String(formData.get("eventId"));
  const profile = await requireEventParticipant(eventId);
  const supabase = await createClient();
  const status = String(formData.get("status")) as "declined" | "interested";

  if (status !== "interested" && status !== "declined") {
    throw userError("Só os organizadores podem confirmar presença de alguém na lista.");
  }

  const { data: event } = await supabase
    .from("events")
    .select("status, official_list_open, registration_opens_at")
    .eq("id", eventId)
    .maybeSingle();
  if (event?.status === "finished") {
    throw userError("Esse racha já terminou, não dá mais pra responder.");
  }
  if (event?.status === "cancelled") {
    throw userError("Esse racha foi cancelado, não dá mais pra responder.");
  }
  if (status === "interested" && (!event || !isRegistrationOpen(event.registration_opens_at, event.official_list_open))) {
    throw userError("As inscrições desse racha ainda não abriram. Aguarde o fim da contagem regressiva.");
  }

  const { data: previous } = await supabase
    .from("attendance")
    .select("status, cancelled_at")
    .eq("event_id", eventId)
    .eq("profile_id", profile.id)
    .maybeSingle();

  // Tela antiga (outra aba, outro aparelho) não pode rebaixar quem já está na
  // lista nem mandar para o fim da fila quem já está esperando.
  if (status === "interested" && (previous?.status === "confirmed" || previous?.status === "interested")) {
    revalidatePath(`/racha/${eventId}/confirmar`);
    return;
  }
  // Quem pagou no Pix sai pelo "Desistir" (saldo ou reembolso). Um "Não vou" de
  // tela antiga tiraria a vaga sem registrar o que fazer com o dinheiro.
  if (status === "declined" && previous?.status === "confirmed") {
    const { data: payment, error: paymentError } = await supabase
      .from("payments")
      .select("paid, payment_source")
      .eq("event_id", eventId)
      .eq("profile_id", profile.id)
      .maybeSingle();
    if (paymentError) throw userError(paymentError.message);
    if (payment?.paid && payment.payment_source === "pix") {
      revalidatePath(`/racha/${eventId}/confirmar`);
      throw userError("Sua vaga já está paga. Atualize a tela e use “Desistir ou passar a vaga” para ficar com saldo ou pedir reembolso.");
    }
  }

  // Só é "cancelamento" de verdade quem tava confirmado e saiu da lista --
  // marcar "não vou" sem nunca ter confirmado é resposta normal, não alarme.
  const wasConfirmedCancel = previous?.status === "confirmed" && status === "declined";
  const cancelledAt = wasConfirmedCancel
    ? new Date().toISOString()
    : status === "interested"
      ? null
      : (previous?.cancelled_at ?? null);

  const { error } = await supabase.from("attendance").upsert(
    {
      event_id: eventId,
      profile_id: profile.id,
      status,
      confirmed_at: new Date().toISOString(),
      cancelled_at: cancelledAt,
    },
    { onConflict: "event_id,profile_id" },
  );

  if (error) throw userError(error.message);

  // Cancelou/só marcou interesse: se ela estava presa num time de uma geração
  // anterior, tira ela de lá também, sem precisar o organizador notar depois.
  await removeFromCurrentTeam(supabase, eventId, profile.id);

  // Vaga de confirmado abriu de verdade: oferece pra próxima pessoa
  // interessada, com 1h pra aceitar (ver advance_spot_offer no banco).
  if (wasConfirmedCancel) {
    await offerFreedSpot(supabase, eventId);
  }

  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
  revalidatePath(`/racha/${eventId}/times`);
}

/**
 * "Quero jogar" que segue direto para o Pix. É o toque que quase todo mundo dá
 * no mesmo minuto, então faz só o necessário: não refaz a tela atual (o Pix
 * abre por cima dela, ou a tela da lista carrega em seguida) e não mexe em quem
 * já está confirmado.
 */
export async function joinInterest(formData: FormData) {
  const eventId = String(formData.get("eventId"));
  const profile = await requireProfile();
  const supabase = await createClient();
  const [{ data: event, error: eventError }, { data: previous, error: previousError }] = await Promise.all([
    supabase.from("events").select("community, status, official_list_open, registration_opens_at").eq("id", eventId).maybeSingle(),
    supabase.from("attendance").select("status").eq("event_id", eventId).eq("profile_id", profile.id).maybeSingle(),
  ]);
  if (eventError || previousError) throw userError(BUSY_MESSAGE);
  const canParticipate =
    event && ((profile.status === "approved" && profile.communities.includes(event.community)) || (profile.status === "guest" && profile.guest_for_event_id === eventId));
  if (!canParticipate) throw userError("Você não tem acesso para participar desse racha.");
  if (event.status === "finished") throw userError("Esse racha já terminou, não dá mais pra responder.");
  if (event.status === "cancelled") throw userError("Esse racha foi cancelado, não dá mais pra responder.");
  if (!isRegistrationOpen(event.registration_opens_at, event.official_list_open)) {
    throw userError("As inscrições desse racha ainda não abriram. Aguarde o fim da contagem regressiva.");
  }
  if (previous?.status === "confirmed" || previous?.status === "interested") return;

  const { error } = await supabase
    .from("attendance")
    .upsert(
      { event_id: eventId, profile_id: profile.id, status: "interested", confirmed_at: new Date().toISOString(), cancelled_at: null },
      { onConflict: "event_id,profile_id" },
    );
  if (error) throw userError(error.message);
}

/**
 * Quem é isento de pagamento (ver payment_exempt_profiles) entra direto na
 * lista de confirmados, sem gerar Pix -- o gatilho do banco registra o
 * pagamento como isento. Respeita as mesmas vagas de qualquer confirmação.
 */
export async function joinAsExempt(formData: FormData) {
  const eventId = String(formData.get("eventId"));
  const profile = await requireEventParticipant(eventId);
  const supabase = await createClient();

  const { data: exemption } = await supabase
    .from("payment_exempt_profiles")
    .select("profile_id")
    .eq("profile_id", profile.id)
    .maybeSingle();
  if (!exemption) throw userError("Você não está na lista de isentos de pagamento.");

  const { data: fellBack, error } = await supabase.rpc("confirm_event_participant", {
    p_event_id: eventId,
    p_profile_id: profile.id,
  });
  if (error) throw userError(error.message);

  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
  revalidatePath("/");

  if (fellBack) return "Você entrou na lista, mas como jogador comum — as vagas de levantador já estavam cheias.";
}

export async function promoteToConfirmed(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const profileId = String(formData.get("profileId"));

  const { data: fellBack, error } = await supabase.rpc("confirm_event_participant", {
    p_event_id: eventId,
    p_profile_id: profileId,
  });

  if (error) throw userError(error.message);
  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);

  if (fellBack) return "Confirmado(a), mas como jogador comum — as vagas de levantador já estavam cheias.";
}

export async function lockGuaranteedSpot(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const profileId = String(formData.get("profileId"));
  const note = String(formData.get("note") ?? "");
  const batch = String(formData.get("batch") ?? "1") === "2" ? 2 : 1;
  if (!profileId) throw userError("Escolha uma pessoa para garantir a vaga.");

  const { error } = await supabase.rpc("lock_event_participant", {
    p_event_id: eventId,
    p_profile_id: profileId,
    p_note: note || null,
    p_batch: batch,
  });
  if (error) throw userError(error.message);

  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
}

export async function setGuaranteedSpotBatch(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const profileId = String(formData.get("profileId"));
  const batch = String(formData.get("batch")) === "2" ? 2 : 1;

  const { error } = await supabase.rpc("set_locked_participant_batch", {
    p_event_id: eventId,
    p_profile_id: profileId,
    p_batch: batch,
  });
  if (error) throw userError(error.message);

  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
  revalidatePath("/");
}

export async function releaseGuaranteedSpot(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const profileId = String(formData.get("profileId"));

  const { error } = await supabase.rpc("release_locked_event_participant", {
    p_event_id: eventId,
    p_profile_id: profileId,
  });
  if (error) throw userError(error.message);

  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
}

export async function grantPreTournamentException(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const profileId = String(formData.get("profileId"));
  const reason = String(formData.get("reason") ?? "");
  if (!profileId) throw userError("Escolha a pessoa que terá a exceção.");

  const { error } = await supabase.rpc("grant_pre_tournament_exception", {
    p_event_id: eventId,
    p_profile_id: profileId,
    p_reason: reason || null,
  });
  if (error) throw userError(error.message);

  revalidatePath(`/racha/${eventId}/confirmar`);
}

export async function revokePreTournamentException(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const profileId = String(formData.get("profileId"));

  const { error } = await supabase.rpc("revoke_pre_tournament_exception", {
    p_event_id: eventId,
    p_profile_id: profileId,
  });
  if (error) throw userError(error.message);

  revalidatePath(`/racha/${eventId}/confirmar`);
}

export async function demoteToInterested(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const profileId = String(formData.get("profileId"));

  const { data: paidPixIntent, error: paidPixError } = await supabase
    .from("event_payment_intents")
    .select("id")
    .eq("event_id", eventId)
    .eq("profile_id", profileId)
    .eq("status", "paid")
    .eq("provider", "mercado_pago")
    .maybeSingle();
  if (paidPixError) throw userError(paidPixError.message);
  if (paidPixIntent) {
    throw userError("Essa vaga foi paga no Pix automático. Use o controle Pix para registrar saldo, reembolso, desistência fora do prazo ou transferência.");
  }

  const { data: wasConfirmed, error } = await supabase
    .from("attendance")
    .update({ status: "interested" })
    .eq("event_id", eventId)
    .eq("profile_id", profileId)
    .eq("status", "confirmed")
    .select("profile_id")
    .maybeSingle();

  if (error) throw userError(error.message);
  await removeFromCurrentTeam(supabase, eventId, profileId);
  if (wasConfirmed) {
    await offerFreedSpot(supabase, eventId);
  }

  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
  revalidatePath(`/racha/${eventId}/times`);
}

export async function acceptSpotOffer(formData: FormData) {
  const eventId = String(formData.get("eventId"));
  await requireEventParticipant(eventId);
  const supabase = await createClient();

  const { error } = await supabase.rpc("accept_spot_offer", { p_event_id: eventId });
  if (error) throw userError(error.message);

  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
  revalidatePath("/");
}

export async function declineSpotOffer(formData: FormData) {
  const eventId = String(formData.get("eventId"));
  await requireEventParticipant(eventId);
  const supabase = await createClient();

  const { error } = await supabase.rpc("decline_spot_offer", { p_event_id: eventId });
  if (error) throw userError(error.message);

  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
  revalidatePath("/");
}

export async function setOfficialListOpen(formData: FormData) {
  const organizer = await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const open = String(formData.get("open")) === "true";

  const { data: changedEvent, error } = await supabase
    .from("events")
    .update({ official_list_open: open })
    .eq("id", eventId)
    .neq("official_list_open", open)
    .select("id")
    .maybeSingle();
  if (error) throw userError(error.message);

  if (open && changedEvent) {
    const [{ data: event }, { data: approvedProfiles }] = await Promise.all([
      supabase.from("events").select("date, community").eq("id", eventId).maybeSingle(),
      supabase.from("profiles").select("id, communities").eq("status", "approved").neq("id", organizer.id),
    ]);
    const dateLabel = event ? new Date(`${event.date}T00:00:00`).toLocaleDateString("pt-BR") : "";
    await sendPushToProfiles(
      supabase,
      (approvedProfiles ?? []).filter((p) => event && p.communities?.includes(event.community)).map((p) => p.id),
      { title: "Lista de confirmados publicada!", body: `Confira quem vai no racha de ${dateLabel}.`, url: `/racha/${eventId}/confirmar` },
    );
  }

  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
  revalidatePath("/racha");
  revalidatePath("/");
}

export async function setPaymentStatus(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const profileId = String(formData.get("profileId"));
  const paidValue = String(formData.get("paid"));

  if (paidValue !== "true" && paidValue !== "false") {
    throw userError("Situação de pagamento inválida.");
  }

  const paid = paidValue === "true";
  const { error } = await supabase.rpc("set_event_payment_status", {
    p_event_id: eventId,
    p_profile_id: profileId,
    p_paid: paid,
  });

  if (error) throw userError(error.message);
  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath("/admin/financas");
}

export async function cancelPixAttendance(formData: FormData) {
  const eventId = String(formData.get("eventId"));
  const choice = String(formData.get("choice"));
  if (choice !== "balance" && choice !== "refund" && choice !== "forfeit") throw userError("Escolha de desistência inválida.");

  const profile = await requireEventParticipant(eventId);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cancel_event_pix_payment", {
    p_event_id: eventId,
    p_choice: choice,
  });
  if (error) throw userError(error.message);

  await removeFromCurrentTeam(supabase, eventId, profile.id);
  await offerFreedSpot(supabase, eventId);
  const outcome = data?.[0]?.outcome;
  if (outcome === "balance") {
    revalidatePath("/admin/financas");
  }
  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
  revalidatePath(`/racha/${eventId}/times`);
}

export async function completePixRefund(formData: FormData) {
  await requireOrganizer();
  const intentId = String(formData.get("intentId"));
  const eventId = String(formData.get("eventId"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_event_pix_refund", { p_intent_id: intentId });
  if (error) throw userError(error.message);
  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath("/admin/saldos");
  revalidatePath("/admin/financas");
}

export async function organizerResolvePixAttendance(formData: FormData) {
  await requireOrganizer();
  const eventId = String(formData.get("eventId"));
  const profileId = String(formData.get("profileId"));
  const choice = String(formData.get("choice"));
  if (choice !== "balance" && choice !== "refund" && choice !== "late_cancel") {
    throw userError("Escolha de desistência inválida.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("organizer_resolve_event_pix_payment", {
    p_event_id: eventId,
    p_profile_id: profileId,
    p_choice: choice,
  });
  if (error) throw userError(error.message);

  await removeFromCurrentTeam(supabase, eventId, profileId);
  await offerFreedSpot(supabase, eventId);
  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
  revalidatePath(`/racha/${eventId}/times`);
  revalidatePath("/admin/financas");
}

export async function organizerTransferPixSpot(formData: FormData) {
  await requireOrganizer();
  const eventId = String(formData.get("eventId"));
  const fromProfileId = String(formData.get("fromProfileId"));
  const toProfileId = String(formData.get("toProfileId"));
  if (!toProfileId) throw userError("Escolha quem vai receber a vaga.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("organizer_transfer_event_pix_spot", {
    p_event_id: eventId,
    p_from_profile_id: fromProfileId,
    p_to_profile_id: toProfileId,
  });
  if (error) throw userError(error.message);

  await removeFromCurrentTeam(supabase, eventId, fromProfileId);
  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
  revalidatePath(`/racha/${eventId}/times`);
}

export async function setEventSetterRole(formData: FormData) {
  const organizer = await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const profileId = String(formData.get("profileId"));
  const setterValue = String(formData.get("isSetter"));

  if (setterValue !== "true" && setterValue !== "false") {
    throw userError("Função de levantador inválida.");
  }

  const { data: attendanceRow, error: attendanceError } = await supabase
    .from("attendance")
    .select("status")
    .eq("event_id", eventId)
    .eq("profile_id", profileId)
    .maybeSingle();
  if (attendanceError) throw userError(attendanceError.message);
  if (attendanceRow?.status !== "confirmed") {
    throw userError("Só é possível ajustar levantadores que estão confirmados.");
  }

  const isSetter = setterValue === "true";
  const [{ data: event }, { data: person }, { data: confirmedRows }] = await Promise.all([
    supabase.from("events").select("max_players, num_teams, team_size, newcomer_reserved_spots, newcomer_setter_spots").eq("id", eventId).maybeSingle(),
    supabase.from("profiles").select("status").eq("id", profileId).maybeSingle(),
    supabase
      .from("attendance")
      .select("uses_setter_spot, uses_newcomer_spot")
      .eq("event_id", eventId)
      .eq("status", "confirmed")
      .neq("profile_id", profileId),
  ]);
  const isNewcomerPerson = person?.status === "guest";
  const newcomerReserved = event?.newcomer_reserved_spots ?? 0;
  // Novato levantador usa vaga de levantador novato quando o racha tem e ainda há livre;
  // senão usa uma vaga de levantador do grupo (comportamento anterior).
  let staysNewcomer = isNewcomerPerson && !isSetter;
  if (isSetter && event) {
    const capacity = event.max_players ?? event.num_teams * event.team_size;
    const spots = setterSpotsFor(capacity);
    const k = newcomerSetterSpotsFor(capacity, newcomerReserved, event.newcomer_setter_spots ?? 0);
    const rows = confirmedRows ?? [];
    const newcomerSetters = rows.filter((row) => row.uses_setter_spot && row.uses_newcomer_spot).length;
    const memberSetters = rows.filter((row) => row.uses_setter_spot && !row.uses_newcomer_spot).length;
    if (isNewcomerPerson && newcomerReserved > 0 && k > 0 && newcomerSetters < k) {
      staysNewcomer = true;
    } else if (memberSetters + Math.max(0, newcomerSetters - k) >= spots - k) {
      throw userError(`As ${spots - k} vagas de levantador já estão ocupadas. Desmarque um levantador antes.`);
    }
  }

  // Levantador marcado à mão conta na cota de levantadores da lista.
  const { error: spotError } = await supabase
    .from("attendance")
    .update({ uses_setter_spot: isSetter, uses_newcomer_spot: staysNewcomer })
    .eq("event_id", eventId)
    .eq("profile_id", profileId);
  if (spotError) throw userError(spotError.message);

  const { error } = await supabase.from("event_setter_overrides").upsert(
    {
      event_id: eventId,
      profile_id: profileId,
      is_setter: isSetter,
      changed_by: organizer.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "event_id,profile_id" },
  );
  if (error) throw userError(error.message);

  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}/times`);
}

export async function removeAttendance(formData: FormData) {
  await requireOrganizer();
  const supabase = await createClient();
  const eventId = String(formData.get("eventId"));
  const profileId = String(formData.get("profileId"));

  const { data: paidPixIntent, error: paidPixError } = await supabase
    .from("event_payment_intents")
    .select("id")
    .eq("event_id", eventId)
    .eq("profile_id", profileId)
    .eq("status", "paid")
    .eq("provider", "mercado_pago")
    .maybeSingle();
  if (paidPixError) throw userError(paidPixError.message);
  if (paidPixIntent) {
    throw userError("Essa vaga foi paga no Pix automático. Use o controle Pix para preservar o histórico financeiro antes de remover a pessoa.");
  }

  const { data: removed, error } = await supabase
    .from("attendance")
    .delete()
    .eq("event_id", eventId)
    .eq("profile_id", profileId)
    .select("status")
    .maybeSingle();

  if (error) throw userError(error.message);
  await removeFromCurrentTeam(supabase, eventId, profileId);
  if (removed?.status === "confirmed") {
    await offerFreedSpot(supabase, eventId);
  }

  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
  revalidatePath(`/racha/${eventId}/times`);
}

export async function payWithBalance(formData: FormData) {
  const eventId = String(formData.get("eventId"));
  await requireEventParticipant(eventId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("pay_event_with_balance", { p_event_id: eventId });
  if (error) throw userError(error.message);
  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
  revalidatePath("/admin/saldos");
  revalidatePath("/");
}

export async function organizerRemoveWithBalance(formData: FormData) {
  await requireOrganizer();
  const eventId = String(formData.get("eventId"));
  const profileId = String(formData.get("profileId"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("organizer_remove_with_balance", { p_event_id: eventId, p_profile_id: profileId });
  if (error) throw userError(error.message);
  await removeFromCurrentTeam(supabase, eventId, profileId);
  revalidatePath(`/racha/${eventId}/confirmar`);
  revalidatePath(`/racha/${eventId}`);
  revalidatePath(`/racha/${eventId}/times`);
  revalidatePath("/admin/saldos");
}
