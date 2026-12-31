"use server";

import { userError } from "@/lib/userError";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireMember, requireProfile } from "@/lib/auth";
import { loadUnlockedLevelIds } from "@/lib/profileUnlocks";
import { SKILL_CATEGORIES } from "@/lib/scoring";
import { AVATAR_FRAMES, isAvatarFrameId } from "@/lib/avatarFrames";
import { PROFILE_BANNERS, PROFILE_EFFECTS, isBannerId, isEffectId, isUnlocked } from "@/lib/cosmetics";
import { getAchievementTracks } from "@/lib/achievements";
import { getProfileExtras } from "@/lib/profileCosmetics";
import { getActiveCommunity } from "@/lib/community";
import { ALBUM_KEY, nextAlbumMark, sharedAlbumRachas } from "@/lib/album";

export async function updateProfileData(formData: FormData) {
  const profile = await requireMember();
  const supabase = await createClient();

  const fullName = String(formData.get("fullName") ?? "").trim();
  const birthdate = String(formData.get("birthdate") ?? "");
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const nicknameBadge = String(formData.get("nicknameBadge") ?? "").trim().slice(0, 40) || null;
  const isSetter = formData.get("position") === "setter";
  const hasVpaShirt = formData.get("hasVpaShirt") === "on";
  const wantsTournaments = formData.get("wantsTournaments") === "on";
  const playerLevel = String(formData.get("playerLevel") ?? "");

  if (!fullName || !birthdate || !["beginner", "intermediate", "advanced"].includes(playerLevel)) {
    throw userError("Nome, data de aniversário e nível são obrigatórios.");
  }

  // avatar_url não entra aqui de propósito: é definido no cadastro (foto do
  // Google) e pode ser trocado por um organizador em /admin/jogadores — se
  // resincronizasse com o Google a cada save, apagaria a foto trocada pelo
  // organizador.
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      birthdate,
      phone,
      nickname_badge: nicknameBadge,
      is_setter: isSetter,
      has_vpa_shirt: hasVpaShirt,
      wants_tournaments: wantsTournaments,
      player_level: playerLevel,
    })
    .eq("id", profile.id);

  if (error) throw userError(error.message);
  revalidatePath("/perfil");
  revalidatePath("/perfil/dados");
  revalidatePath("/jogadores");
  revalidatePath("/ranking");
}

export async function updateSelfRatings(formData: FormData) {
  const profile = await requireMember();
  const supabase = await createClient();

  const rows = SKILL_CATEGORIES.map((category) => ({
    profile_id: profile.id,
    category,
    value: Number(formData.get(category) ?? 2.5),
    updated_at: new Date().toISOString(),
  }));

  const { error } = await supabase
    .from("self_ratings")
    .upsert(rows, { onConflict: "profile_id,category" });

  if (error) throw userError(error.message);
  revalidatePath("/perfil");
  revalidatePath("/perfil/autoavaliacao");
}

export async function savePushSubscription(subscription: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  const profile = await requireMember();
  const supabase = await createClient();

  // As regras do banco deixam criar e apagar a própria inscrição, mas não atualizar.
  // Um "upsert" num aparelho já cadastrado vira atualização e era recusado; então
  // aparelho igual e chaves iguais não precisa de nada, e chaves novas trocam a linha.
  const { data: existing } = await supabase
    .from("push_subscriptions")
    .select("profile_id, p256dh, auth")
    .eq("endpoint", subscription.endpoint)
    .maybeSingle();
  if (existing?.profile_id === profile.id && existing.p256dh === subscription.keys.p256dh && existing.auth === subscription.keys.auth) return;
  if (existing) {
    // Só apaga se a inscrição for da própria pessoa (ou se ela for organizadora); de outra conta no mesmo aparelho, fica como está.
    const { error: deleteError } = await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
    if (deleteError) throw userError(deleteError.message);
    const { data: stillThere } = await supabase.from("push_subscriptions").select("id").eq("endpoint", subscription.endpoint).maybeSingle();
    if (stillThere) return;
  }

  const { error } = await supabase.from("push_subscriptions").insert({
    profile_id: profile.id,
    endpoint: subscription.endpoint,
    p256dh: subscription.keys.p256dh,
    auth: subscription.keys.auth,
  });

  if (error) throw userError(error.message);
}

