import { DEFAULT_ROUTINES, dedupeRoutines, sortRoutines } from "./routines";
import type {
  AppSettings,
  CustomMood,
  DailyState,
  DayEntry,
  DivinationRecord,
  DivinationState,
  EntryBlock,
  EntryPhoto,
  LedgerCategory,
  LedgerEntry,
  LedgerEntryType,
  LedgerState,
  LineSettings,
  LineShareTarget,
  MetricFieldDef,
  MoodLevel,
  Profile,
  Routine,
  ShareRecipient,
  SharedJournal,
  TemplateId,
  ThemePreference,
  TimerDefaults,
  FocusSession,
  FocusState,
  SharedPepTalk,
} from "./types";
import { DEFAULT_FOCUS } from "./types";

export const STORE_KEY = "daily.store.v1";
export const THEME_KEY = "daily.theme";
/**
 * 2：觀心書從五個問答改成身／口／意的條列。
 * 3：分享對象從 email 改成 LINE 邀請。
 * 4：加入自訂心情與當天的照片紀錄。
 * 5：打氣小語可在設定裡編輯，並記住是否顯示頂部彈層。
 * 6：定期目標頁加入週／月目標條列。
 * 7：專注模式計時佇列。
 * 8：定期事項新增計時、紀錄兩種格式。
 * 9：LINE 從自動推送改成手動選對象，群組 ID 與傳送時機不再使用。
 * 10：卜卦的免費額度、點數與歷史紀錄。
 * 11：定期事項加上 updatedAt，登入同步到 Supabase 時用來判斷本機／雲端哪一份較新。
 * 12：卜卦紀錄可以自己加附註。
 * 13：專心模式（番茄鐘與已完成時長）。
 * 14：打氣小語改為系統預設＋全站共享新增。
 * 15：每日目標可各自設定是否出現在分享擷圖。
 * 16：每日目標可調整顯示順序。
 * 17：個人流水記帳（帳本分類與流水帳）。
 */
export const STORE_VERSION = 17;

/** 卜卦：三個月一輪的免費額度，還沒卜過的人第一次就是免費。 */
export const EMPTY_DIVINATION: DivinationState = {
  lastFreeCastAt: null,
  creditCode: null,
  credits: 0,
  history: [],
};

/** 歷史只留最近幾筆：解讀是整段文字，全部留著會把 localStorage 吃掉。 */
export const DIVINATION_HISTORY_LIMIT = 10;

/** 記帳的初始狀態。首次使用帶入常用分類，讓使用者一進來就能開始記。 */
export const EMPTY_LEDGER: LedgerState = {
  categories: [],
  entries: [],
};

/** 首次使用時帶入的預設帳本分類。 */
const DEFAULT_LEDGER_CATEGORIES: Omit<LedgerCategory, "id" | "createdAt" | "updatedAt" | "sortOrder">[] = [
  { name: "餐飲", emoji: "🍜", type: "expense", archived: false },
  { name: "交通", emoji: "🚗", type: "expense", archived: false },
  { name: "購物", emoji: "🛍️", type: "expense", archived: false },
  { name: "娛樂", emoji: "🎬", type: "expense", archived: false },
  { name: "居家", emoji: "🏠", type: "expense", archived: false },
  { name: "醫療", emoji: "💊", type: "expense", archived: false },
  { name: "其他支出", emoji: "💸", type: "expense", archived: false },
  { name: "薪水", emoji: "💰", type: "income", archived: false },
  { name: "其他收入", emoji: "📈", type: "income", archived: false },
];

export const DEFAULT_SETTINGS: AppSettings = {
  profile: { name: "", lineUserId: "", avatarUrl: null },
  line: { targets: [] },
  recipients: [],
  pepTalk: { visible: true, quotes: null },
  adFreeUntil: null,
};

export const EMPTY_STATE: DailyState = {
  version: STORE_VERSION,
  entries: {},
  customMoods: [],
  routines: [],
  checks: {},
  weekGoals: {},
  monthGoals: {},
  settings: DEFAULT_SETTINGS,
  sharedWithMe: [],
  divination: EMPTY_DIVINATION,
  focus: DEFAULT_FOCUS,
  sharedPepTalks: [],
  ledger: EMPTY_LEDGER,
};

