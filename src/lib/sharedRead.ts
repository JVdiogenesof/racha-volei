/**
 * Leituras iguais para todo mundo (ranking, estatísticas do VPA), reaproveitadas
 * por alguns segundos entre pessoas diferentes. Quando muita gente abre o app
 * junto, a conta vai ao banco uma vez em vez de uma por pessoa.
 *
 * Só serve para dados que não dependem de quem está vendo: nunca guardar aqui
 * saldo, pagamento ou presença de uma pessoa. Quem recebe não pode alterar o
 * resultado.
 */
type Entry = { value?: unknown; readAt: number; loading?: Promise<unknown>; startedAt: number };

const entries = new Map<string, Entry>();
const MAX_ENTRIES = 50;
/** Leitura em andamento há mais que isso não é esperada por mais ninguém (pode ter ficado presa). */
const JOIN_WINDOW_MS = 8_000;

export async function sharedRead<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
  {
    fresh = false,
    complete = () => true,
  }: {
    /** A organização sempre lê do banco: o que ela acabou de mudar aparece na hora. */
    fresh?: boolean;
    /** Só guarda leitura completa: uma falha no meio não pode valer para todo mundo. */
    complete?: (value: T) => boolean;
  } = {},
): Promise<T> {
  const now = Date.now();
  const current = entries.get(key);
  if (!fresh && current) {
    if (current.readAt && now - current.readAt < ttlMs) return current.value as T;
    if (current.loading && now - current.startedAt < JOIN_WINDOW_MS) return current.loading as Promise<T>;
  }

  const loading = load();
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
