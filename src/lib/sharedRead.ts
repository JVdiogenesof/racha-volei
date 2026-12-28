import { unstable_cache, updateTag } from "next/cache";
import { decodeShared, encodeShared } from "@/lib/sharedCodec";

/**
 * Leituras iguais para todo mundo (ranking, estatísticas do VPA), reaproveitadas
 * por alguns segundos entre pessoas diferentes. Quando muita gente abre o app
 * junto, a conta vai ao banco uma vez em vez de uma por pessoa.
 *
 * Só serve para dados que não dependem de quem está vendo: nunca guardar aqui
 * saldo, pagamento ou presença de uma pessoa. Quem recebe não pode alterar o
 * resultado.
 *
 * São duas camadas: a memória do servidor (some quando ele dorme) e o cache da
 * Vercel (`keepMs`), que continua valendo depois. Quando sai um resultado, quem
 * gravou chama expireSharedRanking() e a próxima tela refaz a conta.
 */
type Entry = { value?: unknown; readAt: number; loading?: Promise<unknown>; startedAt: number };

const entries = new Map<string, Entry>();
const MAX_ENTRIES = 50;
/** Leitura em andamento há mais que isso não é esperada por mais ninguém (pode ter ficado presa). */
const JOIN_WINDOW_MS = 8_000;
const RANKING_TAG = "ranking-compartilhado";

/** Leitura que veio pela metade: serve para esta tela, mas não pode ficar guardada. */
class IncompleteRead extends Error {
  constructor(readonly value: unknown) {
    super("leitura incompleta");
  }
}

/** Chamar (só em server action) depois de gravar algo que muda ranking, presença ou estatística. */
export function expireSharedRanking() {
  entries.clear();
  updateTag(RANKING_TAG);
}

async function readKept<T>(key: string, keepMs: number, load: () => Promise<T>, complete: (value: T) => boolean): Promise<T> {
  // O horário entra na chave: passou o prazo, a conta é refeita na hora, em vez
  // de mostrar uma tabela velha para a primeira pessoa que abrir.
  const slot = Math.floor(Date.now() / keepMs);
  const read = unstable_cache(
    async () => {
      const value = await load();
      if (!complete(value)) throw new IncompleteRead(value);
      return encodeShared(value);
    },
    ["shared-read", key, String(slot)],
    { tags: [RANKING_TAG], revalidate: Math.ceil(keepMs / 1000) * 2 },
  );
  try {
    return decodeShared<T>(await read());
  } catch (error) {
    if (error instanceof IncompleteRead) return error.value as T;
    throw error;
  }
}

export async function sharedRead<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
  {
    fresh = false,
    complete = () => true,
    keepMs,
  }: {
    /** A organização sempre lê do banco: o que ela acabou de mudar aparece na hora. */
    fresh?: boolean;
    /** Só guarda leitura completa: uma falha no meio não pode valer para todo mundo. */
    complete?: (value: T) => boolean;
    /** Por quanto tempo vale no cache da Vercel, entre servidores diferentes. */
    keepMs?: number;
  } = {},
): Promise<T> {
  const now = Date.now();
  const current = entries.get(key);
  if (!fresh && current) {
    if (current.readAt && now - current.readAt < ttlMs) return current.value as T;
    if (current.loading && now - current.startedAt < JOIN_WINDOW_MS) return current.loading as Promise<T>;
  }

  const loading = keepMs && !fresh ? readKept(key, keepMs, load, complete) : load();
  const entry: Entry = { value: current?.value, readAt: current?.readAt ?? 0, loading, startedAt: now };
  entries.delete(key);
  entries.set(key, entry);
  if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value!);
  try {
    const value = await loading;
    if (complete(value)) {
      entry.value = value;
      // Conta a partir do início da leitura: o dado é desse instante.
      entry.readAt = now;
    }
    return value;
  } finally {
    entry.loading = undefined;
  }
}
