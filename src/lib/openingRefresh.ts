/**
 * Recarrega a tela quando algo abre na hora marcada (Lote 2).
 * A abertura das inscrições não passa por aqui: ver OpensAtGate.
 * - Vários avisos na mesma tela pedem a mesma recarga: só a primeira vale.
 * - Cada aparelho recarrega com uma diferença de até 2,5 s, para não chegarem
 *   todos no mesmo instante.
 * - Se o aviso continuar na tela (relógio do aparelho adiantado), tenta mais uma vez.
 */
const SPREAD_MS = 2_500;
const SAME_REFRESH_MS = 2_000;
const RETRY_MS = 5_000;
/** setTimeout não aceita atrasos acima de ~24 dias. */
const MAX_DELAY_MS = 2_000_000_000;

const lastRefresh = new Map<string, number>();

export function scheduleOpeningRefresh(at: string, refresh: () => void): () => void {
  const delay = Math.max(0, new Date(at).getTime() - Date.now());
  if (!(delay <= MAX_DELAY_MS)) return () => {};
  const run = () => {
    if (Date.now() - (lastRefresh.get(at) ?? 0) < SAME_REFRESH_MS) return;
    lastRefresh.set(at, Date.now());
    refresh();
  };
  let timer = window.setTimeout(() => {
    run();
    timer = window.setTimeout(run, RETRY_MS);
  }, delay + Math.random() * SPREAD_MS);
  return () => window.clearTimeout(timer);
}
