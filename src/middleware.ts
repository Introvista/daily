import { NextResponse, type NextRequest } from "next/server";

import { DEV_GATE_COOKIE, hasDevAccess, isDevSite } from "@/lib/dev-gate";

/**
 * DEV 站不用通行證就能連的路徑：登入本身、由外部伺服器或 LINE 內建瀏覽器呼叫的（各自有簽章或權杖驗證）、
 * 以及瀏覽器自己會抓的圖示與設定檔。
 */
const PUBLIC_PATHS = new Set([
  "/dev-login",
  "/auth/callback",
  "/api/dev-gate",
  "/api/auth/line-userinfo",
  "/api/support/notify",
  "/api/support/return",
  "/api/adfree/notify",
  "/api/adfree/return",
  "/line-bind",
  "/line-pick",
  "/api/line-bind/complete",
  "/api/line-pick/complete",
  "/sw.js",
  "/manifest.webmanifest",
  "/icon-192",
  "/icon-512",
  "/apple-icon",
]);

/** 只有 DEV 站會擋；正式站直接放行，行為不變。 */
export async function middleware(request: NextRequest): Promise<NextResponse> {
  if (!isDevSite()) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (PUBLIC_PATHS.has(pathname)) return NextResponse.next();
  if (await hasDevAccess(request.cookies.get(DEV_GATE_COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "測試站需要先登入。" }, { status: 401 });
  }
  const login = request.nextUrl.clone();
  login.pathname = "/dev-login";
  login.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
