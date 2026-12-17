"use client";

import { getSupabaseBrowser } from "@/lib/supabase-browser";

/** 用 Google 登入，只有 DEV 站會用到；正式站只有 LINE 登入。next 是登入後要回到的站內路徑。 */
export async function signInWithGoogle(next = "/settings"): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (!supabase) throw new Error("這個環境還沒有設定 Supabase。");

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error) throw error;
}
