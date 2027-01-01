import type { SupabaseClient } from "@supabase/supabase-js";
import type { Community } from "@/lib/community";
import { fetchAll, fetchAllIn } from "@/lib/fetchAll";
import { getPresentProfileIdsByEvent } from "@/lib/presence";
import { sharedRead } from "@/lib/sharedRead";

/**
 * Hall da fama: as maiores marcas da história do VPA e quem é dono delas.
 * Nada é gravado: tudo sai dos rachas e jogos que já existem. Quem empata
 * divide o recorde, e a história de cada um é refeita racha a racha.
 */

export type PersonalRecordId = "vitorias-seguidas" | "rachas-seguidos" | "dupla" | "rachas-sem-perder";
export type TeamRecordId = "set-mais-longo" | "maior-diferenca";
export type HallRecordId = PersonalRecordId | TeamRecordId;

/** Uma marca de uma pessoa ou de uma dupla. */
export type HallMark = { ids: string[]; value: number };
export type HallStep = { how: "marcou" | "tomou" | "igualou" | "aumentou"; holders: string[][]; value: number; date: string };
export type PersonalRecord = {
  id: PersonalRecordId;
  value: number;
  holders: string[][];
  /** Do mais antigo para o mais novo. */
  history: HallStep[];
  /** Quem está mais perto, fora os donos. */
  chasing: HallMark[];
};
export type HallSet = { teams: [string, string]; score: [number, number]; date: string; stage: string | null };
/** Os maiores de todos os tempos, o primeiro é o recorde. */
export type TeamRecord = { id: TeamRecordId; sets: HallSet[] };
export type HallPerson = { name: string; photo: string | null };
export type HallBest = { wins: number; rachas: number; perfect: number; duo: { mate: string; value: number } | null };
/** Quantas vezes cada um venceu quando as duas pessoas se enfrentaram. */
export type HallClassic = { ids: [string, string]; wins: [number, number] };

export type Hall = {
  lastDate: string | null;
  personal: PersonalRecord[];
  team: TeamRecord[];
  classics: HallClassic[];
  founders: { date: string; ids: string[] } | null;
  bests: Map<string, HallBest>;
  people: Map<string, HallPerson>;
};

export type HallRacha = { id: string; date: string; present: string[]; games: HallGame[] };
export type HallGame = {
  winners: string[];
  /** Vazio quando o racha antigo não registrou o time que perdeu. */
  losers: string[];
  teams: [string, string] | null;
  score: [number, number] | null;
  stage: string | null;
};

const PAIR = "|";
const LISTED = 4;
const pairKey = (a: string, b: string) => (a < b ? `${a}${PAIR}${b}` : `${b}${PAIR}${a}`);
const bump = (map: Map<string, number>, key: string) => {
  const value = (map.get(key) ?? 0) + 1;
  map.set(key, value);
  return value;
};

/** Acompanha um recorde racha a racha: melhor marca de cada um, donos e história. */
class Track {
  best = new Map<string, number>();
  history: HallStep[] = [];
  private value = 0;
  private owners = new Set<string>();

  constructor(private valid: (key: string) => boolean, /** Abaixo disto ainda não é recorde: todo mundo empata. */ private from: number) {}

  add(key: string, value: number) {
    if (value > (this.best.get(key) ?? 0)) this.best.set(key, value);
  }

  closeRacha(date: string) {
    let top = 0;
    let owners: string[] = [];
    for (const [key, value] of this.best) {
      if (value < top || !this.valid(key)) continue;
      if (value > top) owners = [];
      top = value;
      owners.push(key);
    }
    if (top < this.from) return;
    const fresh = owners.filter((key) => !this.owners.has(key));
    const last = this.history.at(-1);
    const step = { value: top, date };
    if (top > this.value) {
      const holders = owners.map((key) => key.split(PAIR));
      // O mesmo dono só aumentou a própria marca: continua na mesma linha da história.
      if (last && !fresh.length && owners.length === this.owners.size && last.holders.length === owners.length) this.history[this.history.length - 1] = { ...last, ...step, how: "aumentou" };
      else this.history.push({ how: last ? "tomou" : "marcou", holders, ...step });
    } else if (fresh.length) {
      this.history.push({ how: "igualou", holders: fresh.map((key) => key.split(PAIR)), ...step });
    }
    this.value = top;
    this.owners = new Set(owners);
  }