/** 首次使用時帶入預設的定期事項，讓使用者一進來就能開始書寫。 */
export function createInitialState(): DailyState {
  return {
    ...EMPTY_STATE,
    routines: DEFAULT_ROUTINES.map((routine, index) => {
      const createdAt = new Date(Date.now() + index).toISOString();
      // 用固定 id（依書寫格式）而非隨機 id，換裝置合併時同一個預設事項才不會變成兩筆。
      return {
        ...routine,
        id: `default-${routine.template ?? index}`,
        sortOrder: index,
        createdAt,
        updatedAt: createdAt,
      };
    }),
    ledger: createInitialLedger(),
  };
}

/** 首次使用時帶入預設的帳本分類，讓使用者一進來就能開始記帳。 */
function createInitialLedger(): LedgerState {
  const now = new Date().toISOString();
  const categories: LedgerCategory[] = DEFAULT_LEDGER_CATEGORIES.map((cat, index) => ({
    ...cat,
    id: `default-ledger-${index}`,
    sortOrder: index,
    createdAt: now,
    updatedAt: now,
  }));
  return { categories, entries: [] };
}

/**
 * 前端先以 localStorage 作為資料層，後端上線後只需替換這一層的讀寫實作。
 */
export function loadState(): DailyState {
  if (typeof window === "undefined") return EMPTY_STATE;
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) {
      const initial = createInitialState();
      saveState(initial);
      return initial;
    }
    return normalizeState(JSON.parse(raw));
  } catch {
    return EMPTY_STATE;
  }
}

/**
 * 回傳是否真的寫進去了。
 *
 * 照片會讓 localStorage 逼近 5MB 的上限，靜靜吞掉失敗會讓使用者以為存好了，
 * 所以失敗要往上回報，由呼叫端回捲並提示。
 */
export function saveState(state: DailyState): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(state));
    return true;
  } catch {
    // 私密瀏覽模式不允許寫入，或容量已滿。
    return false;
  }
}

export function normalizeState(value: unknown): DailyState {
  if (!value || typeof value !== "object") return EMPTY_STATE;
  const candidate = value as Partial<DailyState>;

  const rawEntries: DailyState["entries"] = {};
  if (isRecord(candidate.entries)) {
    for (const [date, entry] of Object.entries(candidate.entries as DailyState["entries"])) {
      rawEntries[date] = normalizeEntry(entry);
    }
  }

  const rawRoutines = Array.isArray(candidate.routines)
    ? sortRoutines(
        candidate.routines.map((routine, index) => {
          const next = withTemplate(routine);
          return Number.isFinite(routine.sortOrder) ? next : { ...next, sortOrder: index };
        }),
      )
    : [];
  const rawChecks = isRecord(candidate.checks) ? (candidate.checks as DailyState["checks"]) : {};

  // 併掉換裝置合併留下的重複預設事項，並把打勾／內容改指到留下來的那筆。
  const { routines, checks, entries } = dedupeRoutines(rawRoutines, rawChecks, rawEntries);

  return {
    version: STORE_VERSION,
    entries,
    customMoods: Array.isArray(candidate.customMoods)
      ? candidate.customMoods.map(normalizeCustomMood).filter((mood) => mood !== null)
      : [],
    routines,
    checks,
    weekGoals: normalizePeriodGoalMap(candidate.weekGoals),
    monthGoals: normalizePeriodGoalMap(candidate.monthGoals),
    settings: mergeSettings(candidate.settings),
    sharedWithMe: Array.isArray(candidate.sharedWithMe)
      ? candidate.sharedWithMe.map(normalizeJournal)
      : [],
    divination: normalizeDivination(candidate.divination),
    focus: normalizeFocus(candidate.focus),
    sharedPepTalks: Array.isArray(candidate.sharedPepTalks)
      ? candidate.sharedPepTalks
          .map(normalizeSharedPepTalk)
          .filter((item): item is SharedPepTalk => item !== null)
      : [],
    ledger: normalizeLedger(candidate.ledger),
  };
}

