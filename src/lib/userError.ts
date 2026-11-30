// Em produção, o Next esconde a mensagem dos erros lançados em Server Actions
// e mostra só um texto genérico com um código ("digest"). O Next respeita o
// digest que o próprio erro já traz, então a mensagem vai junto nele e a tela
// mostra o motivo real ("As 4 vagas de levantador já estão ocupadas").

const PREFIX = "VPA_MSG:";
const GENERIC_HINTS = ["omitted in production", "Server Components render", "An error occurred"];

/** Mensagens cruas do banco/rede, traduzidas para português simples. */
const RAW_TRANSLATIONS: [RegExp, string][] = [
  [/failed to fetch|load failed|networkerror|network request failed|fetch failed/i, "Sem conexão com a internet. Confira o sinal e tente de novo."],
  [/jwt|not authenticated|invalid refresh token|session (has )?expired|auth session missing/i, "Sua sessão expirou. Entre na sua conta novamente."],
  [/row-level security|permission denied|not allowed|insufficient privilege/i, "Você não tem permissão para fazer isso."],
  [/duplicate key|unique constraint|already exists/i, "Esse registro já existe, então não foi preciso repetir."],
  [/foreign key/i, "Este item está ligado a outros dados e não pode ser alterado ou removido agora."],
  [/check constraint/i, "Algum valor informado não é aceito (fora do limite permitido)."],
  [/null value in column|not-null constraint/i, "Falta preencher um campo obrigatório."],
  [/invalid input syntax|invalid input value|out of range|value too long/i, "Algum valor foi digitado em formato inválido."],
  [/deadlock|could not serialize|statement timeout|canceling statement|too many connections|timeout/i, "O sistema estava ocupado. Tente de novo em alguns segundos."],
  [/relation .* does not exist|column .* does not exist|function .* does not exist|schema cache/i, "O sistema está sendo atualizado. Tente de novo em instantes."],
];

function translateRaw(message: string): string {
  for (const [pattern, text] of RAW_TRANSLATIONS) if (pattern.test(message)) return text;
  return message;
}

/** Erro com mensagem para mostrar ao usuário (use em Server Actions). */
export function userError(message: string): Error {
  const text = translateRaw(message);
  const error = new Error(text) as Error & { digest?: string };
  error.digest = `${PREFIX}${text}`;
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
    return translateRaw(error.message);
  }
  return fallback;
}

export type ErrorKind = "session" | "permission" | "connection" | "deadline" | "spot" | "payment" | "notfound" | "done" | "invalid" | "generic";

export type ErrorInfo = { kind: ErrorKind; title: string; text: string };

const KIND_TITLES: Record<ErrorKind, string> = {
  session: "Entre na sua conta de novo",
  permission: "Sem permissão",
  connection: "Sem conexão",
  deadline: "Fora do prazo",
  spot: "Sem vaga disponível",
  payment: "Problema no pagamento",
  notfound: "Não encontrado",
  done: "Já foi feito",
  invalid: "Confira os dados",
  generic: "Não foi possível concluir",
};

/** Dá um nome ao erro (título) a partir do texto, para a tela mostrar o que aconteceu. */
export function describeError(message: string): ErrorInfo {
  const m = message;
  let kind: ErrorKind = "generic";
  if (/entre na sua conta|faça login|sessão expirou/i.test(m)) kind = "session";
  else if (/sem conexão/i.test(m)) kind = "connection";
  else if (/somente organizador|só quem está|não tem acesso|não tem permissão|liberada para membros|precisa estar autorizado|autorizado para/i.test(m)) kind = "permission";
  else if (/prazo|ainda não (foi )?aberta|não estão abertas|abre em|já expirou|expirou|terminou|já passou|não aceita mais/i.test(m)) kind = "deadline";
  // Erro ao preencher lotes ou abertura é de formulário, não de falta de vaga.
  else if (/confira o dia|para usar lotes|o lote 1 precisa ter|inscrições precisam abrir/i.test(m)) kind = "invalid";
  else if (/vaga|vagas|lote|lista de confirmados|fila|lotou|completo/i.test(m)) kind = "spot";
  else if (/pix|pagamento|pago|saldo|reembolso|cobrança|valor|mercado pago|caixa/i.test(m)) kind = "payment";
  else if (/não encontrad|não está cadastrad/i.test(m)) kind = "notfound";
  else if (/já (está|foi|existe|possui|pagou|tem)|esse registro já/i.test(m)) kind = "done";
  else if (/inválid|informe|escolha|preencha|obrigatório|máximo|mínimo|digitado|não é aceito|empate|precisa ter|precisam/i.test(m)) kind = "invalid";
  return { kind, title: KIND_TITLES[kind], text: m };
}
