"use server";

import { userError } from "@/lib/userError";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOrganizer } from "@/lib/auth";
import { sendPushToProfiles } from "@/lib/push";
import { getActiveCommunity } from "@/lib/community";

export async function createAnnouncement(formData: FormData) {
  const organizer = await requireOrganizer("admin");
  const supabase = await createClient();
  const community = await getActiveCommunity();

  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const image = formData.get("image") as File | null;

  if (!title || !body) throw userError("Título e texto são obrigatórios.");

  let imageUrl: string | null = null;
  if (image && image.size > 0) {
    const path = `${organizer.id}/${Date.now()}-${image.name}`;
    const { error: uploadError } = await supabase.storage.from("avisos").upload(path, image);
    if (uploadError) throw userError(uploadError.message);
    imageUrl = supabase.storage.from("avisos").getPublicUrl(path).data.publicUrl;
  }

  const { error } = await supabase.from("announcements").insert({
    title,
    body,
    image_url: imageUrl,
    community,
    created_by: organizer.id,
  });

  if (error) throw userError(error.message);

  const { data: approvedProfiles } = await supabase
    .from("profiles")
    .select("id")
    .eq("status", "approved")
    .contains("communities", [community])
    .neq("id", organizer.id);
  await sendPushToProfiles(
    supabase,
    (approvedProfiles ?? []).map((p) => p.id),
    { title: `Novo aviso: ${title}`, body, url: "/avisos" },
  );

  revalidatePath("/avisos");
}

export async function deleteAnnouncement(formData: FormData) {
  await requireOrganizer("admin");
  const supabase = await createClient();
  const announcementId = String(formData.get("announcementId"));

  const { error } = await supabase.from("announcements").delete().eq("id", announcementId);

  if (error) throw userError(error.message);
  revalidatePath("/avisos");
}