  /** `current` é a marca que ainda está valendo (sequências); sem ele, vale a melhor de cada um. */
  record(id: PersonalRecordId, current?: Map<string, number>): PersonalRecord | null {
    if (!this.value) return null;
    const chasing = [...(current ?? this.best)]
      .filter(([key, value]) => value >= 2 && value < this.value && this.valid(key))
      .sort((a, b) => b[1] - a[1])
      .slice(0, LISTED)
      .map(([key, value]) => ({ ids: key.split(PAIR), value }));
    return { id, value: this.value, holders: [...this.owners].map((key) => key.split(PAIR)), history: this.history, chasing };
  }
}

/** A conta inteira. Os rachas vêm do mais antigo para o mais novo, com os jogos em ordem. */
export function buildHall(rachas: HallRacha[], people: Map<string, HallPerson>): Hall {
  const valid = (key: string) => key.split(PAIR).every((id) => people.has(id));
  const wins = new Track(valid, 5);
  const presence = new Track(valid, 4);
  const duo = new Track(valid, 5);
  const perfect = new Track(valid, 1);
  const winRun = new Map<string, number>();
  const presenceRun = new Map<string, number>();
  const duoWins = new Map<string, number>();
  const perfectDays = new Map<string, number>();
  const beat = new Map<string, number>();
  const sets: HallSet[] = [];

  for (const racha of rachas) {
    const present = new Set(racha.present);
    for (const id of presenceRun.keys()) if (!present.has(id)) presenceRun.set(id, 0);
    for (const id of present) presence.add(id, bump(presenceRun, id));

    const day = new Map<string, { played: number; lost: number }>();
    for (const game of racha.games) {
      for (let a = 0; a < game.winners.length; a++) {
        for (let b = a + 1; b < game.winners.length; b++) {
          const key = pairKey(game.winners[a], game.winners[b]);
          duo.add(key, bump(duoWins, key));
        }
      }
      // Sem o time que perdeu não dá para saber quem teve a sequência quebrada.
      if (!game.losers.length) continue;
      for (const id of game.winners) wins.add(id, bump(winRun, id));
      for (const id of game.losers) winRun.set(id, 0);
      for (const [side, lost] of [[game.winners, 0], [game.losers, 1]] as const) {
        for (const id of side) {
          const current = day.get(id) ?? { played: 0, lost: 0 };
          day.set(id, { played: current.played + 1, lost: current.lost + lost });
        }
      }
      for (const winner of game.winners) for (const loser of game.losers) bump(beat, `${winner}${PAIR}${loser}`);
      if (game.teams && game.score) sets.push({ teams: game.teams, score: game.score, date: racha.date, stage: game.stage });
    }
    for (const [id, { played, lost }] of day) if (played >= 2 && !lost) perfect.add(id, bump(perfectDays, id));
    for (const track of [wins, presence, duo, perfect]) track.closeRacha(racha.date);
  }

  const classics = new Map<string, HallClassic>();
  for (const key of beat.keys()) {
    const [a, b] = key.split(PAIR);
    if (!valid(key) || classics.has(pairKey(a, b))) continue;
    const score: [number, number] = [beat.get(key) ?? 0, beat.get(`${b}${PAIR}${a}`) ?? 0];
    classics.set(pairKey(a, b), score[0] >= score[1] ? { ids: [a, b], wins: score } : { ids: [b, a], wins: [score[1], score[0]] });
  }
  const games = ({ wins: [a, b] }: HallClassic) => a + b;

  // A ordenação é estável: no empate, vale quem marcou primeiro.
  const longest = [...sets].sort((a, b) => b.score[0] + b.score[1] - a.score[0] - a.score[1]).slice(0, LISTED + 1);
  const widest = [...sets].sort((a, b) => b.score[0] - b.score[1] - a.score[0] + a.score[1]).slice(0, LISTED + 1);

  const bests = new Map<string, HallBest>();
  for (const id of people.keys()) {
    bests.set(id, { wins: wins.best.get(id) ?? 0, rachas: presence.best.get(id) ?? 0, perfect: perfect.best.get(id) ?? 0, duo: null });
  }
  for (const [key, value] of duoWins) {
    if (!valid(key)) continue;
    const [a, b] = key.split(PAIR);
    for (const [me, mate] of [[a, b], [b, a]]) {
      const mine = bests.get(me)!;
      if (value > (mine.duo?.value ?? 0)) mine.duo = { mate, value };
    }
  }

  const first = rachas[0];
  return {
    lastDate: rachas.at(-1)?.date ?? null,
    personal: [
      wins.record("vitorias-seguidas", winRun),
      presence.record("rachas-seguidos", presenceRun),
      duo.record("dupla"),
      perfect.record("rachas-sem-perder"),
    ].filter((record): record is PersonalRecord => record !== null),
    team: sets.length ? [{ id: "set-mais-longo", sets: longest }, { id: "maior-diferenca", sets: widest }] : [],
    classics: [...classics.values()].sort((a, b) => games(b) - games(a)).slice(0, LISTED + 1),
    founders: first ? { date: first.date, ids: first.present.filter((id) => people.has(id)) } : null,
    bests,
    people,
  };
}

