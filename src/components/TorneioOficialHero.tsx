import { Award, CalendarDays, Crown, Gauge, Shirt, Trophy, Volleyball } from "lucide-react";

/** Capa animada do Torneio oficial: mesma linguagem da Copa VPA, em dourado + roxo. */
export function TorneioOficialHero({
  eyebrow,
  whenLabel,
  whenDetail,
  guaranteedCount,
  indexSlots,
  indexOnlyCount,
}: {
  eyebrow: string;
  whenLabel: string;
  whenDetail: string;
  /** Vagas já garantidas pelo pré-torneio ou pela organização. */
  guaranteedCount: number;
  /** Vagas que vêm do Índice VPA (zona de classificação). */
  indexSlots: number;
  /** Quem está na zona do Índice sem já ter vaga garantida. */
  indexOnlyCount: number;
}) {
  const total = guaranteedCount + indexOnlyCount;

  return (
    <header className="mz-bloco mz-amarelo p-5 sm:p-7">
      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#1b0b47] px-3 py-1.5 text-[11px] font-black uppercase tracking-[0.12em] text-[#ffd23f]">
        <Volleyball className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
        {eyebrow}
      </span>
      <Trophy aria-hidden className="pointer-events-none absolute -right-5 top-10 h-36 w-36 rotate-12 opacity-15" strokeWidth={1.5} />
      <h1 className="mz-titulo relative mt-3 text-[3.5rem] sm:text-8xl">
        Torneio
        <br />
        Oficial VPA
      </h1>
      <p className="relative mt-2 max-w-md text-sm font-bold leading-relaxed">
        A vaga vem de dois jeitos: vencendo um pré-torneio ou terminando na zona de classificação do Índice VPA.
      </p>

      <div className="relative mt-4 grid grid-cols-3 gap-2">
        <Stat icon={CalendarDays} label="Quando" value={whenLabel} detail={whenDetail} />
        <Stat icon={Award} label="Campeões" value={`${guaranteedCount}`} detail="garantidos" />
        <Stat icon={Gauge} label="Ranking" value={`${indexSlots}`} detail="vagas extras" />
      </div>

      <div className="relative mt-3 rounded-2xl bg-[#1b0b47] p-3 text-white">
        <div className="flex items-end justify-between gap-2">
          <p className="text-[11px] font-black uppercase tracking-wider text-white/70">Classificados hoje</p>
          <p className="font-anton text-3xl leading-none">
            {total}
            <span className="ml-1 font-sans text-xs font-bold text-white/60">jogadores</span>
          </p>
        </div>
        <div className="mt-2.5 grid grid-cols-12 gap-1.5" aria-hidden>
          {Array.from({ length: total }, (_, index) => (
            <span key={index} className={`h-3 rounded-sm ${index < guaranteedCount ? "bg-[#ffd23f]" : "bg-[#8b63ff]"}`} />
          ))}
        </div>
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-bold text-white/80">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#ffd23f]" /> Pré-torneio</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#8b63ff]" /> Índice VPA (provisório)</span>
        </div>
      </div>

      <div className="relative mt-3 flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#1b0b47] px-3 py-1 text-xs font-black">
          <Shirt className="h-3.5 w-3.5" strokeWidth={2.5} /> Uniforme oficial obrigatório
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#1b0b47] px-3 py-1 text-xs font-black">
          <Crown className="h-3.5 w-3.5" strokeWidth={2.5} /> O maior título do VPA
        </span>
      </div>
    </header>
  );
}

function Stat({ icon: Icon, label, value, detail }: { icon: typeof Trophy; label: string; value: string; detail?: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-[#fff] px-2.5 py-2 sm:px-3">
      <p className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wider opacity-70 sm:text-[10px]">
        <Icon className="h-3 w-3 shrink-0" strokeWidth={2.75} /> {label}
      </p>
      <p className="mt-1 break-words font-anton text-2xl uppercase leading-none sm:text-3xl">{value}</p>
      {detail && <p className="mt-1 break-words text-[10px] font-bold opacity-70 sm:text-[11px]">{detail}</p>}
    </div>
  );
}
