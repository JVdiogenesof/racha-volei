// Manda uma falha do navegador para /api/erros. Nunca pode atrapalhar o app:
// poucos envios por visita, sem repetir e sem lançar erro.
const sent = new Set<string>();
const MAX_PER_VISIT = 5;
// Barulho de navegador/extensão que não diz nada sobre o app.
const NOISE = /^Script error\.?$|ResizeObserver loop|AbortError|NEXT_REDIRECT|NEXT_NOT_FOUND/i;

export function reportError(kind: string, error: unknown) {
  try {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? "");
    if (!message || NOISE.test(message) || sent.has(message) || sent.size >= MAX_PER_VISIT) return;
    sent.add(message);
    void fetch("/api/erros", {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json" },
      // Só o caminho, sem o que vem depois do "?".
      body: JSON.stringify({
        kind,
        path: window.location.pathname,
        message: message.slice(0, 500),
        stack: error instanceof Error ? (error.stack ?? "").slice(0, 2000) : "",
      }),
    }).catch(() => {});
  } catch {
    // Registrar falha é melhor esforço.
  }
}