type GenerationRow = { teams: { id: string; name: string; team_members: { profile_id: string }[] }[] };
type WinRow = {
  event_id: string; match_id: string | null; team_id: string; loser_team_id: string | null;
  winning_profile_ids: string[] | null; losing_profile_ids: string[] | null;
  winner_score: number | null; loser_score: number | null; recorded_at: string;
};
type MatchRow = { id: string; stage: string; score_a: number | null; score_b: number | null };

async function loadHall(supabase: SupabaseClient, community: Community): Promise<Hall> {
  const { data: events, error } = await supabase
    .from("events")
    .select("id, date")
    .eq("community", community)
    .eq("status", "finished")
    .eq("counts_for_ranking", true)
    .order("date")
    .order("id");
  if (error) throw new Error(error.message);
  const ids = (events ?? []).map((event) => event.id as string);

  const [presentByEvent, generations, wins, matches, profiles] = await Promise.all([
    getPresentProfileIdsByEvent(supabase, ids),
    fetchAllIn<GenerationRow>(ids, (chunk, from, to) =>
      supabase.from("team_generations").select("teams(id, name, team_members(profile_id))").in("event_id", chunk).order("id").range(from, to) as unknown as PromiseLike<{ data: GenerationRow[] | null; error: { message: string } | null }>),
    fetchAllIn<WinRow>(ids, (chunk, from, to) =>
      supabase
        .from("match_wins")
        .select("event_id, match_id, team_id, loser_team_id, winning_profile_ids, losing_profile_ids, winner_score, loser_score, recorded_at")
        .in("event_id", chunk)
        .order("recorded_at")
        .order("id")
        .range(from, to)),
    fetchAllIn<MatchRow>(ids, (chunk, from, to) =>
      supabase.from("tournament_matches").select("id, stage, score_a, score_b").in("event_id", chunk).order("id").range(from, to)),
    // Mesma regra do ranking: quem foi removido por faltas continua dono das suas marcas.
    fetchAll<{ id: string; full_name: string; avatar_url: string | null }>((from, to) =>
      supabase
        .from("profiles")
        .select("id, full_name, avatar_url")
        .or("status.eq.approved,and(status.eq.removed,absence_removed_at.not.is.null)")
        .contains("communities", [community])
        .order("id")
        .range(from, to)),
  ]);
  const failed = generations.error ?? wins.error ?? matches.error ?? profiles.error;
  if (failed) throw new Error(failed.message);

  const teams = new Map((generations.data ?? []).flatMap((row) => row.teams ?? []).map((team) => [team.id, team]));
  const matchById = new Map((matches.data ?? []).map((match) => [match.id, match]));
  const members = (teamId: string) => (teams.get(teamId)?.team_members ?? []).map((member) => member.profile_id);
  const gamesByEvent = new Map<string, HallGame[]>();
  for (const win of wins.data ?? []) {
    // Nos torneios o placar fica no jogo; nos rachas comuns, na própria vitória.
    const match = win.match_id ? matchById.get(win.match_id) : undefined;
    const scores = win.winner_score !== null && win.loser_score !== null ? [win.winner_score, win.loser_score] : match ? [match.score_a, match.score_b] : [];
    const [high, low] = [...scores].sort((a, b) => (b ?? 0) - (a ?? 0));
    const names = [teams.get(win.team_id)?.name, win.loser_team_id ? teams.get(win.loser_team_id)?.name : undefined];
    const list = gamesByEvent.get(win.event_id) ?? [];
    list.push({
      winners: win.winning_profile_ids?.length ? win.winning_profile_ids : members(win.team_id),
      losers: !win.loser_team_id ? [] : win.losing_profile_ids?.length ? win.losing_profile_ids : members(win.loser_team_id),
      teams: names[0] && names[1] ? [names[0], names[1]] : null,
      score: high != null && low != null && high > low ? [high, low] : null,
      stage: match?.stage ?? null,
    });
    gamesByEvent.set(win.event_id, list);
  }

  return buildHall(
    (events ?? []).map((event) => ({
      id: event.id as string,
      date: event.date as string,
      present: [...(presentByEvent.get(event.id as string) ?? [])],
      games: gamesByEvent.get(event.id as string) ?? [],
    })),
    new Map((profiles.data ?? []).map((person) => [person.id, { name: person.full_name, photo: person.avatar_url }])),
  );
}

