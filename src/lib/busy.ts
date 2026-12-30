import { userError } from "@/lib/userError";

/** Texto mostrado quando o banco não deu conta de responder (muita gente ao mesmo tempo). */
export const BUSY_MESSAGE = "Tem muita gente entrando agora. A tela tenta de novo sozinha em alguns segundos.";

/**
 * Para leituras sem as quais a tela mentiria ("racha não encontrado", "nenhum
 * racha marcado"): falha do banco vira a tela de espera, que tenta de novo
 * sozinha, em vez de ser tratada como "não existe".
 */
export function assertRead(...errors: ({ message: string } | null | undefined)[]) {
  const failed = errors.find(Boolean);
  if (!failed) return;
  console.error("[banco-ocupado]", failed.message);
  throw userError(BUSY_MESSAGE);
}
