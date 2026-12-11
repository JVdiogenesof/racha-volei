import Link from "@/components/AppLink";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getActiveCommunity } from "@/lib/community";
import { EmptyState } from "@/components/EmptyState";
import { ChevronRight, History, MapPin, Star, Users } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";

export default async function HistoricoPage() {
  await requireProfile();
  const supabase = await createClient();
  const community = await getActiveCommunity();

  const { data: events } = await supabase
    .from("events")
    .select(
      "id, date, location, price_per_player, mvp_profile_id, mvp_profile_id_2, mvp1:profiles!events_mvp_profile_id_profiles_id_fk(full_name), mvp2:profiles!events_mvp_profile_id_2_profiles_id_fk(full_name)",
    )
    .eq("status", "finished")
    .eq("community", community)
    .order("date", { ascending: false });

  const rows = await Promise.all(
    (events ?? []).map(async (event) => {
      const { count: confirmedCount } = await supabase
        .from("attendance")
        .select("id", { count: "exact", head: true })
        .eq("event_id", event.id)
        .eq("status", "confirmed");

      const mvp1 = (event.mvp1 as unknown as { full_name: string } | null)?.full_name ?? null;
      const mvp2 = (event.mvp2 as unknown as { full_name: string } | null)?.full_name ?? null;
      const destaques = [mvp1, mvp2].filter((n): n is string => !!n);

      return {
        ...event,
        confirmedCount: confirmedCount ?? 0,
        destaques,
      };
    }),
  );

  return (
    <div className="space-y-4">
      <PageHeader title="Histórico" description="Todos os rachas já encerrados, com os destaques de cada dia." icon={<History className="h-5 w-5" />} />

      <div className="space-y-2.5">
        {!rows.length && <EmptyState icon={<History className="h-5 w-5" />} title="A história começa no próximo racha" description="Quando um evento for encerrado, os resultados e destaques ficarão guardados aqui." actionHref="/racha" actionLabel="Ver próximos rachas" />}
        {rows.map((e) => {
          const dateObj = new Date(`${e.date}T00:00:00`);
          return (
            <Link
              key={e.id}
              href={`/racha/${e.id}`}
              className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.045] p-3 transition hover:border-fuchsia-300/25 hover:bg-white/[0.07]"
            >
              <div className="flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-white/[0.07]">
                <strong className="text-[18px] font-black leading-none text-white">{dateObj.toLocaleDateString("pt-BR", { day: "2-digit" })}</strong>
                <span className="mt-1 text-[9px] font-black uppercase tracking-wider text-white/50">{dateObj.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-black capitalize text-white">
                  {dateObj.toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "")}
                  <span className="font-bold text-white/50"> · {dateObj.getFullYear()}</span>
                </p>
                <div className="mt-0.5 flex items-center gap-3 text-[11px] font-semibold text-white/50">
                  {e.location && <span className="flex min-w-0 items-center gap-1"><MapPin className="h-3 w-3 shrink-0" /><span className="truncate">{e.location}</span></span>}
                  <span className="flex shrink-0 items-center gap-1"><Users className="h-3 w-3" />{e.confirmedCount}</span>
                </div>
                <p className={`mt-1.5 flex items-center gap-1 truncate text-[11px] font-bold ${e.destaques.length ? "text-amber-300" : "text-white/35"}`}>
                  <Star className="h-3 w-3 shrink-0" />
                  <span className="truncate">{e.destaques.length ? e.destaques.join(", ") : "Destaque não escolhido"}</span>
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-white/30" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
