"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { MicIcon, PauseIcon, StopIcon } from "@/components/icons";
import { cn } from "@/components/ui/cn";
import { speechSupported, startListening, type SpeechSession } from "@/lib/speech";

const noopSubscribe = () => () => {};

type Phase = "idle" | "listening" | "paused";

const ICON_BUTTON =
  "flex size-9 shrink-0 items-center justify-center rounded-full transition-colors";

/**
 * 語音輸入鈕。按麥克風開始錄音，錄音中可以「暫停／繼續」，按「停止」才結束；
 * 停頓不說話不會自己結束。聽到的定稿透過 `onResult` 一段一段交給呼叫端。
 *
 * 設計上是疊在輸入框的角落，位置交給呼叫端用 `className` 決定
 * （所以這裡不自己設 absolute）。聽的過程與錯誤用圖示左邊的小標籤回報。
 *
 * 瀏覽器不支援時整顆按鈕不出現：留一顆按了沒反應的鈕比沒有更糟。
 * 支援與否只有客戶端知道，用 `useSyncExternalStore` 讀取以避免 hydration 落差。
 */
export function VoiceInputButton({
  onResult,
  className,
}: {
  onResult: (text: string) => void;
  className?: string;
}) {
  const supported = useSyncExternalStore(noopSubscribe, speechSupported, () => false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<SpeechSession | null>(null);

  // 錄音會跨越多次 render，定稿時要呼叫「最新的」onResult，
  // 否則呼叫端用舊內容接字，後面說的會把前面說的蓋掉。
  const onResultRef = useRef(onResult);
  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  useEffect(
    () => () => {
      sessionRef.current?.cancel();
      sessionRef.current = null;
    },
    [],
  );

  if (!supported) return null;

  const start = () => {
    setError(null);
    setInterim("");
    let session: SpeechSession | null = null;
    session = startListening({
      onTranscript: (text, isFinal) => {
        if (isFinal) {
          onResultRef.current(text);
          setInterim("");
        } else {
          setInterim(text);
        }
      },
      onError: (reason) => setError(reason),
      onEnd: () => {
        // 已經按過停止（或又開了新的一段）就不用再收尾。
        if (sessionRef.current !== session) return;
        sessionRef.current = null;
        setPhase("idle");
        setInterim("");
      },
    });

    if (!session) return;
    sessionRef.current = session;
    setPhase("listening");
  };

  const pause = () => {
    sessionRef.current?.pause();
    setPhase("paused");
    setInterim("");
  };

  const resume = () => {
    setError(null);
    sessionRef.current?.resume();
    setPhase("listening");
  };

  const stop = () => {
    // 停止後最後一段話仍會透過 onResult 定稿。
    sessionRef.current?.stop();
    sessionRef.current = null;
    setPhase("idle");
    setInterim("");
  };

  // 沒說話之前先給「聽你說…」，不然按下去只有圖示變色，看不出有沒有在收音。
  const status =
    error ?? (phase === "listening" ? interim || "聽你說…" : phase === "paused" ? "已暫停" : null);

  return (
    <div
      className={cn(
        "flex items-center gap-1",
        phase !== "idle" && "rounded-full bg-surface",
        className,
      )}
    >
      {status ? (
        <span
          className={cn(
            "max-w-40 truncate rounded-md bg-surface px-1.5 py-0.5 text-xs",
            error ? "text-alert" : "text-ink-subtle",
          )}
        >
          {status}
        </span>
      ) : null}

      {phase === "idle" ? (
        <button
          type="button"
          onClick={start}
          aria-label="開始語音輸入"
          title="開始錄音"
          className={cn(ICON_BUTTON, "text-ink-subtle hover:bg-surface-muted hover:text-ink")}
        >
          <MicIcon className="size-[18px]" />
        </button>
      ) : (
        <>
          {phase === "listening" ? (
            <button
              type="button"
              onClick={pause}
              aria-label="暫停語音輸入"
              title="暫停"
              className={cn(ICON_BUTTON, "bg-brand-tint text-brand")}
            >
              <PauseIcon className="size-[18px]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={resume}
              aria-label="繼續語音輸入"
              title="繼續錄音"
              className={cn(ICON_BUTTON, "text-brand hover:bg-surface-muted")}
            >
              <MicIcon className="size-[18px]" />
            </button>
          )}
          <button
            type="button"
            onClick={stop}
            aria-label="停止語音輸入"
            title="停止"
            className={cn(ICON_BUTTON, "text-ink-subtle hover:bg-surface-muted hover:text-ink")}
          >
            <StopIcon className="size-[18px]" />
          </button>
        </>
      )}
    </div>
  );
}
