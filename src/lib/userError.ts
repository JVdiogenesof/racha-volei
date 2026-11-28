// Em produção, o Next esconde a mensagem dos erros lançados em Server Actions
// e mostra só um texto genérico com um código ("digest"). O Next respeita o
// digest que o próprio erro já traz, então a mensagem vai junto nele e a tela
// mostra o motivo real ("As 4 vagas de levantador já estão ocupadas").

const PREFIX = "VPA_MSG:";
const GENERIC_HINTS = ["omitted in production", "Server Components render", "An error occurred"];

/** Erro com mensagem para mostrar ao usuário (use em Server Actions). */
export function userError(message: string): Error {
  const error = new Error(message) as Error & { digest?: string };
  error.digest = `${PREFIX}${message}`;
  return error;
}

/** Mensagem legível de um erro vindo de uma Server Action (use no cliente). */
export function actionErrorMessage(error: unknown, fallback = "Não foi possível concluir a ação."): string {
  if (error && typeof error === "object") {
    const digest = (error as { digest?: unknown }).digest;
    if (typeof digest === "string" && digest.startsWith(PREFIX)) return digest.slice(PREFIX.length);
  }
  if (error instanceof Error && error.message) {
    if (GENERIC_HINTS.some((hint) => error.message.includes(hint))) return fallback;
    return error.message;
  }
  return fallback;
}
