"use client";

/**
 * DEV 環境專用的帳號密碼登入（Supabase email + password）。
 *
 * 只有建置時帶 `NEXT_PUBLIC_DEV_PASSWORD_LOGIN=1` 才會開啟；正式站不設這個變數，
 * 畫面與行為和只有 LINE 登入時完全一樣。測試帳號與假資料的說明只放在本機，不進這個公開 repo。
 *
 * 帳密使用者沒有 LINE identity，`profileFromSession` 會退回用 Supabase 的 uuid 當
 * `lineUserId`，其餘（profiles 列、同步、API 的 Bearer 驗證）都和 LINE 登入走同一條路。
 */

import { addDays, todayIso } from "./date";
import { castHexagram } from "./hexagram";
import { EMPTY_STATE, loadState } from "./storage";
import { replaceState } from "./store";
import { getSupabaseBrowser } from "./supabase-browser";
import type { DailyState, DivinationRecord, FocusSession } from "./types";

/** 連到正式資料庫時，即使誤設變數也不開。 */
export const DEV_PASSWORD_LOGIN =
  process.env.NEXT_PUBLIC_DEV_PASSWORD_LOGIN === "1" &&
  !(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").includes("hsukrzmqlngmqzfjuiyw");

/** 假資料腳本建立的測試帳號；只用來在登入表單上快速帶入 email。 */
export const DEV_TEST_EMAILS = ["dev1@example.com", "dev2@example.com", "dev3@example.com"];

export type DevLoginResult = { ok: true } | { ok: false; error: string };

/**
 * 用帳密登入。
 *
 * 登入前會先把這台裝置的本機資料換成「只屬於這個測試帳號」的內容：一般登入會把本機
 * 資料併進帳號，測試時在三個帳號之間切換，上一個帳號的日記就會被灌進下一個帳號。
 * 專心紀錄與卜卦紀錄只存在本機（資料庫沒有對應的表），所以在這裡補上示範資料。
 * 登入失敗會把本機資料還原。
 */
export async function signInWithDevPassword(email: string, password: string): Promise<DevLoginResult> {
  if (!DEV_PASSWORD_LOGIN) return { ok: false, error: "這個環境沒有開啟帳密登入。" };
  const supabase = getSupabaseBrowser();
  if (!supabase) return { ok: false, error: "這個環境還沒有設定 Supabase，暫時無法登入。" };

  const normalized = email.trim().toLowerCase();
  const previous = loadState();
  // 一定要在 signInWithPassword 之前：登入成功的事件會立刻觸發 syncOnLogin 讀本機資料。
  replaceState(devLocalState(normalized));

  const { error } = await supabase.auth.signInWithPassword({ email: normalized, password });
  if (error) {
    replaceState(previous);
    return { ok: false, error: `登入失敗：${error.message}` };
  }
  return { ok: true };
}

/** 很小的可重現亂數，讓同一個帳號每次登入看到的本機示範資料都一樣。 */
function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

function devLocalState(email: string): DailyState {
  const random = seededRandom(email);
  const today = todayIso();

  // 專心模式：過去一年大約每三天一次，最多留 200 筆（和 finishFocusSession 的上限一致）。
  const sessions: FocusSession[] = [];
  for (let offset = 364; offset >= 0; offset -= 1) {
    if (random() > 0.36) continue;
    const date = addDays(today, -offset);
    const plannedMinutes = [15, 25, 25, 45, 60][Math.floor(random() * 5)];
    const completed = random() > 0.2;
    const elapsedSeconds = completed ? plannedMinutes * 60 : Math.floor(plannedMinutes * 60 * (0.2 + random() * 0.6));
    const startedAt = new Date(`${date}T${String(9 + Math.floor(random() * 11)).padStart(2, "0")}:10:00`);
    sessions.push({
      id: `dev-focus-${offset}`,
      date,
      plannedMinutes,
      elapsedSeconds,
      startedAt: startedAt.toISOString(),
      endedAt: new Date(startedAt.getTime() + elapsedSeconds * 1000).toISOString(),
      completed,
    });
  }

  const questions = [
    { daysAgo: 20, question: "下一季要不要接下新的專案？", note: "後來決定先接一半的範圍。" },
    { daysAgo: 130, question: "現在適合搬到離公司近一點的地方嗎？", note: "" },
    { daysAgo: 290, question: "這份學習計畫能不能持續下去？", note: "三個月後回頭看，確實有維持住。" },
  ];
  const history: DivinationRecord[] = questions.map((item, index) => {
    const result = castHexagram(Array.from({ length: 9 }, () => 1 + Math.floor(random() * 9)));
    return {
      id: `dev-divination-${index}`,
      question: item.question,
      numbers: result.numbers,
      hexagramName: result.hexagramName,
      changedHexagramName: result.changedHexagramName,
      movingLine: result.movingLine,
      analysis:
        `【DEV 測試用假解讀】本卦「${result.hexagramName}」，動爻在第 ${result.movingLine} 爻，` +
        `變卦「${result.changedHexagramName}」。眼前的局面適合穩穩推進，先把手上能確定的事做好，` +
        "再看情勢調整步伐。這段文字是測試資料，不是真的 AI 解讀。",
      createdAt: new Date(`${addDays(today, -item.daysAgo)}T21:30:00`).toISOString(),
      paidWith: index === 0 ? "credit" : "free",
      note: item.note,
    };
  });

  return {
    ...EMPTY_STATE,
    focus: { ...EMPTY_STATE.focus, sessions: sessions.slice(-200) },
    divination: {
      lastFreeCastAt: history[1].createdAt,
      // 這個 repo 是公開的，兌換碼不寫在程式裡；要測次數請在畫面上自己輸入
      creditCode: null,
      credits: 0,
      history,
    },
  };
}