export async function deletePushSubscription(endpoint: string) {
  await requireMember();
  const supabase = await createClient();

  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (error) throw userError(error.message);
}

/**
 * Equipa moldura, banner e efeito de uma vez. Cada item precisa estar liberado
 * (livre ou desbloqueado por conquista) -- ou já estar equipado, pra quem
 * escolheu antes de existirem os desbloqueios não perder o que tinha.
 */
export async function saveCosmetics(input: { frame: string | null; banner: string | null; effect: string | null }) {
  const profile = await requireMember();
  if (input.frame !== null && !isAvatarFrameId(input.frame)) throw userError("Moldura inválida.");
  if (input.banner !== null && !isBannerId(input.banner)) throw userError("Banner inválido.");
  if (input.effect !== null && !isEffectId(input.effect)) throw userError("Efeito inválido.");

  const supabase = await createClient();
  const current = { frame: profile.avatar_frame, ...(await getProfileExtras(supabase, profile.id)) };
  const unlocked = new Set(await loadUnlockedLevelIds(profile));

  const checks: [string | null, string | null, readonly { id: string; unlock?: string }[], string][] = [
    [input.frame, current.frame, AVATAR_FRAMES, "Essa moldura"],
    [input.banner, current.profile_banner, PROFILE_BANNERS, "Esse banner"],
    [input.effect, current.profile_effect, PROFILE_EFFECTS, "Esse efeito"],
  ];
  for (const [wanted, equipped, catalog, label] of checks) {
    if (wanted === null || wanted === equipped) continue;
    const item = catalog.find((entry) => entry.id === wanted);
    if (!item || !isUnlocked(item, unlocked)) throw userError(`${label} ainda está bloqueado.`);
  }

  const { error } = await supabase
    .from("profiles")
    .update({ avatar_frame: input.frame, profile_banner: input.banner, profile_effect: input.effect })
    .eq("id", profile.id);
  if (error) throw userError(error.message);
  revalidatePath("/", "layout");
}

/** Até 3 medalhas em destaque no cartão; só vale medalha que a pessoa realmente ganhou. */
export async function setFeaturedBadges(badgeIds: string[]) {
  const profile = await requireMember();
  const ids = [...new Set(badgeIds)].slice(0, 3);
  const supabase = await createClient();
  if (ids.length) {
    const { data } = await supabase.from("profile_badges").select("badge_id").eq("profile_id", profile.id).in("badge_id", ids);
    const owned = new Set((data ?? []).map((row) => row.badge_id as string));
    if (ids.some((id) => !owned.has(id))) throw userError("Você só pode destacar medalhas que já ganhou.");
  }
  const { error } = await supabase.from("profiles").update({ featured_badges: ids }).eq("id", profile.id);
  if (error) throw userError(error.message);
  revalidatePath("/", "layout");
}

/** Marca desbloqueios como já comemorados (a comemoração não repete). */
export async function markUnlocksSeen(levelIds: string[]) {
  const profile = await requireMember();
  const supabase = await createClient();
  const valid = new Set(getAchievementTracks({ attendance: 0, wins: 0, mvp: 0, streak: 0, isSetter: false }).flatMap((track) => track.levels.map((level) => level.id)));
  const incoming = levelIds.filter((id) => valid.has(id));
  if (!incoming.length) return;
  const extras = await getProfileExtras(supabase, profile.id);
  const merged = [...new Set([...extras.seen_unlocks, ...incoming])].slice(-200);
  const { error } = await supabase.from("profiles").update({ seen_unlocks: merged }).eq("id", profile.id);
  if (error) throw userError(error.message);
}

/** Guarda que a pessoa já abriu os pacotinhos do álbum até agora (uma chave só, sempre trocada). */
export async function markAlbumOpened() {
  const profile = await requireMember();
  const supabase = await createClient();
  const [rachas, extras] = await Promise.all([sharedAlbumRachas(supabase, await getActiveCommunity()), getProfileExtras(supabase, profile.id)]);
  const mark = nextAlbumMark(rachas, profile.id);
  if (!mark || extras.seen_unlocks.includes(mark)) return;
  const merged = [...extras.seen_unlocks.filter((key) => !key.startsWith(ALBUM_KEY)), mark].slice(-200);
  const { error } = await supabase.from("profiles").update({ seen_unlocks: merged }).eq("id", profile.id);
  if (error) throw userError(error.message);
  revalidatePath("/perfil", "layout");
}

