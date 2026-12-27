import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEEP_LINKS } from "@/lib/deep-links";
import { isSupabaseConfigured, supabaseConfig } from "@/lib/supabase/config";

const PUBLIC_PATHS = ["/sign-in", "/sign-up", "/forgot-password", "/auth/callback"];
/** Checks its own secret. It has no session to look at. */
const JOBS_PATH = "/api/jobs/run";

/**
 * Renews the session cookie and sends visitors to the sign-in page. This is
 * for convenience: the database is what actually protects the data.
 */
export async function proxy(request: NextRequest) {
  if (!isSupabaseConfigured || request.nextUrl.pathname === JOBS_PATH) return NextResponse.next();

  const { url, key } = supabaseConfig();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        // Keeps a CDN from storing a response that carries someone's session.
        for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const isPublic = PUBLIC_PATHS.includes(request.nextUrl.pathname);
  if (!data?.claims && !isPublic) {
    const redirect = NextResponse.redirect(signInUrl(request));
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }
  return response;
}

/** Remembers where a notification was leading, to continue after signing in. */
function signInUrl({ nextUrl, url }: NextRequest) {
  const target = new URL("/sign-in", url);
  const isDeepLink = DEEP_LINKS.some((name) => nextUrl.searchParams.has(name));
  if (isDeepLink) target.searchParams.set("next", nextUrl.pathname + nextUrl.search);
  return target;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:ico|png|svg|webmanifest|js)$).*)"],
};
