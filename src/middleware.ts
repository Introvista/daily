import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { shouldEnforceDevWhitelist } from "@/lib/dev-env";

// Routes that bypass auth in dev environment
const BYPASS_ROUTES = [
  "/auth/callback", // OAuth callback
  "/api/support/notify", // PAYUNi webhook
  "/api/adfree/notify", // PAYUNi webhook for adfree
  "/api/support/return", // PAYUNi return redirect
  "/api/support/checkout", // Checkout endpoint (uses optionalUser)
  "/api/invite/[token]", // Public invite preview
  "/api/support/feedback", // Feedback form
  "/api/divination/credits", // Credit check by redemption code
];

export async function middleware(request: NextRequest): Promise<NextResponse> {
  // Only enforce on dev sites with whitelist
  if (!shouldEnforceDevWhitelist()) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  // Check if this route should bypass auth
  const shouldBypass = BYPASS_ROUTES.some(route => {
    if (route.includes("[") && route.includes("]")) {
      // Match dynamic routes like "/api/invite/[token]"
      const baseRoute = route.split("[")[0];
      return pathname.startsWith(baseRoute);
    }
    return pathname === route || pathname.startsWith(route + "?");
  });

  if (shouldBypass) {
    return NextResponse.next();
  }

  // For API routes, let requireUser handle the whitelist check
  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  // For pages, check for Supabase session cookie/token
  // Supabase client uses cookies by default, but this app uses localStorage
  // We need to check if there's an active session via cookies or redirect to login
  
  // Check for Supabase auth cookie
  const sessionCookie = request.cookies.get("sb-auth-token")?.value || 
                       request.cookies.get("supabase.auth.token")?.value;

  if (!sessionCookie) {
    // No session cookie, redirect to login
    const loginUrl = new URL("/", request.url);
    loginUrl.searchParams.set("message", "dev-login-required");
    return NextResponse.redirect(loginUrl);
  }

  // Validate the token and check whitelist
  return await validateSessionAndCheckWhitelist(request, sessionCookie);
}

async function validateSessionAndCheckWhitelist(request: NextRequest, token: string | undefined): Promise<NextResponse> {
  try {
    // Import here to avoid runtime issues in edge
    const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
    const { checkDevWhitelist } = await import("@/server/dev-whitelist");

    // Get user from token
    const { data, error } = await getSupabaseAdmin().auth.getUser(token);
    
    if (error || !data.user) {
      // Invalid session, redirect to login
      const loginUrl = new URL("/", request.url);
      loginUrl.searchParams.set("message", "dev-login-required");
      return NextResponse.redirect(loginUrl);
    }

    // Check whitelist
    const allowed = await checkDevWhitelist(data.user.email ?? null);
    if (!allowed) {
      // Not in whitelist, show denied page or redirect with error
      const deniedUrl = new URL("/", request.url);
      deniedUrl.searchParams.set("error", "dev-whitelist-denied");
      return NextResponse.redirect(deniedUrl);
    }

    // All good, continue
    return NextResponse.next();
  } catch (error) {
    console.error("Middleware auth check failed:", error);
    // On error, redirect to login
    const loginUrl = new URL("/", request.url);
    loginUrl.searchParams.set("message", "dev-login-required");
    return NextResponse.redirect(loginUrl);
  }
}

// Configure which routes middleware runs on
export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};