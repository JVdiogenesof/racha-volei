import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { NEXT_PATH_COOKIE } from "@/lib/supabase/middleware";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // O Google só entrega a foto atual no login. Se falhar, a pessoa entra
      // normalmente com a foto que já tinha.
      const { error: avatarError } = await supabase.rpc("sync_my_google_avatar");
      if (avatarError) console.error("Falha ao atualizar a foto do Google:", avatarError.message);
      const wanted = (request.headers.get("cookie") ?? "")
        .split(";")
        .map((part) => part.trim())
        .find((part) => part.startsWith(`${NEXT_PATH_COOKIE}=`))
        ?.slice(NEXT_PATH_COOKIE.length + 1);
      const next = wanted ? decodeURIComponent(wanted) : "/";
      // Só caminhos do próprio site.
      const safe = next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
      const redirect = NextResponse.redirect(`${origin}${safe}`);
      if (wanted) redirect.cookies.set(NEXT_PATH_COOKIE, "", { path: "/", maxAge: 0 });
      return redirect;
    }
  }

  return NextResponse.redirect(`${origin}/login`);
}
