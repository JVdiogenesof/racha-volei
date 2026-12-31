import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { busyResponse, LOGIN_CHECK_TIMEOUT_MS } from "./busy-response";
import { PROFILE_COLUMNS, USER_ID_HEADER, PROFILE_HEADER } from "./session-headers";

const PUBLIC_PATHS = [
  "/login",
  "/links",
  "/auth/callback",
  "/api/payments/mercado-pago/webhook",
  // Rotas de cron se protegem sozinhas com segredo (Authorization: Bearer).
  "/api/cron/",
  // Datas e número de confirmados para o widget do celular (sem dados de pessoas).
  "/api/proximos-rachas",
  "/privacidade",
  "/regulamento",
  "/apresentacao",
  "/manifest.json",
  "/sw.js",
];
/** Para onde levar depois do login (link aberto sem estar logado). */
export const NEXT_PATH_COOKIE = "vpa_next";

const ONBOARDING_PATHS = ["/cadastro", "/aguardando-aprovacao"];
const RESERVE_PATH = "/lista-de-reserva";

/** Tem cookie de login do Supabase? Só diz se vale a pena conferir; quem valida é o getClaims. */
function hasSessionCookie(request: NextRequest) {
  return request.cookies.getAll().some(({ name }) => name.startsWith("sb-") && name.includes("-auth-token"));
}

function redirectToLogin(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  const redirect = NextResponse.redirect(url);
  // Link mandado no grupo (ex.: tela do sorteio): depois do login com o
  // Google a pessoa volta para onde ia, não para o início.
  const wanted = `${pathname}${request.nextUrl.search}`;
  if (request.method === "GET" && pathname !== "/" && !pathname.startsWith("/api/")) {
    redirect.cookies.set(NEXT_PATH_COOKIE, wanted, { path: "/", maxAge: 60 * 15, sameSite: "lax", httpOnly: true, secure: true });
  }
  return redirect;
}

