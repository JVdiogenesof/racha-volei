import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

// Fora da conferência de login: arquivos estáticos, páginas iguais para todo
// mundo e rotas chamadas por outros sistemas, que se protegem sozinhas. Nada
// aqui pode usar o perfil da pessoa (ele é carregado pelo proxy).
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|(?:links|privacidade|regulamento|apresentacao|manifest\\.json|sw\\.js)$|api/cron/|api/payments/mercado-pago/webhook$|api/proximos-rachas$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4|otf|ttf|woff2?)$).*)",
  ],
};
