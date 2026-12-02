/**
 * 語音輸入（Web Speech API）。
 *
 * 只有 Chrome、Edge、Safari 支援，而且辨識是送到瀏覽器廠商的伺服器做的，
 * 所以不支援時要能安靜地退回鍵盤輸入，不要讓按鈕停在那裡沒反應。
 *
 * 一直聽到使用者按「停止」：說話中間停頓一下，瀏覽器會把那一段定稿、甚至自己結束辨識。
 * 原本一停頓就整個收工，話講到一半就被切斷。現在定稿一段就交出一段，
 * 瀏覽器自己結束時重新開始聽，只有使用者按停止（或出錯、太久沒聲音）才真的結束。
 */

export interface SpeechSession {
  stop: () => void;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: { readonly transcript: string };
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getConstructor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function speechSupported(): boolean {
  return getConstructor() !== null;
}

/** 已經以標點或空白結尾，就不用再補 */
const ENDS_WITH_BREAK = /[\s，。！？、；：,.!?;:…]$/;
const CJK = /[　-鿿豈-﫿]/;

/**
 * 把新定稿的一段接到原本的文字後面。
 * 中文語音辨識不帶標點，一段一段直接黏起來會變成一長串，
 * 所以中文段落之間補「，」斷句；英文等其他文字補空白。
 */
export function joinSpoken(current: string, next: string): string {
  const a = current.trimEnd();
  const b = next.trim();
  if (!a) return b;
  if (!b) return a;
  if (ENDS_WITH_BREAK.test(a)) return a + b;
  return CJK.test(a.slice(-1)) || CJK.test(b[0]) ? `${a}，${b}` : `${a} ${b}`;
}

/** 連續幾次重新開始都沒聽到聲音就結束，免得麥克風一直開著 */
const MAX_IDLE_RESTARTS = 3;

/**
 * 開始聽寫，直到呼叫 `stop()`。
 * `onTranscript(text, false)`：說話中還沒定稿的文字（目前這一段的全部，空字串表示沒有）。
 * `onTranscript(text, true)`：定稿的一段，呼叫端用 `joinSpoken` 接到既有文字後面。
 * 按停止時還沒定稿的那段也會當成定稿交出，不會被吃掉。
 * 回傳 null 表示這個瀏覽器不支援。
 */
export function startListening({
  lang = "zh-TW",
  onTranscript,
  onError,
  onEnd,
}: {
  lang?: string;
  onTranscript: (text: string, isFinal: boolean) => void;
  onError?: (reason: string) => void;
  onEnd?: () => void;
}): SpeechSession | null {
  const Ctor = getConstructor();
  if (!Ctor) return null;

  // Android 版 Chrome 開 continuous 會重複送出前面的定稿，改成一段一段聽、結束就接著聽。
  const android = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

  let stopped = false;
  let heard = false;
  let idleRestarts = 0;
  let pending = "";
  let recognition: SpeechRecognitionLike;

  const create = (): SpeechRecognitionLike => {
    const r = new Ctor();
    r.lang = lang;
    r.continuous = !android;
    r.interimResults = true;

    r.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = result[0]?.transcript ?? "";
        if (!text) continue;
        heard = true;
        if (result.isFinal) onTranscript(text, true);
        else interim += text;
      }
      pending = interim;
      onTranscript(interim, false);
    };

    r.onerror = (event) => {
      // 停頓太久沒聲音、或重新開始時被中斷：不算錯，onend 會接著聽
      if (event.error === "no-speech" || event.error === "aborted") return;
      stopped = true;
      onError?.(
        event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "沒有麥克風權限，請在瀏覽器允許之後再試。"
          : "聽不太清楚，可以再說一次或直接打字。",
      );
    };

    r.onend = () => {
      if (!stopped) {
        // 瀏覽器自己結束（停頓、時間到）：使用者還沒按停止，就接著聽
        if (pending) onTranscript(pending, true);
        pending = "";
        idleRestarts = heard ? 0 : idleRestarts + 1;
        heard = false;
        if (idleRestarts <= MAX_IDLE_RESTARTS) {
          try {
            recognition = create();
            recognition.start();
            return;
          } catch {
            // 重新開始失敗就結束
          }
        }
        stopped = true;
      }
      onEnd?.();
    };

    return r;
  };

  recognition = create();
  try {
    recognition.start();
  } catch {
    onError?.("無法啟動語音輸入，請直接打字。");
    return null;
  }

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.stop();
      if (pending) onTranscript(pending, true);
      pending = "";
    },
  };
}
