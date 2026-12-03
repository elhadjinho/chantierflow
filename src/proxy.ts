import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Pages accessibles sans être connecté.

const ROUTES_PUBLIQUES = ["/", "/manifest.webmanifest", "/connexion", "/inscription", "/auth", "/rejoindre", "/signer", "/client",
  "/mentions-legales", "/confidentialite", "/cgv", 
];

function estPublique(pathname: string) {
  return ROUTES_PUBLIQUES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Configuration Supabase manquante. Vérifie le fichier .env.local.",
    );
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        response = NextResponse.next({ request });

        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  // Vérifie la session et renouvelle les jetons expirés.
  const { data } = await supabase.auth.getClaims();
  const connecte = Boolean(data?.claims);
  const { pathname } = request.nextUrl;

  // Les routes /api répondent elles-mêmes en 401 (JSON) : on ne redirige pas.
  if (!connecte && !estPublique(pathname) && !pathname.startsWith("/api/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/connexion";
    url.search = "";

    const redirection = NextResponse.redirect(url);

    // Conserve les cookies de session éventuellement renouvelés.
    response.cookies.getAll().forEach((cookie) => {
      redirection.cookies.set(cookie);
    });

    return redirection;
  }

  // Un utilisateur connecté peut ouvrir /connexion volontairement
  // (par exemple pour changer de compte). On conserve la redirection de l'inscription.
  if (connecte && pathname === "/inscription") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";

    const redirection = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => {
      redirection.cookies.set(cookie);
    });

    return redirection;
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