function normalizeSharedPepTalk(value: unknown): SharedPepTalk | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || typeof value.text !== "string") return null;
  const text = value.text.trim();
  if (!text) return null;
  return {
    id: value.id,
    text,
    userId: typeof value.userId === "string" ? value.userId : "",
    authorName: typeof value.authorName === "string" ? value.authorName : "",
    createdAt: typeof value.createdAt === "string" ? value.createdAt : "",
  };
}

const FOCUS_SESSION_LIMIT = 200;

function normalizeFocus(value: unknown): FocusState {
  if (!isRecord(value)) return { ...DEFAULT_FOCUS };
  const minutes = Math.max(1, Math.min(180, Math.trunc(Number(value.pomodoroMinutes) || 25)));
  const runningKind = value.runningKind === "open" ? "open" : "timed";
  const runningMinutes =
    runningKind === "open"
      ? 0
      : Math.max(1, Math.min(180, Math.trunc(Number(value.runningPlannedMinutes) || minutes)));
  const sessions = Array.isArray(value.sessions)
    ? value.sessions
        .map(normalizeFocusSession)
        .filter((session): session is FocusSession => session !== null)
        .slice(-FOCUS_SESSION_LIMIT)
    : [];

  return {
    pomodoroMinutes: minutes,
    runningStartedAt: typeof value.runningStartedAt === "string" ? value.runningStartedAt : null,
    runningPlannedMinutes: runningMinutes,
    runningKind,
    sessions,
  };
}

function normalizeFocusSession(value: unknown): FocusSession | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || typeof value.date !== "string") return null;
  if (typeof value.startedAt !== "string" || typeof value.endedAt !== "string") return null;
  return {
    id: value.id,
    date: value.date,
    plannedMinutes: Math.max(0, Math.trunc(Number(value.plannedMinutes) || 0)),
    elapsedSeconds: Math.max(0, Math.trunc(Number(value.elapsedSeconds) || 0)),
    startedAt: value.startedAt,
    endedAt: value.endedAt,
    completed: Boolean(value.completed),
  };
}

/** v9 以前沒有卜卦額度；沒有這份資料的人視為還沒用過免費額度。 */
function normalizeDivination(value: unknown): DivinationState {
  if (!isRecord(value)) return EMPTY_DIVINATION;

  const history = Array.isArray(value.history)
    ? value.history
        .map(normalizeDivinationRecord)
        .filter((record): record is DivinationRecord => record !== null)
        .slice(0, DIVINATION_HISTORY_LIMIT)
    : [];

  return {
    lastFreeCastAt: typeof value.lastFreeCastAt === "string" ? value.lastFreeCastAt : null,
    creditCode: typeof value.creditCode === "string" && value.creditCode ? value.creditCode : null,
    credits: Math.max(0, Math.trunc(Number(value.credits) || 0)),
    history,
  };
}

function normalizeDivinationRecord(value: unknown): DivinationRecord | null {
  if (!isRecord(value)) return null;
  const analysis = typeof value.analysis === "string" ? value.analysis : "";
  const hexagramName = typeof value.hexagramName === "string" ? value.hexagramName : "";
  if (!analysis || !hexagramName) return null;

  return {
    id: typeof value.id === "string" && value.id ? value.id : createId(),
    question: typeof value.question === "string" ? value.question : "",
    numbers: Array.isArray(value.numbers) ? value.numbers.map((n) => Number(n) || 0) : [],
    hexagramName,
    changedHexagramName:
      typeof value.changedHexagramName === "string" ? value.changedHexagramName : "",
    movingLine: Math.max(1, Math.min(6, Math.trunc(Number(value.movingLine) || 1))),
    analysis,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : new Date().toISOString(),
    paidWith: value.paidWith === "credit" ? "credit" : "free",
    note: typeof value.note === "string" ? value.note : "",
  };
}

