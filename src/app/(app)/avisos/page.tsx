import type { BirthdayProfile } from "@/lib/birthdays";
import { Megaphone } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { organizerCan, requireProfile } from "@/lib/auth";
import { FileInput } from "@/components/FileInput";
import { ActionForm } from "@/components/ActionForm";
import { DeleteAnnouncementButton } from "@/components/DeleteAnnouncementButton";
import { AnnouncementCard } from "@/components/AnnouncementCard";
import { BirthdaysCard } from "@/components/BirthdaysCard";
import { createAnnouncement, deleteAnnouncement } from "./actions";
import { getActiveCommunity } from "@/lib/community";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";

export default async function AvisosPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const community = await getActiveCommunity();

  const [{ data: announcements }, { data: birthdayProfiles }] = await Promise.all([
    supabase
      .from("announcements")
      .select("id, title, body, image_url, created_at, profiles(full_name)")
      .eq("community", community)
      .order("created_at", { ascending: false }),
    supabase.rpc("member_birthdays").select("id, full_name, birthdate, avatar_url").eq("status", "approved").contains("communities", [community]).then(({ data, error }) => ({ data: data as BirthdayProfile[] | null, error })),
  ]);

  return (
    <div className="space-y-5">
      <PageHeader title="Avisos" description="Recados da organização e aniversariantes do mês." icon={<Megaphone className="h-5 w-5" />} />

      <BirthdaysCard profiles={birthdayProfiles ?? []} />

      {organizerCan(profile, "admin") && (
        <ActionForm
          action={createAnnouncement}
          successMessage="Aviso publicado!"
          resetOnSuccess
          className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.045] p-4"
        >
          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-white/60">Título</label>
            <input
              name="title"
              required
              className="mt-1.5 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-white/60">Texto</label>
            <textarea
              name="body"
              required
              rows={3}
              className="mt-1.5 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-white/60">
              Foto <span className="text-white/40">(opcional)</span>
            </label>
            <div className="mt-1">
              <FileInput name="image" accept="image/*" />
            </div>
          </div>
          <button
            type="submit"
            className="min-h-11 w-full rounded-xl bg-gradient-to-r from-fuchsia-500 to-violet-600 px-4 text-sm font-black text-white shadow-[0_6px_18px_rgba(168,85,247,0.35)] active:scale-[0.99]"
          >
            Publicar aviso
          </button>
        </ActionForm>
      )}

      <div className="space-y-3">
        {announcements?.map((a) => {
          const author = (a.profiles as unknown as { full_name: string } | null)?.full_name;
          return (
            <AnnouncementCard
              key={a.id}
              announcement={{ ...a, author }}
              actions={
                organizerCan(profile, "admin") && (
                  <div className="absolute right-3 top-3">
                    <DeleteAnnouncementButton announcementId={a.id} action={deleteAnnouncement} />
                  </div>
                )
              }
            />
          );
        })}
        {!announcements?.length && <EmptyState icon={<Megaphone className="h-5 w-5" />} title="Tudo tranquilo por aqui" description="Os próximos avisos do VPA vão aparecer nesta área." />}
      </div>
    </div>
  );
}
