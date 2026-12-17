"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/field";
import { DEV_PASSWORD_LOGIN, DEV_TEST_EMAILS, signInWithDevPassword } from "@/lib/dev-login";

/**
 * DEV 環境的帳密登入表單。沒有開 `NEXT_PUBLIC_DEV_PASSWORD_LOGIN` 時什麼都不畫，
 * 所以放進正式站也看不到。
 */
export function DevPasswordLogin({ className }: { className?: string }) {
  const [email, setEmail] = useState(DEV_TEST_EMAILS[0]);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!DEV_PASSWORD_LOGIN) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await signInWithDevPassword(email, password);
    if (!result.ok) setError(result.error);
    setBusy(false);
  };

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className={className}
      data-testid="dev-password-login"
    >
      <p className="text-sm font-medium text-ink">DEV 測試登入（帳號密碼）</p>
      <p className="mt-1 text-[13px] text-ink-muted">
        只在測試環境出現。登入時這台裝置上的本機資料會換成該測試帳號的資料。
      </p>
      <div className="mt-3 space-y-2">
        <TextInput
          type="email"
          name="email"
          autoComplete="username"
          list="dev-test-emails"
          placeholder="dev1@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <datalist id="dev-test-emails">
          {DEV_TEST_EMAILS.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
        <TextInput
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder="密碼"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? "登入中…" : "用帳號密碼登入"}
        </Button>
      </div>
      {error ? <p className="mt-2 text-[13px] text-ink-muted">{error}</p> : null}
    </form>
  );
}