/**
 * Igual para todo mundo e só muda quando sai resultado (quem grava chama
 * expireSharedRanking): por isso pode ficar guardado por meia hora.
 */
export const sharedHall = (supabase: SupabaseClient, community: Community) =>
  sharedRead(`hall:${community}`, 60_000, () => loadHall(supabase, community), {
    keepMs: 30 * 60_000,
    complete: (hall) => hall.personal.length >= 3 && hall.people.size > 0,
  });

export const HALL_PATH = "/hall-da-fama";

/** Como cada recorde aparece escrito. */
export const RECORD_TEXT: Record<HallRecordId, { title: string; unit: string; rule: string }> = {
  "vitorias-seguidas": { title: "Vitórias seguidas", unit: "vitórias seguidas", rule: "Jogos vencidos em sequência, mesmo em rachas diferentes. Faltar não quebra, perder quebra." },
  "rachas-seguidos": { title: "Rachas seguidos", unit: "rachas seguidos", rule: "Rachas jogados sem faltar nenhum." },
  dupla: { title: "Vitórias em dupla", unit: "vitórias em dupla", rule: "Jogos vencidos pelas duas pessoas no mesmo time." },
  "rachas-sem-perder": { title: "Rachas sem perder", unit: "rachas sem perder", rule: "Rachas em que a pessoa venceu todos os jogos, com pelo menos dois jogos no dia." },
  "set-mais-longo": { title: "O set mais longo", unit: "o set mais longo", rule: "O set com mais pontos somados." },
  "maior-diferenca": { title: "Maior diferença", unit: "pontos de diferença", rule: "O set vencido com mais pontos de vantagem." },
};