function normalizePeriodGoalMap(value: unknown): DailyState["weekGoals"] {
  if (!isRecord(value)) return {};
  const next: DailyState["weekGoals"] = {};
  for (const [key, items] of Object.entries(value)) {
    if (!Array.isArray(items)) continue;
    next[key] = items
      .filter(
        (item): item is { id: string; text: string; done?: boolean } =>
          !!item &&
          typeof item === "object" &&
          typeof (item as { id?: unknown }).id === "string" &&
          typeof (item as { text?: unknown }).text === "string",
      )
      .map((item) => ({
        id: item.id,
        text: item.text,
        done: Boolean(item.done),
      }));
  }
  return next;
}

/** v3 以前沒有 photos 欄位。 */
function normalizeEntry(entry: DayEntry): DayEntry {
  return {
    ...entry,
    blocks: (entry.blocks ?? []).map(normalizeBlock),
    focus: entry.focus ?? [],
    photos: Array.isArray(entry.photos) ? entry.photos.filter(isPhoto) : [],
  };
}

function isPhoto(value: EntryPhoto): boolean {
  return typeof value?.id === "string" && typeof value.dataUrl === "string";
}

const MOOD_LEVEL_IDS: MoodLevel[] = ["great", "good", "okay", "low", "bad"];

/** 壞掉的自訂心情（沒有標籤，或既沒 emoji 也沒圖）直接丟掉，不然畫面會出現空白格。 */
function normalizeCustomMood(value: CustomMood): CustomMood | null {
  const label = typeof value?.label === "string" ? value.label.trim() : "";
  const emoji = typeof value?.emoji === "string" && value.emoji ? value.emoji : null;
  const imageDataUrl =
    typeof value?.imageDataUrl === "string" && value.imageDataUrl.startsWith("data:")
      ? value.imageDataUrl
      : null;
  if (!value?.id || !label || (!emoji && !imageDataUrl)) return null;

  return {
    id: value.id,
    label,
    emoji,
    imageDataUrl,
    level: MOOD_LEVEL_IDS.includes(value.level) ? value.level : "okay",
    createdAt: value.createdAt ?? new Date().toISOString(),
  };
}

function mergeSettings(value: AppSettings | undefined): AppSettings {
  if (!value) return DEFAULT_SETTINGS;
  const pep = value.pepTalk;
  return {
    profile: normalizeProfile(value.profile),
    line: normalizeLineSettings(value.line),
    recipients: Array.isArray(value.recipients) ? value.recipients.map(normalizeRecipient) : [],
    pepTalk: {
      visible: pep?.visible !== false,
      quotes: Array.isArray(pep?.quotes)
        ? pep.quotes.map((q) => (typeof q === "string" ? q.trim() : "")).filter(Boolean)
        : null,
    },
    adFreeUntil: typeof value.adFreeUntil === "string" ? value.adFreeUntil : null,
  };
}

/**
 * v8 以前只存單一群組（名稱＋要推送用的群組 ID＋傳送時機）。
 *
 * 改成手動選對象之後群組 ID 和傳送時機都沒有用了，但填過的名字還是使用者的資料，
 * 轉成清單裡的第一個對象留著。
 */
function normalizeLineSettings(value: LineSettings | undefined): LineSettings {
  if (Array.isArray(value?.targets)) {
    const targets = value.targets
      .filter((target): target is LineShareTarget => !!target && typeof target === "object")
      .map((target) => ({
        id: typeof target.id === "string" && target.id ? target.id : createId(),
        name: typeof target.name === "string" ? target.name.trim().slice(0, 30) : "",
        lastUsedAt: typeof target.lastUsedAt === "string" ? target.lastUsedAt : null,
        lineGroupId:
          typeof target.lineGroupId === "string" && target.lineGroupId ? target.lineGroupId : null,
      }))
      .filter((target) => target.name.length > 0);
    return { targets };
  }

  const legacyName = (value as unknown as { groupName?: string })?.groupName?.trim() ?? "";
  if (!legacyName) return { targets: [] };
  return {
    targets: [{ id: createId(), name: legacyName.slice(0, 30), lastUsedAt: null, lineGroupId: null }],
  };
}

