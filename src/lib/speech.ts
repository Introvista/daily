/**
 * 語音輸入（Web Speech API）。
 *
 * 只有 Chrome、Edge、Safari 支援，而且辨識是送到瀏覽器廠商的伺服器做的，
 * 所以不支援時要能安靜地退回鍵盤輸入，不要讓按鈕停在那裡沒反應。
 */

export interface SpeechSession {
  /** 暫停收音；已經說出口的內容會照常定稿，之後可以用 `resume` 接著說。 */
  pause: () => void;
  /** 從暫停恢復收音。 */
  resume: () => void;
  /** 結束收音；最後一段話定稿後才呼叫 `onEnd`。 */
  stop: () => void;
  /** 立刻中斷並丟掉還沒定稿的內容，之後不再有任何回呼（元件卸載時用）。 */
  cancel: () => void;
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

/** 這些錯誤代表收音真的無法繼續；其餘（沒聽到聲音、被中斷）都交給自動續錄處理。 */
const FATAL_ERRORS: Record<string, string> = {
  "not-allowed": "沒有麥克風權限，請在瀏覽器允許之後再試。",
  "service-not-allowed": "沒有麥克風權限，請在瀏覽器允許之後再試。",
  "audio-capture": "找不到麥克風，請確認裝置後再試，或直接打字。",
  network: "語音辨識連線失敗，請稍後再試或直接打字。",
  "language-not-supported": "這個瀏覽器不支援中文語音輸入，請直接打字。",
};

/** 一啟動就結束、連續發生這麼多次就視為無法收音，避免無止盡地重啟。 */
const MAX_QUICK_ENDS = 3;
const QUICK_END_MS = 1000;

/**
 * Android Chrome 在 continuous 模式下會把同一段話重複回報成多筆定稿，
 * 所以那邊改用單句模式，靠結束後自動續錄達到「不會自己停」。
 */
function prefersSingleShot(): boolean {
  return typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
}

const WORD_CHAR = /[A-Za-z0-9]/;

/**
 * 把新聽到的一段接到既有文字後面。中文之間直接相連（不插入空白，避免看起來被斷句），
 * 只有前後都是英數字時才補一個空白。
 */
export function joinSpoken(current: string, next: string): string {
  const addition = next.trim();
  if (!addition) return current;
  if (!current) return addition;
  const needsSpace = WORD_CHAR.test(current.slice(-1)) && WORD_CHAR.test(addition.charAt(0));
  return needsSpace ? `${current} ${addition}` : `${current}${addition}`;
}

/**
 * 開始聽寫。`onTranscript` 會在說話過程中被多次呼叫，`isFinal` 為 true 時才是定稿。
 *
 * 收音不會因為使用者停頓而自己結束：瀏覽器在靜音後結束辨識時會自動續錄，
 * 只有呼叫 `pause`／`stop`／`cancel` 或發生無法繼續的錯誤才會停。
 * `onEnd` 只在整段收音真正結束（stop 或錯誤）時呼叫一次，暫停不算。
 *
 * 回傳 null 表示這個瀏覽器不支援或無法啟動。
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

  const recognition = new Ctor();
  recognition.lang = lang;
  recognition.continuous = !prefersSingleShot();
  recognition.interimResults = true;

  let state: "listening" | "paused" | "stopped" = "listening";
  /** recognition.start() 之後、onend 之前為 true。 */
  let active = false;
  let startedAt = 0;
  let quickEnds = 0;
  /** 還沒定稿的暫時結果；辨識結束時若瀏覽器沒給定稿，就把它當定稿交出去，不讓話憑空消失。 */
  let pendingInterim = "";

  const begin = (): boolean => {
    try {
      recognition.start();
      active = true;
      startedAt = Date.now();
      return true;
    } catch {
      return false;
    }
  };

  recognition.onresult = (event) => {
    quickEnds = 0;
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      const text = result[0]?.transcript ?? "";
      if (!text) continue;
      if (result.isFinal) {
        onTranscript(text, true);
      } else {
        interim += text;
      }
    }
    pendingInterim = interim;
    if (interim) onTranscript(interim, false);
  };

  recognition.onerror = (event) => {
    const reason = FATAL_ERRORS[event.error];
    if (!reason || state === "stopped") return;
    // 先標成結束，等 onend 收尾；這樣就不會再自動續錄。
    state = "stopped";
    onError?.(reason);
  };

  recognition.onend = () => {
    active = false;
    if (pendingInterim) {
      const text = pendingInterim;
      pendingInterim = "";
      onTranscript(text, true);
    }

    if (state === "paused") return;
    if (state === "stopped") {
      onEnd?.();
      return;
    }

    // 還在收音狀態卻結束了（多半是靜音逾時）：自動續錄。
    quickEnds = Date.now() - startedAt < QUICK_END_MS ? quickEnds + 1 : 0;
    if (quickEnds >= MAX_QUICK_ENDS || !begin()) {
      state = "stopped";
      onError?.("語音輸入中斷了，請再按一次開始，或直接打字。");
      onEnd?.();
    }
  };

  if (!begin()) {
    onError?.("無法啟動語音輸入，請直接打字。");
    return null;
  }

  return {
    pause: () => {
      if (state !== "listening") return;
      state = "paused";
      if (active) recognition.stop();
    },
    resume: () => {
      if (state !== "paused") return;
      state = "listening";
      quickEnds = 0;
      // 暫停後辨識還沒完全結束時，onend 會看到 listening 狀態自動續錄。
      if (!active && !begin()) {
        state = "stopped";
        onError?.("無法啟動語音輸入，請直接打字。");
        onEnd?.();
      }
    },
    stop: () => {
      if (state === "stopped") return;
      state = "stopped";
      if (active) recognition.stop();
      else onEnd?.();
    },
    cancel: () => {
      state = "stopped";
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      pendingInterim = "";
      if (active) recognition.abort();
      active = false;
    },
  };
}
