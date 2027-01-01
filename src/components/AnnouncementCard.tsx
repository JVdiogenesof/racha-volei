import type { ReactNode } from "react";

export type AnnouncementData = {
  id: string;
  title: string;
  body: string;
  image_url: string | null;
  created_at: string;
  author?: string | null;
};

export function AnnouncementCard({
  announcement,
  actions,
}: {
  announcement: AnnouncementData;
  actions?: ReactNode;
}) {
  return (
    <article className="relative overflow-hidden rounded-3xl bg-white p-4 text-[#1b0b47]">
      {actions}
      <h3 className="pr-12 text-base font-black">{announcement.title}</h3>
      <p className="mt-1 whitespace-pre-wrap text-sm leading-6">{announcement.body}</p>
      {announcement.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={announcement.image_url}
          alt={announcement.title}
          className="mt-3 max-h-[75vh] w-full rounded-xl bg-[#1b0b47]/5 object-contain"
        />
      )}
      <p className="mt-3 text-[11px] font-bold opacity-60">
        {announcement.author} · {new Date(announcement.created_at).toLocaleDateString("pt-BR")}
      </p>
    </article>
  );
}
