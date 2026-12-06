import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refreshes the Supabase session cookie and keeps signed-out visitors out of /admin.
 * It only runs for /admin and /login (see the matcher in src/proxy.ts), so the public pages stay cacheable.
 * This is a convenience redirect, not the security boundary: the admin layout and the database (row level security) check again.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Do not run code between createServerClient and getClaims().
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;
  const { pathname } = request.nextUrl;

  // The owner gave this person a temporary password: nothing but the account page (and sign-out) until they choose their own.
  // A courtesy flow, not a security boundary: the flag lives in app_metadata, which only the service key can write.
  if (user?.app_metadata?.must_change_password === true && pathname.startsWith("/admin") && !pathname.startsWith("/admin/account")) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/account";
    url.search = "?required=1";
    return NextResponse.redirect(url);
  }
  if (!user && pathname.startsWith("/admin")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/admin";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}
