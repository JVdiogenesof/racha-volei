import Link from "@/components/AppLink";
import { CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getActiveCommunity } from "@/lib/community";
import { getMonthRecap, monthName, resolveRecapMonth } from "@/lib/monthRecap";
import { formatPointsDiff } from "@/lib/pointsDiff";
import { todayStringInFortaleza } from "@/lib/today";
import { NeonCard } from "@/components/NeonCard";
import { PageHeader } from "@/components/PageHeader";
import { ShareArtButton } from "@/components/ShareArtButton";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Retrospectiva do mês de quem está vendo, com arte para postar. */
export default async function RetrospectivaDoMesPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const profile = await requireProfile();
  const { monthKey, previous, next } = resolveRecapMonth(m, todayStringInFortaleza());
  const recap = await getMonthRecap(await createClient(), await getActiveCommunity(), profile.id, monthKey);
  const name = monthName(monthKey);
  const arrow = "grid h-11 w-11 place-items-center rounded-xl border border-white/15 bg-white/5 text-white";

  const lines: [string, string, string][] = [];
  if (recap.partner) lines.push(["Parceria do mês", recap.partner.name, `${count(recap.partner.wins, "vitória", "vitórias")} em ${count(recap.partner.games, "jogo", "jogos")} juntos`]);
  if (recap.rival) lines.push(["Quem você mais enfrentou", recap.rival.name, `Você venceu ${recap.rival.wins} de ${recap.rival.games}`]);
  if (recap.mvps) lines.push(["Destaque do racha", count(recap.mvps, "vez", "vezes"), "Você brilhou em quadra"]);
  if (recap.coins) lines.push(["Moedas VPA ganhas", String(recap.coins), "Durante o mês"]);

  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <PageHeader eyebrow="Retrospectiva" title={`Seu ${name} de ${monthKey.slice(0, 4)}`} icon={<CalendarRange className="h-5 w-5" />}
        aside={
          <nav aria-label="Trocar de mês" className="flex shrink-0 gap-2">
            {previous && <Link href={`/retrospectiva/mes?m=${previous}`} aria-label={`Ver ${monthName(previous)}`} className={arrow}><ChevronLeft className="h-5 w-5" /></Link>}
            {next && <Link href={`/retrospectiva/mes?m=${next}`} aria-label={`Ver ${monthName(next)}`} className={arrow}><ChevronRight className="h-5 w-5" /></Link>}
          </nav>
        }
      />

      {recap.rachas === 0 ? (
        <NeonCard solid innerClassName="p-5 text-center">
          <p className="text-base font-black text-white">Você não jogou em {name}.</p>
          <p className="mt-1 text-sm text-white/70">{recap.totalRachas ? `O VPA teve ${count(recap.totalRachas, "racha", "rachas")} no mês. Bora no próximo?` : "Não teve racha nesse mês."}</p>
        </NeonCard>
      ) : (
        <>
          <NeonCard innerClassName="p-4">
            <div className="relative z-10">
              <p className="text-sm font-bold text-white/85">Você jogou {recap.rachas} de {count(recap.totalRachas, "racha", "rachas")} do mês</p>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                {[["Jogos", recap.games], ["Vitórias", recap.wins], ["Derrotas", recap.losses]].map(([label, value]) => (
                  <div key={label} className="flex flex-col-reverse rounded-xl bg-black/25 px-2 py-3">
                    <dt className="text-xs font-semibold text-white/75">{label}</dt>
                    <dd className="text-3xl font-black tabular-nums text-white">{value}</dd>
                  </div>
                ))}
              </dl>
              {recap.percentage !== null && (
                <p className="mt-3 text-sm text-white/85">
                  Aproveitamento de <b>{recap.percentage}%</b> e saldo de <b>{formatPointsDiff(recap.balance)}</b> pontos.
                </p>
              )}
            </div>
          </NeonCard>
          {lines.length > 0 && (
            <NeonCard solid innerClassName="divide-y divide-white/10 px-4">
              {lines.map(([label, value, detail]) => (
                <div key={label} className="py-3">
                  <p className="text-xs font-semibold text-white/65">{label}</p>
                  <p className="text-lg font-black leading-tight text-white">{value}</p>
                  <p className="text-xs text-white/65">{detail}</p>
                </div>
              ))}
            </NeonCard>
          )}
          <ShareArtButton url={`/retrospectiva/mes/imagem?m=${monthKey}`} filename={`meu-${monthKey}-vpa.png`} title={`Meu ${name} no VPA`} text={`Meu ${name} no Vôlei Por Amor 🏐💜`} />
        </>
      )}
    </div>
  );
}