/** v2 以前 profile 存的是使用者自己打的 email，沒有經過驗證，改版後不再保留。 */
function normalizeProfile(value: Profile | undefined): Profile {
  return {
    name: value?.name ?? "",
    lineUserId: value?.lineUserId ?? "",
    avatarUrl:
      typeof value?.avatarUrl === "string" && value.avatarUrl.startsWith("http")
        ? value.avatarUrl
        : null,
  };
}

/** v2 的分享對象是一組 email；轉成待接受的邀請，稱呼沿用原本填的名字。 */
function normalizeRecipient(value: ShareRecipient): ShareRecipient {
  const legacyEmail = (value as unknown as { email?: string }).email ?? "";
  return {
    id: value.id,
    name: value.name || legacyEmail,
    lineUserId: value.lineUserId ?? null,
    avatarUrl: value.avatarUrl ?? null,
    scope: value.scope,
    status: value.status ?? (value.lineUserId ? "accepted" : "pending"),
    inviteCode: value.inviteCode || createInviteCode(),
    createdAt: value.createdAt,
    acceptedAt: value.acceptedAt ?? null,
  };
}

function normalizeJournal(value: SharedJournal): SharedJournal {
  return {
    ...value,
    ownerLineUserId: value.ownerLineUserId ?? "",
  };
}

/** v1 的觀心書是五個問答；改版後轉成日記保留文字，不讓既有紀錄消失。 */
const LEGACY_MINDFULNESS_FIELDS: [string, string][] = [
  ["event", "今日事件"],
  ["feeling", "當下情緒"],
  ["thought", "浮現的念頭"],
  ["insight", "覺察與學習"],
  ["release", "放下與祝福"],
];

/** 舊版備份沒有 routineId / template 欄位，補上預設值以免介面讀到 undefined。 */
function normalizeBlock(block: EntryBlock): EntryBlock {
  const withRoutine = { ...block, routineId: block.routineId ?? null };
  if (withRoutine.template === "timer") {
    const data = (withRoutine.data ?? {}) as Partial<Extract<EntryBlock, { template: "timer" }>["data"]>;
    return {
      ...withRoutine,
      template: "timer",
      data: {
        mode: data.mode === "pomodoro" ? "pomodoro" : "stopwatch",
        totalSeconds: Math.max(0, Math.trunc(Number(data.totalSeconds) || 0)),
        runningStartedAt: typeof data.runningStartedAt === "string" ? data.runningStartedAt : null,
        pomodoroMinutes: Math.max(1, Math.min(180, Math.trunc(Number(data.pomodoroMinutes) || 25))),
        pomodoroDone: Math.max(0, Math.trunc(Number(data.pomodoroDone) || 0)),
      },
    };
  }
  if (withRoutine.template === "metric") {
    const data = (withRoutine.data ?? {}) as Partial<Extract<EntryBlock, { template: "metric" }>["data"]>;
    const fields = Array.isArray(data.fields) ? data.fields : [];
    const values =
      data.values && typeof data.values === "object" && !Array.isArray(data.values)
        ? (data.values as Record<string, string>)
        : {};
    return { ...withRoutine, template: "metric", data: { fields, values } };
  }
  if (withRoutine.template !== "mindfulness") return withRoutine;

  const data = withRoutine.data as unknown as Record<string, unknown>;
  if (Array.isArray(data.items)) return withRoutine;

  const body = LEGACY_MINDFULNESS_FIELDS.map(([key, label]) => {
    const value = typeof data[key] === "string" ? (data[key] as string).trim() : "";
    return value ? `${label}\n${value}` : "";
  })
    .filter(Boolean)
    .join("\n\n");

  return {
    id: withRoutine.id,
    routineId: withRoutine.routineId,
    template: "diary",
    data: { title: "觀心書（舊格式）", body },
  };
}

/** v10 以前沒有 updatedAt；補上 createdAt 當作初始值，之後編輯才會真的往前推進。 */
function withTemplate(routine: Routine): Routine {
  return {
    ...routine,
    template: (routine.template ?? null) as TemplateId | null,
    metricFields: normalizeMetricFields(routine.metricFields),
    timerDefaults: normalizeTimerDefaults(routine.timerDefaults),
    shared: routine.shared !== false,
    sortOrder: Number.isFinite(routine.sortOrder) ? routine.sortOrder : 0,
    updatedAt: typeof routine.updatedAt === "string" ? routine.updatedAt : routine.createdAt,
  };
}

