import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Recebe as falhas do celular (ver src/lib/reportError.ts) e guarda no banco. */
export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length > 6000) return new Response(null, { status: 413 });
    const body = JSON.parse(raw) as Record<string, unknown>;
    const text = (value: unknown) => (typeof value === "string" ? value : "");
    const supabase = await createClient();
    // A própria função do banco ignora quem não está logado e limita a repetição.
    const { error } = await supabase.rpc("log_client_error", {
      p_kind: text(body.kind),
      p_path: text(body.path),
      p_message: text(body.message),
      p_stack: text(body.stack),
      p_user_agent: request.headers.get("user-agent") ?? "",
    });
    if (error) console.error("[erros] não registrado:", error.message);
  } catch {
    // Relato malformado: não há o que fazer, e não deve virar outro erro.
  }
  return new Response(null, { status: 204 });
}