// ── Avisos de novidade (uma vez por pessoa; fica gravado em seen_unlocks) ──────
const ANNOUNCEMENTS = new Set(["perfil-personalizacao", "estreia-2027"]);

export async function hasSeenAnnouncement(id: string) {
  if (!ANNOUNCEMENTS.has(id)) return true;
  const profile = await requireMember();
  const supabase = await createClient();
  const extras = await getProfileExtras(supabase, profile.id);
  return extras.seen_unlocks.includes(`aviso:${id}`);
}

export async function markAnnouncementSeen(id: string) {
  if (!ANNOUNCEMENTS.has(id)) return;
  const profile = await requireMember();
  const supabase = await createClient();
  const extras = await getProfileExtras(supabase, profile.id);
  const key = `aviso:${id}`;
  if (extras.seen_unlocks.includes(key)) return;
  const merged = [...extras.seen_unlocks, key].slice(-200);
  const { error } = await supabase.from("profiles").update({ seen_unlocks: merged }).eq("id", profile.id);
  if (error) throw userError(error.message);
}

const AVATAR_MAX_BYTES = 1024 * 1024;

function avatarRevalidate() {
  revalidatePath("/", "layout");
}

export type AvatarResult = { ok: true } | { ok: false; error: string };

/**
 * Troca a foto de perfil. Cada pessoa tem um único arquivo no Storage
 * ("<id>.jpg"), sobrescrito a cada troca: a foto antiga deixa de existir.
 * O navegador já manda a imagem recortada e reduzida; aqui só se valida.
 * Devolve o erro como resultado (em produção o texto de um erro lançado some).
 */
export async function uploadAvatar(formData: FormData): Promise<AvatarResult> {
  try {
    const profile = await requireProfile();
    const file = formData.get("photo");
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Escolha uma imagem." };
    if (file.size > AVATAR_MAX_BYTES) return { ok: false, error: "A imagem ficou grande demais. Tente outra foto." };

    // Confere pelo conteúdo (começo de todo JPEG), não pelo rótulo que o celular põe.
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length < 3 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      return { ok: false, error: "Não foi possível processar a foto. Tente outra." };
    }

    const supabase = await createClient();
    const path = `${profile.id}.jpg`;
    // Pode ficar guardada por 1 ano no aparelho: foto nova sempre ganha outro endereço (?v= abaixo).
    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(path, bytes, { upsert: true, contentType: "image/jpeg", cacheControl: "31536000" });
    if (uploadError) return { ok: false, error: `Não foi possível enviar a foto (${uploadError.message}).` };
    // Limpa o arquivo da versão anterior (.webp), se existir: só fica uma foto por pessoa.
    await supabase.storage.from("avatars").remove([`${profile.id}.webp`]);

    // O sufixo ?v= força o navegador a buscar a foto nova em vez da guardada.
    const url = `${supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
    const { error } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", profile.id);
    if (error) return { ok: false, error: "Não foi possível salvar a foto no perfil." };
    avatarRevalidate();
    return { ok: true };
  } catch {
    return { ok: false, error: "Não foi possível trocar a foto agora. Tente de novo." };
  }
}

/** Volta para a foto da conta Google e apaga o arquivo enviado, se houver. */
export async function resetAvatarToGoogle(): Promise<AvatarResult> {
  try {
    const profile = await requireProfile();
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const googleUrl =
      (user?.user_metadata?.avatar_url as string | undefined) ?? (user?.user_metadata?.picture as string | undefined) ?? null;

    await supabase.storage.from("avatars").remove([`${profile.id}.jpg`, `${profile.id}.webp`]);
    const { error } = await supabase.from("profiles").update({ avatar_url: googleUrl }).eq("id", profile.id);
    if (error) return { ok: false, error: "Não foi possível voltar a foto." };
    avatarRevalidate();
    return { ok: true };
  } catch {
    return { ok: false, error: "Não foi possível voltar a foto agora. Tente de novo." };
  }
}

/** Marca medalhas do organizador como já comemoradas (a animação não repete). */
export async function markBadgesSeen(awardIds: string[]) {
  await requireMember();
  const ids = [...new Set(awardIds)].filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 50);
  if (!ids.length) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_badges_seen", { p_award_ids: ids });
  if (error) throw userError(error.message);
}