function normalizeMetricFields(value: unknown): MetricFieldDef[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is { id?: unknown; label?: unknown; unit?: unknown } =>
        !!item && typeof item === "object",
    )
    .map((item, index) => ({
      id: typeof item.id === "string" && item.id ? item.id : `metric-${index}`,
      label: typeof item.label === "string" ? item.label.trim().slice(0, 20) : "",
      unit: typeof item.unit === "string" ? item.unit.trim().slice(0, 12) : "",
    }))
    .filter((item) => item.label.length > 0);
}

function normalizeTimerDefaults(value: unknown): TimerDefaults {
  const raw = value && typeof value === "object" ? (value as TimerDefaults) : null;
  const minutes = Math.max(1, Math.min(180, Math.trunc(Number(raw?.pomodoroMinutes) || 25)));
  return {
    mode: raw?.mode === "pomodoro" ? "pomodoro" : "stopwatch",
    pomodoroMinutes: minutes,
  };
}

export function loadTheme(): ThemePreference {
  if (typeof window === "undefined") return "orange";
  return normalizeTheme(window.localStorage.getItem(THEME_KEY));
}

/** 舊的 light／system 對到橘色；dark 維持深色。 */
export function normalizeTheme(raw: string | null): ThemePreference {
  if (raw === "orange" || raw === "blue" || raw === "dark") return raw;
  return "orange";
}

export function saveTheme(theme: ThemePreference): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(THEME_KEY, theme);
}

function normalizeLedger(value: unknown): LedgerState {
  if (!isRecord(value)) return { ...EMPTY_LEDGER };
  const categories = Array.isArray(value.categories)
    ? (value.categories
        .map(normalizeLedgerCategory)
        .filter((item): item is LedgerCategory => item !== null) as LedgerCategory[])
    : [];
  const entries = Array.isArray(value.entries)
    ? (value.entries
        .map(normalizeLedgerEntry)
        .filter((item): item is LedgerEntry => item !== null) as LedgerEntry[])
    : [];
  return { categories, entries };
}

function normalizeLedgerCategory(value: unknown): LedgerCategory | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || !value.id) return null;
  const name = typeof value.name === "string" ? value.name.trim().slice(0, 20) : "";
  if (!name) return null;
  const type: LedgerEntryType = value.type === "income" ? "income" : "expense";
  return {
    id: value.id,
    name,
    emoji: typeof value.emoji === "string" ? value.emoji : "",
    type,
    archived: Boolean(value.archived),
    sortOrder: Number.isFinite(value.sortOrder) ? Number(value.sortOrder) : 0,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : new Date().toISOString(),
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : new Date().toISOString(),
  };
}

function normalizeLedgerEntry(value: unknown): LedgerEntry | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || !value.id) return null;
  if (typeof value.date !== "string" || !value.date) return null;
  const type: LedgerEntryType = value.type === "income" ? "income" : "expense";
  const amount = Math.max(0, Math.round(Number(value.amount) || 0));
  return {
    id: value.id,
    date: value.date,
    categoryId: typeof value.categoryId === "string" && value.categoryId ? value.categoryId : null,
    amount,
    type,
    note: typeof value.note === "string" ? value.note.trim().slice(0, 100) : "",
    createdAt: typeof value.createdAt === "string" ? value.createdAt : new Date().toISOString(),
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : new Date().toISOString(),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** 邀請碼會出現在連結裡也可能被唸出來，避開容易看錯的 0/O、1/I。 */
const INVITE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** 常駐分享 ID 存在 share_invites.name，不出現在「分享給誰看」名單。 */
export const STANDING_INVITE_NAME = "__standing__";

export function isShareId(value: string): boolean {
  return /^[2-9A-HJ-NP-Z]{8}$/i.test(value.trim());
}

export function createInviteCode(length = 8): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (byte) => INVITE_ALPHABET[byte % INVITE_ALPHABET.length]).join("");
}