export function hallName(hall: Hall, id: string) {
  const parts = (hall.people.get(id)?.name ?? "").trim().split(/\s+/);
  return parts.length > 2 ? `${parts[0]} ${parts.at(-1)}` : parts.join(" ");
}

export const joinNames = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} e ${names.at(-1)}` : names[0] ?? "");

/** Nomes dos donos; quando é muita gente, os dois primeiros e o resto em número. */
export function holderNames(hall: Hall, holders: string[][]) {
  const names = holders.map((ids) => joinNames(ids.map((id) => hallName(hall, id))));
  if (holders[0]?.length > 1) return names.length > 1 ? `${names[0]} e mais ${names.length - 1} ${names.length === 2 ? "dupla" : "duplas"}` : names[0];
  return names.length > 3 ? `${names.slice(0, 2).join(", ")} e mais ${names.length - 2}` : joinNames(names);
}

export const hallDate = (date: string) => date.split("-").reverse().join("/");

export type HallNews = { id: HallRecordId; how: "tomou" | "igualou"; value: string; unit: string; holders: string[][]; teams: string[]; before: string };

const NEWS_DAYS = 7;

/** Recordes que caíram (ou foram igualados) no último racha, por uma semana. */
export function hallNews(hall: Hall, today: string): HallNews[] {
  const { lastDate } = hall;
  if (!lastDate || (Date.parse(today) - Date.parse(lastDate)) / 86_400_000 >= NEWS_DAYS) return [];
  const news: HallNews[] = [];
  for (const record of hall.personal) {
    const step = record.history.at(-1);
    const previous = record.history.slice(0, -1);
    if (!step || step.date !== lastDate || step.how === "marcou" || step.how === "aumentou" || !previous.length) continue;
    const old = previous.at(-1)!;
    // Donos de antes: quem marcou aquele valor e quem igualou depois.
    const owners = previous.filter((item) => item.value === old.value).flatMap((item) => item.holders);
    news.push({
      id: record.id,
      how: step.how,
      value: String(step.value),
      unit: RECORD_TEXT[record.id].unit,
      holders: step.holders,
      teams: [],
      before: step.how === "igualou" ? `Agora divide com ${holderNames(hall, owners)}` : `Antes: ${old.value}, de ${holderNames(hall, owners)}`,
    });
  }
  for (const record of hall.team) {
    const [top, second] = record.sets;
    if (top?.date !== lastDate || !second) continue;
    const text = (set: HallSet) => set.score.join(" x ");
    news.push({ id: record.id, how: "tomou", value: text(top), unit: RECORD_TEXT[record.id].title.toLowerCase(), holders: [], teams: record.id === "maior-diferenca" ? [top.teams[0]] : top.teams, before: `Antes: ${text(second)}` });
  }
  return news;
}

/** Recordes que a pessoa tem e o que falta para os outros. */
export function myHall(hall: Hall, me: string) {
  const owned = hall.personal.flatMap((record) => {
    const mine = record.holders.find((ids) => ids.includes(me));
    return mine ? [{ id: record.id, value: record.value, mates: mine.filter((id) => id !== me), others: record.holders.filter((ids) => !ids.includes(me)) }] : [];
  });
  const best = hall.bests.get(me);
  const mine: Record<PersonalRecordId, number> = {
    "vitorias-seguidas": best?.wins ?? 0,
    "rachas-seguidos": best?.rachas ?? 0,
    dupla: best?.duo?.value ?? 0,
    "rachas-sem-perder": best?.perfect ?? 0,
  };
  const goals = hall.personal
    .filter((record) => !owned.some((item) => item.id === record.id))
    .map((record) => ({ id: record.id, mine: mine[record.id], value: record.value, mate: record.id === "dupla" ? best?.duo?.mate ?? null : null }))
    .sort((a, b) => b.mine / b.value - a.mine / a.value);
  const classic = hall.classics[0]?.ids.includes(me) ? hall.classics[0] : null;
  return { owned, goals, classic, founder: hall.founders?.ids.includes(me) ?? false };
}
