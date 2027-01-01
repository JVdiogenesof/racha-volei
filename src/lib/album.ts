import type { SupabaseClient } from "@supabase/supabase-js";
import type { Community } from "@/lib/community";
import { fetchAllIn } from "@/lib/fetchAll";
import { RANKING_KEEP_MS } from "@/lib/sharedRanking";
import { sharedRead } from "@/lib/sharedRead";

/**
 * Álbum de figurinhas: cada pessoa que já jogou no seu time vira uma figurinha.
 * Nada é gravado além de "até qual racha a pessoa já abriu o pacotinho": o
 * resto sai dos times e dos jogos que já existem.
 */

/** Um racha encerrado, só com o que o álbum usa. */
export type AlbumRacha = {
  id: string;
  date: string;
  /** Times da última geração. */
  teams: string[][];
  mvps: string[];
  /** Cada jogo: quem venceu e quem perdeu. */
  games: [string[], string[]][];
};

export type MateStats = {
  /** Rachas no mesmo time. */
  rachas: number;
  /** Partidas vencidas juntos. */
  wins: number;
  /** Rachas em que a pessoa foi Destaque jogando no seu time. */
  shines: number;
  lastDate: string;
};

export type PackItem = { id: string; kind: "nova" | "brilhante" | "repetida" };

type TeamRow = { id: string; team_members: { profile_id: string }[] };
type GenerationRow = { event_id: string; teams: TeamRow[] };
type WinRow = { event_id: string; team_id: string; loser_team_id: string | null; winning_profile_ids: string[] | null; losing_profile_ids: string[] | null };

async function loadAlbumRachas(supabase: SupabaseClient, community: Community): Promise<AlbumRacha[]> {
  const { data: events, error } = await supabase
    .from("events")
    .select("id, date, mvp_profile_id, mvp_profile_id_2")
    .eq("community", community)
    .eq("status", "finished")
    .order("date")
    .order("id");
  if (error) throw new Error(error.message);
  const ids = (events ?? []).map((event) => event.id as string);
  const [generations, wins] = await Promise.all([
    fetchAllIn<GenerationRow>(ids, (chunk, from, to) =>
      supabase
        .from("team_generations")
        .select("event_id, teams(id, team_members(profile_id))")
        .in("event_id", chunk)
        .order("generated_at", { ascending: false })
        .order("id")
        .range(from, to) as unknown as PromiseLike<{ data: GenerationRow[] | null; error: { message: string } | null }>),
    fetchAllIn<WinRow>(ids, (chunk, from, to) =>
      supabase
        .from("match_wins")
        .select("event_id, team_id, loser_team_id, winning_profile_ids, losing_profile_ids")
        .in("event_id", chunk)
        .order("id")
        .range(from, to)),
  ]);
  const failed = generations.error ?? wins.error;
  if (failed) throw new Error(failed.message);

  const membersByTeam = new Map<string, string[]>();
  const latest = new Map<string, TeamRow[]>();
  for (const generation of generations.data ?? []) {
    for (const team of generation.teams ?? []) membersByTeam.set(team.id, (team.team_members ?? []).map((member) => member.profile_id));
    // Times refeitos substituem os anteriores, como no resto do site.
    if (!latest.has(generation.event_id)) latest.set(generation.event_id, generation.teams ?? []);
  }
  const gamesByEvent = new Map<string, [string[], string[]][]>();
  for (const win of wins.data ?? []) {
    const winners = win.winning_profile_ids?.length ? win.winning_profile_ids : membersByTeam.get(win.team_id) ?? [];
    const losers = win.losing_profile_ids?.length ? win.losing_profile_ids : win.loser_team_id ? membersByTeam.get(win.loser_team_id) ?? [] : [];
    const games = gamesByEvent.get(win.event_id) ?? [];
    games.push([winners, losers]);
    gamesByEvent.set(win.event_id, games);
  }
  return (events ?? []).map((event) => ({
    id: event.id as string,
    date: event.date as string,
    teams: (latest.get(event.id as string) ?? []).map((team) => membersByTeam.get(team.id) ?? []),
    mvps: [event.mvp_profile_id, event.mvp_profile_id_2].filter((id): id is string => Boolean(id)),
    games: gamesByEvent.get(event.id as string) ?? [],
  }));
}

