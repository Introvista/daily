"use client";

import { useEffect, useState } from "react";

import { DevPasswordLogin } from "@/components/dev-password-login";
import { Button } from "@/components/ui/button";
import { signInWithGoogle } from "@/lib/google-auth";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

/** 登入後要回去的頁面：只接受站內路徑 */
function nextPath(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && /^\/(?![\/\\])/.test(next) && !next.startsWith("/dev-login") ? next : "/";
}

export function DevLogin() {
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      // 掛載時的一次性提示（環境沒設定 Supabase 才會走到）
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setChecking(false);
      setError("這個環境還沒有設定 Supabase。");
      return;
    }
    let cancelled = false;
    let running = false;

    const enter = async (token: string) => {
      if (running || cancelled) return;
      running = true;
      setChecking(true);
      setError(null);
      try {
        const res = await fetch("/api/dev-gate", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
        if (res.ok) {
          window.location.replace(nextPath());
          return;
        }
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        // 身分不對或不在名單：登出，才能換帳號；暫時連不上則保留登入
        if (res.status === 401 || res.status === 403) await supabase.auth.signOut({ scope: "local" });
        if (!cancelled) setError(body?.error ?? "登入沒有成功，請稍後再試。");
      } catch {
        if (!cancelled) setError("連線失敗，請稍後再試。");
      }
      running = false;
      if (!cancelled) setChecking(false);
    };

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) void enter(data.session.access_token);
      else if (!cancelled) setChecking(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      // 不能在這個回呼裡直接呼叫 supabase.auth（會卡住），延後一拍
      if (event === "SIGNED_IN" && session) setTimeout(() => void enter(session.access_token), 0);
    });
    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);

  const google = async () => {
    setError(null);
    try {
      await signInWithGoogle(`/dev-login?next=${encodeURIComponent(nextPath())}`);
    } catch {
      setError("Google 登入沒有成功，請稍後再試。");
    }
  };

  return (
    <main className="mx-auto w-full max-w-sm px-4 py-16">
      <h1 className="text-xl font-semibold text-ink">天天 daily 測試站</h1>
      <p className="mt-2 text-sm text-ink-muted">這是測試環境，只開放測試白名單上的帳號登入。</p>
      {error ? <p role="alert" className="mt-4 text-sm text-ink">{error}</p> : null}
      {checking ? <p className="mt-6 text-sm text-ink-muted">確認登入狀態…</p> : null}
      <div className={checking ? "hidden" : "mt-6"}>
        <Button type="button" onClick={() => void google()}>用 Google 登入</Button>
        <DevPasswordLogin className="mt-8" />
      </div>
    </main>
  );
}
