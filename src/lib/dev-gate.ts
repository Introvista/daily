/**
 * DEV 站的測試白名單（SYNTRA「系統設定 → 測試白名單」）。正式站完全不受影響。
 *
 * 這個站的登入狀態存在瀏覽器的 localStorage，伺服器看不到，所以多一張通行 cookie：
 * 1. middleware 沒看到有效的通行 cookie → 頁面導到 /dev-login，API 回 401
 * 2. /dev-login 登入後把 access token 交給 /api/dev-gate
 * 3. /api/dev-gate 向 Supabase 確認身分、查白名單，通過才發 cookie（內容是 email，用 DEV_ALLOWLIST_KEY 簽章）
 * 4. middleware 每次都會用 cookie 裡的 email 再查一次（結果記 10 分鐘），從白名單移除後最多 10 分鐘失效
 */

/** 正式資料庫的代號：連到它就是正式站，任何情況都不套用白名單 */
const PRODUCTION_SUPABASE_REF = "hsukrzmqlngmqzfjuiyw";
const SYNTRA_ALLOWLIST_URL = "https://syntra.introvista.ai/api/dev-allowlist/check";
const CACHE_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8_000;

const cache = new Map<string, { allowed: boolean; expiresAt: number }>();

function allowlistKey(): string {
  return process.env.DEV_ALLOWLIST_KEY?.trim() ?? "";
}

/**
 * 是不是 DEV 站：看連的資料庫，不看 NODE_ENV（容器裡一律是 production）或金流設定（dev 站可能沿用正式金流）。
 * - 連到正式資料庫：不是
 * - 設了 DEV_ALLOWLIST_KEY：是（只有 DEV 站會設）
 * - 本機 next dev：不是，本機開發不用登入白名單
 * - 其他連到 Supabase 的部署：是。沒設金鑰時 isDevAllowed 一律拒絕，不會變成沒有保護
 */
export function isDevSite(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  if (!url || url.includes(PRODUCTION_SUPABASE_REF)) return false;
  if (allowlistKey()) return true;
  if (process.env.NODE_ENV === "development") return false;
  return /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url);
}

/**
 * 指定放行的測試帳號（DEV_ALLOWLIST_TEST_EMAILS，逗號分隔；預設沒有）。
 * 只接受 @example.com：這個網域收不到信，外人沒辦法自己註冊同名帳號。真人帳號一律走 SYNTRA 白名單。
 */
function isTestAccount(email: string): boolean {
  return (
    email.endsWith("@example.com") &&
    (process.env.DEV_ALLOWLIST_TEST_EMAILS ?? "").split(",").some((v) => v.trim().toLowerCase() === email)
  );
}

/** 這個帳號能不能用 DEV 站。沒設金鑰、查詢失敗、逾時一律拒絕；查到的結果記 10 分鐘，失敗不記。 */
export async function isDevAllowed(rawEmail: string | null | undefined): Promise<boolean> {
  const email = (rawEmail ?? "").trim().toLowerCase();
  const key = allowlistKey();
  if (!email || !key) return false;
  if (isTestAccount(email)) return true;

  const hit = cache.get(email);
  if (hit && hit.expiresAt > Date.now()) return hit.allowed;
  try {
    const res = await fetch(SYNTRA_ALLOWLIST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-syntra-allowlist-key": key },
      body: JSON.stringify({ email }),
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error(`[dev-allowlist] SYNTRA 回應 ${res.status}`);
      return false;
    }
    const allowed = ((await res.json()) as { allowed?: unknown } | null)?.allowed === true;
    cache.set(email, { allowed, expiresAt: Date.now() + CACHE_TTL_MS });
    return allowed;
  } catch (err) {
    console.error("[dev-allowlist] 查詢失敗：", err instanceof Error ? err.message : err);
    return false;
  }
}

export const DEV_GATE_COOKIE = "dev_gate";
export const DEV_GATE_MAX_AGE = 7 * 24 * 60 * 60;
/** 簽章加上站名：金鑰各站相同，別站的 cookie 不能拿來這裡用 */
const SIGN_PREFIX = "daily-dev-gate:";

const hmacKey = (usage: "sign" | "verify") =>
  crypto.subtle.importKey("raw", new TextEncoder().encode(allowlistKey()), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** 通行 cookie 的內容：encodeURIComponent(email)|到期時間|簽章 */
export async function signDevGate(email: string): Promise<string> {
  const body = `${encodeURIComponent(email.trim().toLowerCase())}|${Date.now() + DEV_GATE_MAX_AGE * 1000}`;
  const sig = await crypto.subtle.sign("HMAC", await hmacKey("sign"), new TextEncoder().encode(SIGN_PREFIX + body));
  return `${body}|${toHex(sig)}`;
}

/** 簽章正確而且沒過期才回 email，否則 null */
export async function readDevGate(value: string | undefined): Promise<string | null> {
  const [email, expiresAt, sig, extra] = (value ?? "").split("|");
  if (!allowlistKey() || !email || !expiresAt || extra !== undefined || !/^[0-9a-f]{64}$/.test(sig ?? "")) return null;
  const bytes = Uint8Array.from(sig.match(/../g) ?? [], (h) => parseInt(h, 16));
  const ok = await crypto.subtle.verify("HMAC", await hmacKey("verify"), bytes, new TextEncoder().encode(`${SIGN_PREFIX}${email}|${expiresAt}`));
  if (!ok || !(Number(expiresAt) > Date.now())) return null;
  try {
    return decodeURIComponent(email);
  } catch {
    return null;
  }
}

/** middleware 用：這個請求帶的通行 cookie 現在還能不能用 */
export async function hasDevAccess(cookie: string | undefined): Promise<boolean> {
  const email = await readDevGate(cookie);
  return email !== null && (await isDevAllowed(email));
}
