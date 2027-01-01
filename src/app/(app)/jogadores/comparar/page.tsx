import { Scale, Swords, UsersRound } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { getActiveCommunity } from "@/lib/community";
import { getPlayedMatches } from "@/lib/playedMatches";
import { comparePlayers, type SideStats } from "@/lib/comparePlayers";
import { formatPointsDiff } from "@/lib/pointsDiff";
import { sharedRead } from "@/lib/sharedRead";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";

type Person = { id: string; full_name: string; avatar_url: string | null; avatar_frame: string | null };

const ROWS: { label: string; value: (stats: SideStats) => number | null; show?: (value: number) => string }[] = [
  { label: "Rachas", value: (stats) => stats.rachas },
  { label: "Jogos", value: (stats) => stats.games },
  { label: "Vitórias", value: (stats) => stats.wins },
  { label: "Aproveitamento", value: (stats) => stats.percentage, show: (value) => `${value}%` },
  { label: "Saldo de pontos", value: (stats) => stats.balance, show: formatPointsDiff },
  { label: "Destaques", value: (stats) => stats.mvps },
];

const first = (name: string) => name.trim().split(/\s+/)[0];
const times = (n: number) => `${n} ${n === 1 ? "vez" : "vezes"}`;

/** Comparar dois jogadores: números lado a lado, juntos no time e frente a frente. */
export default async function CompararPage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string }> }) {
  const query = await searchParams;
  const profile = await requireProfile();
  const supabase = await createClient();
  const community = await getActiveCommunity();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, avatar_url, avatar_frame")
    .eq("status", "approved")
    .contains("communities", [community])
    .order("full_name");
  const people = (data ?? []) as Person[];
  const a = people.find((person) => person.id === (query.a ?? profile.id)) ?? null;
  const b = people.find((person) => person.id === query.b) ?? null;
  const ready = a && b && a.id !== b.id;
  // Os jogos são iguais para todo mundo: ficam 1 minuto na memória entre uma comparação e outra.
  const result = ready ? comparePlayers(await sharedRead(`jogos:${community}`, 60_000, () => getPlayedMatches(supabase, community), { complete: (played) => played.present.size > 0 && played.matches.length > 0 }), a.id, b.id) : null;

  const picker = (name: "a" | "b", label: string, value: string) => (
    <label className="min-w-0 flex-1 text-xs font-bold text-white/70">
      {label}
      <select name={name} defaultValue={value} required className="mt-1 h-12 w-full min-w-0 rounded-xl border border-white/15 bg-[#171039] px-3 text-sm font-semibold text-white">
        <option value="">Escolher</option>
        {people.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
      </select>
    </label>
  );

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <PageHeader title="Comparar jogadores" description="Quem ganha mais, juntos e frente a frente." icon={<Scale className="h-5 w-5" />} backHref="/jogadores" backLabel="Jogadores" />

      <form key={`${a?.id}-${b?.id}`} action="/jogadores/comparar" className="space-y-3 rounded-2xl bg-[#2b1763] p-3.5">
        <div className="flex gap-2">
          {picker("a", "Jogador 1", a?.id ?? "")}
          {picker("b", "Jogador 2", b?.id ?? "")}
        </div>
        <button type="submit" className="min-h-11 w-full rounded-xl bg-[#c6f432] px-4 text-sm font-black text-[#1b0b47]">Comparar</button>
      </form>

      {a && b && a.id === b.id && <p className="text-center text-sm text-white/70">Escolha duas pessoas diferentes.</p>}

      {ready && result && (
        <>
          <section className="mz-bloco bg-[#2b1763] p-4 !text-white">
            <div className="grid grid-cols-2 gap-3">
              {[a, b].map((person) => (
                <div key={person.id} className="flex min-w-0 flex-col items-center gap-2 pt-2 text-center">
                  <Avatar src={person.avatar_url} name={person.full_name} size="xl" frame={person.avatar_frame} still />
                  <p className="w-full break-words text-sm font-black leading-tight text-white">{person.full_name}</p>
                </div>
              ))}
            </div>
            <dl className="mt-4 divide-y divide-white/10">
              {ROWS.map((row) => {
                const left = row.value(result.a), right = row.value(result.b);
                const text = (value: number | null) => (value === null ? "0" : row.show ? row.show(value) : String(value));
                const look = (mine: number | null, other: number | null) => ((mine ?? -Infinity) > (other ?? -Infinity) ? "text-[#c6f432]" : "text-white/80");
                return (
                  <div key={row.label} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-2.5 text-center">
                    <dd className={`text-xl font-black tabular-nums ${look(left, right)}`}>{left === null ? "sem jogos" : text(left)}</dd>
                    <dt className="order-none w-28 text-xs font-semibold text-white/65">{row.label}</dt>
                    <dd className={`text-xl font-black tabular-nums ${look(right, left)}`}>{right === null ? "sem jogos" : text(right)}</dd>
                  </div>
                );
              })}
            </dl>
          </section>

          <section className="mz-bloco mz-azul p-4">
            <h2 className="mz-titulo flex items-center gap-1.5 text-2xl"><Swords className="h-5 w-5" /> Frente a frente</h2>
            {result.against.games ? (
              <>
                <p className="mt-2 mz-titulo text-center text-5xl tabular-nums">{result.against.aWins} x {result.against.bWins}</p>
                <p className="mt-1 text-center text-sm font-bold">
                  {result.against.aWins === result.against.bWins
                    ? "Tudo igual"
                    : `${first((result.against.aWins > result.against.bWins ? a : b).full_name)} leva vantagem`}
                  {" em "}{result.against.games} {result.against.games === 1 ? "jogo" : "jogos"}
                </p>
                {result.lastDuel && <p className="mt-1 text-center text-xs font-bold">Último encontro: {result.lastDuel.split("-").reverse().join("/")}</p>}
              </>
            ) : (
              <p className="mt-2 text-sm font-bold">Ainda não se enfrentaram.</p>
            )}
          </section>

          <section className="mz-bloco mz-amarelo p-4">
            <h2 className="mz-titulo flex items-center gap-1.5 text-2xl"><UsersRound className="h-5 w-5" /> No mesmo time</h2>
            <p className="mt-2 text-sm font-bold leading-relaxed">
              {result.together.games
                ? `Jogaram juntos ${times(result.together.games)} e venceram ${result.together.wins} (${Math.round((result.together.wins / result.together.games) * 100)}%).`
                : "Ainda não caíram no mesmo time."}
              {" "}Estiveram no mesmo racha {times(result.sharedRachas)}.
            </p>
          </section>

          <p className="px-2 text-center text-xs leading-relaxed text-white/75">Conta todos os jogos lançados no app, inclusive pré-torneios. Por isso pode ser diferente do ranking.</p>
        </>
      )}
    </div>
  );
}
