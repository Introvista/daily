import { NextResponse } from "next/server";

import { DEV_GATE_COOKIE, DEV_GATE_MAX_AGE, isDevAllowed, isDevSite, signDevGate } from "@/lib/dev-gate";

export const dynamic = "force-dynamic";

/** DEV 站：用登入後的 access token 換通行 cookie。身分由 Supabase 確認，不採用瀏覽器自己報的 email。 */
export async function POST(request: Request) {
  if (!isDevSite()) return NextResponse.json({ error: "not found" }, { status: 404 });

  const authorization = request.headers.get("authorization") ?? "";
  if (!/^Bearer \S+$/.test(authorization)) return NextResponse.json({ error: "請先登入。" }, { status: 401 });

  let email: string | null = null;
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "")}/auth/v1/user`, {
      headers: { Authorization: authorization, apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "" },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (res.ok) email = ((await res.json()) as { email?: string | null }).email ?? null;
    else if (res.status >= 500) throw new Error(`Supabase 回應 ${res.status}`);
  } catch (err) {
    console.error("[dev-gate] 確認身分失敗：", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "暫時無法確認登入狀態，請稍後再試。" }, { status: 502 });
  }
  if (!email) return NextResponse.json({ error: "登入已過期，請重新登入。" }, { status: 401 });
  if (!(await isDevAllowed(email))) {
    return NextResponse.json({ error: "這個帳號不在測試白名單，請聯絡管理員" }, { status: 403 });
  }

  const https = (request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol).startsWith("https");
  const res = NextResponse.json({ ok: true });
  res.cookies.set(DEV_GATE_COOKIE, await signDevGate(email), {
    httpOnly: true,
    path: "/",
    maxAge: DEV_GATE_MAX_AGE,
    // SYNTRA 會用 iframe 內嵌 DEV 站做標註，金流也會跨站 POST 回來，所以要 none
    secure: https,
    sameSite: https ? "none" : "lax",
  });
  return res;
}