/** A leitura é a mesma para todo mundo: vai ao banco uma vez a cada 5 minutos, não uma por pessoa. */
export const sharedAlbumRachas = (supabase: SupabaseClient, community: Community) =>
  sharedRead(`album:${community}`, 60_000, () => loadAlbumRachas(supabase, community), {
    keepMs: RANKING_KEEP_MS,
    complete: (rachas) => rachas.length > 0,
  });

/** Quem jogou no time da pessoa neste racha (pelo time sorteado ou por ter jogado do mesmo lado). */
export function matesInRacha(racha: AlbumRacha, me: string): Set<string> {
  const mates = new Set<string>();
  for (const side of [...racha.teams, ...racha.games.flat()]) {
    if (side.includes(me)) for (const id of side) if (id !== me) mates.add(id);
  }
  return mates;
}

export function albumFor(rachas: AlbumRacha[], me: string): Map<string, MateStats> {
  const album = new Map<string, MateStats>();
  for (const racha of rachas) {
    for (const id of matesInRacha(racha, me)) {
      const stats = album.get(id) ?? { rachas: 0, wins: 0, shines: 0, lastDate: racha.date };
      stats.rachas += 1;
      stats.wins += racha.games.filter(([winners]) => winners.includes(me) && winners.includes(id)).length;
      if (racha.mvps.includes(id)) stats.shines += 1;
      if (racha.date > stats.lastDate) stats.lastDate = racha.date;
      album.set(id, stats);
    }
  }
  return album;
}

/**
 * Marca de "já abri até aqui", guardada em profiles.seen_unlocks numa chave só:
 * "album:AAAA-MM-DD:ids do dia". Os ids resolvem dois rachas na mesma data.
 */
export const ALBUM_KEY = "album:";
const shortId = (id: string) => id.slice(0, 8);

function isOpened(racha: AlbumRacha, mark: string | null) {
  if (!mark) return false;
  const [, date, ids = ""] = mark.split(":");
  return racha.date < date || (racha.date === date && ids.split(",").includes(shortId(racha.id)));
}

export const albumMark = (seenUnlocks: string[]) => seenUnlocks.find((key) => key.startsWith(ALBUM_KEY)) ?? null;

const played = (racha: AlbumRacha, me: string) => matesInRacha(racha, me).size > 0;

/** Rachas da pessoa que ainda têm pacotinho fechado. */
export function unopenedRachas(rachas: AlbumRacha[], me: string, mark: string | null) {
  return rachas.filter((racha) => !isOpened(racha, mark) && played(racha, me));
}

/** A marca depois de abrir tudo (null se a pessoa ainda não jogou com ninguém). */
export function nextAlbumMark(rachas: AlbumRacha[], me: string): string | null {
  const mine = rachas.filter((racha) => played(racha, me));
  const last = mine.at(-1)?.date;
  return last ? `${ALBUM_KEY}${last}:${mine.filter((racha) => racha.date === last).map((racha) => shortId(racha.id)).join(",")}` : null;
}

/** O que vem no pacotinho: novas primeiro, depois as que viraram brilhantes e as repetidas. */
export function packFor(rachas: AlbumRacha[], me: string, mark: string | null): PackItem[] {
  const unopened = new Set(unopenedRachas(rachas, me, mark).map((racha) => racha.id));
  if (!unopened.size) return [];
  const before = albumFor(rachas.filter((racha) => !unopened.has(racha.id)), me);
  const inPack = albumFor(rachas.filter((racha) => unopened.has(racha.id)), me);
  const order: PackItem["kind"][] = ["nova", "brilhante", "repetida"];
  return [...inPack]
    .map(([id, stats]): PackItem => {
      const old = before.get(id);
      return { id, kind: !old ? "nova" : stats.shines && !old.shines ? "brilhante" : "repetida" };
    })
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}
