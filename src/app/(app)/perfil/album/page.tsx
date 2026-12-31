import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getActiveCommunity } from "@/lib/community";
import { fetchAll } from "@/lib/fetchAll";
import { assertRead } from "@/lib/busy";
import { getProfileExtras } from "@/lib/profileCosmetics";
import { albumFor, albumMark, packFor, sharedAlbumRachas } from "@/lib/album";
import { AlbumBook, type AlbumSticker } from "@/components/AlbumBook";
import { PageHeader } from "@/components/PageHeader";
import { BookHeart } from "lucide-react";

export default async function AlbumPage() {
  const profile = await requireProfile();
  if (profile.status !== "approved") redirect("/perfil");
  const supabase = await createClient();
  const community = await getActiveCommunity();
  const [rachas, extras, { data: members, error }] = await Promise.all([
    sharedAlbumRachas(supabase, community),
    getProfileExtras(supabase, profile.id),
    fetchAll<{ id: string; full_name: string; avatar_url: string | null }>((from, to) =>
      supabase
        .from("profiles")
        .select("id, full_name, avatar_url")
        .eq("status", "approved")
        .contains("communities", [community])
        .order("created_at")
        .order("id")
        .range(from, to)),
  ]);
  assertRead(error);

  const album = albumFor(rachas, profile.id);
  // O número segue a ordem de chegada no VPA: gente nova entra no fim e ninguém muda de número.
  const stickers = (members ?? []).flatMap((member, index): AlbumSticker[] => {
    const me = member.id === profile.id;
    const stats = album.get(member.id);
    if (!stats && !me) return [];
    return [{
      id: member.id,
      number: index + 1,
      name: member.full_name,
      photo: member.avatar_url,
      me,
      rachas: stats?.rachas ?? 0,
      wins: stats?.wins ?? 0,
      shines: stats?.shines ?? 0,
      lastDate: stats?.lastDate ?? null,
    }];
  });
  const known = new Set(stickers.map((sticker) => sticker.id));
  const pack = packFor(rachas, profile.id, albumMark(extras.seen_unlocks)).filter((item) => known.has(item.id));

  return (
    <div className="mx-auto max-w-2xl space-y-4 pc:max-w-5xl">
      <PageHeader eyebrow="Meu perfil" title="Álbum de figurinhas" description="Cada pessoa que já jogou no seu time vira uma figurinha." icon={<BookHeart className="h-5 w-5" />} backHref="/perfil" backLabel="Voltar para Meu perfil" />
      <AlbumBook stickers={stickers} total={members?.length ?? 0} pack={pack} />
    </div>
  );
}
