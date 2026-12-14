import { ChevronRight, Clock, MapPin, Trophy } from "lucide-react";
import Link from "@/components/AppLink";
import { Avatar } from "@/components/Avatar";
import { createClient } from "@/lib/supabase/server";
import { rachaDayParts } from "@/lib/rachaDates";
import { paymentDeadlineLabel, paymentDeadlinePassed, paymentDueAt } from "@/lib/inviteRacha";

export type ClassifiedRacha = {
  id: string;
  date: string;
  time: string | null;
  location: string | null;
  price_per_player: string | number | null;
  max_players: number | null;
  payment_deadline: string | null;
};

type Row = {
  profile_id: string;
  status: string;
  uses_setter_spot: boolean;
  confirmed_at: string | null;
  unpaid_removed_at: string | null;
  profiles: { full_name: string; avatar_url: string | null } | null;
};

/** Destaque da tela de início para o racha fechado dos classificados do ranking. */
export async function ClassifiedRachaCard({ event, viewerId }: { event: ClassifiedRacha; viewerId: string }) {
  const supabase = await createClient();
  const [{ data: rows }, { data: payment }] = await Promise.all([
    supabase
      .from("attendance")
      .select("profile_id, status, uses_setter_spot, confirmed_at, unpaid_removed_at, profiles(full_name, avatar_url)")
      .eq("event_id", event.id)
      .order("confirmed_at", { ascending: true }),
    supabase.from("payments").select("paid").eq("event_id", event.id).eq("profile_id", viewerId).maybeSingle(),
  ]);
  const list = (rows ?? []) as unknown as Row[];
  const classified = list.filter((row) => row.status === "confirmed");
  const reserves = list.filter((row) => row.status === "interested");
  const mine = list.find((row) => row.profile_id === viewerId);
  const lostSpot = mine?.status === "declined" && Boolean(mine.unpaid_removed_at);
  const reservePosition = reserves.findIndex((row) => row.profile_id === viewerId) + 1;
  const mustPay = mine?.status === "confirmed" && !payment?.paid && Number(event.price_per_player) > 0;
  const day = rachaDayParts(event.date);
  const url = `/racha/${event.id}/confirmar`;
  const price = event.price_per_player ? Number(event.price_per_player).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : null;
  const deadline = event.payment_deadline && mine?.status === "confirmed" ? paymentDueAt(event.payment_deadline, mine.confirmed_at, event.date) : null;
  const late = deadline ? paymentDeadlinePassed(deadline) : false;

  const myLine =
    mine?.status === "confirmed"
      ? mustPay ? "Você está classificado(a)! Falta pagar a sua vaga." : "Você está classificado(a) e com a vaga paga."
      : lostSpot
        ? "Sua vaga passou para a reserva: o pagamento não entrou no prazo."
      : mine?.status === "interested"
        ? `Você é o ${reservePosition}º da reserva. Se abrir vaga, a gente chama.`
        : "Lista fechada: só os classificados do ranking e a reserva.";

  return (
    <section className="copa-frame theme-gold rounded-3xl" aria-label={`Pré-torneio dos classificados, ${day.dayMonthLong}`}>
      <div className="copa-hero theme-gold copa-shine rounded-[22px]">
        <span aria-hidden className="copa-orb -left-10 -top-12 h-40 w-40 bg-amber-300" />
        <span aria-hidden className="copa-orb copa-orb-slow -bottom-16 -right-10 h-44 w-44 bg-violet-500" />
        <div className="relative z-10 space-y-3 p-4">
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-black uppercase tracking-[0.14em] text-amber-950">
              <Trophy className="h-3.5 w-3.5" strokeWidth={2.75} />
              Só os melhores do ranking
            </span>
            <p className="copa-title mt-2 text-[34px] font-black uppercase leading-none">Pré-torneio</p>
            <p className="mt-1 text-xl font-black uppercase text-amber-200">{day.weekdayLong} · {day.day} {day.monthShort}</p>
            <p className="mt-1.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[13px] font-bold text-white">
              {event.time && (
                <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" strokeWidth={2.5} />{event.time.slice(0, 5)}</span>
              )}
              {event.location && (
                <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" strokeWidth={2.5} />{event.location}</span>
              )}
              {price && <span>{price}</span>}
            </p>
          </div>

          <ul className="grid grid-cols-6 gap-x-1 gap-y-2 rounded-2xl bg-black/25 p-2.5 sm:grid-cols-8">
            {classified.map((row) => {
              const name = row.profiles?.full_name ?? "Atleta";
              return (
                <li key={row.profile_id} className="flex min-w-0 flex-col items-center gap-1">
                  <Avatar src={row.profiles?.avatar_url} name={name} size="md" ring={row.profile_id === viewerId ? "ring-emerald-300" : row.uses_setter_spot ? "ring-amber-300" : undefined} />
                  <span className="w-full truncate text-center text-[9px] font-bold text-white/85">{name.split(" ")[0]}</span>
                </li>
              );
            })}
          </ul>
          <p className="text-center text-[11px] text-white/60">
            {classified.length}{event.max_players ? ` de ${event.max_players}` : ""} classificados · anel dourado: levantadores
          </p>

          <p className="rounded-xl bg-black/25 px-3 py-2.5 text-center text-sm font-black text-white">{myLine}</p>
          {mustPay && deadline && (
            <p className="rounded-xl border border-amber-300/30 bg-amber-400/15 px-3 py-2 text-center text-sm font-bold text-amber-100">
              {late ? "O prazo encerrou: pague agora, a vaga está passando para a reserva." : `Pague até ${paymentDeadlineLabel(deadline)}, senão a vaga passa para a reserva.`}
            </p>
          )}

          <div className={`grid gap-2 ${mustPay ? "grid-cols-[1fr_auto]" : ""}`}>
            {mustPay && (
              <Link href={`${url}?pagar=1`} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-emerald-500 px-3 text-base font-black text-white hover:bg-emerald-400">
                Pagar minha vaga
              </Link>
            )}
            <Link href={url} className="inline-flex min-h-12 items-center justify-center gap-1 rounded-xl bg-white/15 px-4 text-sm font-bold text-white hover:bg-white/20">
              Ver a lista
              <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
            </Link>
          </div>

          {reserves.length > 0 && (
            <details className="group rounded-xl bg-black/20">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center px-3 text-sm font-bold text-white/80 [&::-webkit-details-marker]:hidden">
                Reserva ({reserves.length})
              </summary>
              <ol className="space-y-1.5 border-t border-white/10 p-3">
                {reserves.map((row, index) => (
                  <li key={row.profile_id} className={`flex items-center gap-2 text-sm ${row.profile_id === viewerId ? "font-black text-amber-200" : "text-white/80"}`}>
                    <span className="w-5 shrink-0 text-right text-xs text-white/45">{index + 1}</span>
                    <Avatar src={row.profiles?.avatar_url} name={row.profiles?.full_name ?? "Atleta"} size="sm" />
                    <span className="min-w-0 truncate">{row.profiles?.full_name ?? "Atleta"}</span>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>
      </div>
    </section>
  );
}
