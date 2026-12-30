import { NextResponse, type NextRequest } from "next/server";
import { BUSY_MESSAGE } from "@/lib/busy";

/** O banco tem este tempo para dizer quem é a pessoa; depois disso ela vê a tela de espera. */
export const LOGIN_CHECK_TIMEOUT_MS = 8_000;

// Sem nada de fora (nem estilo, nem imagem): tem que abrir com o site cheio.
// Cada aparelho volta num momento diferente, para não chegarem todos juntos.
const PAGE = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Só um instante · Vôlei por Amor</title><noscript><meta http-equiv="refresh" content="8"></noscript><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#160b3a;color:#fff;font-family:system-ui,sans-serif;text-align:center}main{max-width:20rem;padding:1.5rem}i{display:block;width:2.5rem;height:2.5rem;margin:0 auto 1.25rem;border:4px solid #ffffff30;border-top-color:#a855f7;border-radius:50%;animation:g 1s linear infinite}h1{font-size:1.25rem;margin:0 0 .5rem}p{margin:0;color:#ffffffbf;line-height:1.5}@keyframes g{to{transform:rotate(1turn)}}</style></head><body><main><i></i><h1>Só um instante</h1><p>${BUSY_MESSAGE}</p></main><script>setTimeout(function(){location.reload()},3000+Math.random()*4000)</script></body></html>`;

/**
 * Resposta para quando o banco ou o login não responderam. Antes, essa falha
 * era lida como "pessoa sem cadastro" ou "sem login" e mandava o membro para a
 * tela errada. Não mexe nos cookies: a pessoa continua logada.
 */
export function busyResponse(request: NextRequest) {
  const headers = { "Cache-Control": "no-store", "Retry-After": "5" };
  // Botões do app (server actions): o Next só mostra o texto se for exatamente text/plain.
  if (request.headers.has("next-action")) {
    return new NextResponse(BUSY_MESSAGE, { status: 503, headers: { ...headers, "Content-Type": "text/plain" } });
  }
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: BUSY_MESSAGE }, { status: 503, headers });
  }
  return new NextResponse(PAGE, { status: 503, headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
}