export async function updateSession(request: NextRequest) {
  // Só o proxy preenche estes dois; o que vier de fora é descartado.
  request.headers.delete(USER_ID_HEADER);
  request.headers.delete(PROFILE_HEADER);

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  // Sem cookie de login não há o que conferir: robôs e visitantes de fora são
  // respondidos aqui, sem gastar processamento montando o cliente do banco.
  if (!hasSessionCookie(request)) return isPublic ? NextResponse.next({ request }) : redirectToLogin(request);

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // getClaims valida o token localmente (chaves públicas em cache) em vez de
  // ir ao servidor de autenticação a cada navegação; renova a sessão se preciso.
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  // Login recusado por excesso de pedidos (429) ou serviço fora do ar não quer
  // dizer que a pessoa saiu da conta.
  if (claimsError && (claimsError.status === 429 || claimsError.name === "AuthRetryableFetchError")) {
    return busyResponse(request);
  }
  const user = claimsData?.claims?.sub ? { id: claimsData.claims.sub } : null;

  if (!user && !isPublic) {
    return redirectToLogin(request);
  }

  if (user && !isPublic) {
    const deadline = AbortSignal.timeout(LOGIN_CHECK_TIMEOUT_MS);
    // my_profile(): a própria linha, com telefone e nascimento (a tabela não os entrega direto).
    const { data: profile, error: profileError, status: profileStatus } = await supabase
      .rpc("my_profile")
      .select(PROFILE_COLUMNS)
      .abortSignal(deadline)
      .maybeSingle();
    // Banco sem resposta não é "sem cadastro": sem esta checagem, o membro caía na tela de cadastro.
    if (profileError) return profileStatus === 401 ? redirectToLogin(request) : busyResponse(request);
    // A reserva só precisa ser consultada quando o usuário ainda não possui
    // perfil. Para membros, isso remove uma chamada ao banco em toda tela.
    const { data: reserveEntry, error: reserveError } = profile
      ? { data: null, error: null }
      : await supabase.from("reserve_list").select("id").eq("auth_user_id", user.id).abortSignal(deadline).maybeSingle();
    if (reserveError) return busyResponse(request);

    // Repassa o perfil já carregado pros Server Components via header, pra
    // NavBar/NotificationCenter/requireProfile() não refazerem a mesma consulta
    // (+ getUser()) a cada navegação — era a maior causa de lentidão pra trocar
    // de tela, já que os três rodavam em toda página.
    if (profile) {
      const existingCookies = response.cookies.getAll();
      request.headers.set(USER_ID_HEADER, user.id);
      request.headers.set(PROFILE_HEADER, encodeURIComponent(JSON.stringify(profile)));
      response = NextResponse.next({ request });
      for (const cookie of existingCookies) response.cookies.set(cookie);
    }

    const isOnboarding = ONBOARDING_PATHS.some((p) => pathname.startsWith(p));
    const isReservePath = pathname.startsWith(RESERVE_PATH);

    // Gente de fora do grupo (lista de reserva) só vê a própria página de status.
    if (!profile && reserveEntry) {
      if (!isReservePath) {
        const url = request.nextUrl.clone();
        url.pathname = RESERVE_PATH;
        return NextResponse.redirect(url);
      }
      return response;
    }

    // O convidado continua podendo passear pelo app inteiro. Enquanto o racha
    // do convite está ativo, as regras do banco liberam ações somente nele.
    // Quando termina, volta automaticamente ao modo visitante e permanece na reserva.
    if (profile?.status === "guest") {
      const { data: guestEvent } = await supabase
        .from("events")
        .select("status")
        .eq("id", profile.guest_for_event_id ?? "")
        .maybeSingle();

      const eventActive = guestEvent && guestEvent.status !== "finished" && guestEvent.status !== "cancelled";

      if (!eventActive) {
        await supabase.rpc("expire_my_guest_access");
      }
    }

    if (profile && isReservePath) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      return NextResponse.redirect(url);
    }

    if (!profile && !isOnboarding) {
      const url = request.nextUrl.clone();
      url.pathname = "/cadastro";
      return NextResponse.redirect(url);
    }

    if (
      (profile?.status === "rejected" || profile?.status === "removed" || profile?.status === "suspended") &&
      !isOnboarding
    ) {
      const url = request.nextUrl.clone();
      url.pathname = "/aguardando-aprovacao";
      return NextResponse.redirect(url);
    }

    const isCadastroPath = pathname.startsWith("/cadastro");
    const isAguardandoPath = pathname.startsWith("/aguardando-aprovacao");
    const isVisitorProfileAction =
      pathname.startsWith("/perfil/dados") ||
      pathname.startsWith("/perfil/autoavaliacao") ||
      pathname.startsWith("/perfil/notificacoes");

    if (
      (profile?.status === "visitor" || profile?.status === "guest") &&
      isVisitorProfileAction
    ) {
      const url = request.nextUrl.clone();
      url.pathname = "/perfil";
      return NextResponse.redirect(url);
    }
    // Convidado promovido a membro permanente já tem perfil (status approved)
    // mas pulou o formulário de cadastro — não preencheu aniversário/telefone/
    // posição. Trata como onboarding pendente até completar, do mesmo jeito
    // que a autoavaliação é exigida mais abaixo.
    const profileIncomplete = profile?.status === "approved" && !profile.birthdate;

    if (
      (profile?.status === "approved" || profile?.status === "visitor") &&
      isAguardandoPath
    ) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      return NextResponse.redirect(url);
    }

    if (profile?.status === "approved" && profileIncomplete && !isCadastroPath) {
      const url = request.nextUrl.clone();
      url.pathname = "/cadastro";
      return NextResponse.redirect(url);
    }

    if (profile?.status === "approved" && !profileIncomplete && isCadastroPath) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      return NextResponse.redirect(url);
    }

    if (profile?.status === "visitor" && isCadastroPath) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      return NextResponse.redirect(url);
    }

    if (pathname.startsWith("/admin") && profile?.is_organizer && !adminPathAllowed(pathname, profile.organizer_scope)) {
      const url = request.nextUrl.clone();
      url.pathname = "/admin";
      return NextResponse.redirect(url);
    }

    if (pathname.startsWith("/admin") && !profile?.is_organizer) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      return NextResponse.redirect(url);
    }
  }

  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return response;
}


// Nível de acesso dos organizadores: "full" vê tudo; os demais só entram nas
// rotas /admin liberadas (as páginas e ações também checam no servidor).
function adminPathAllowed(pathname: string, scope: string | null | undefined) {
  if (!scope || scope === "full") return true;
  if (pathname === "/admin" || pathname === "/admin/" || pathname.startsWith("/admin/rachas")) return true;
  if (scope === "lists_arts" && (pathname.startsWith("/admin/resumo") || pathname.startsWith("/admin/camisas/imagem"))) return true;
  return false;
}
