import type { ChartSeries } from "@/components/charts/line-chart";
import { SERIES_COLORS } from "@/components/charts/line-chart";

import { addDays, monthKey, todayIso } from "./date";
import type { Bucket } from "./series";
import type { DailyState, IsoDate, LedgerCategory, LedgerEntry, LedgerEntryType } from "./types";

/** 金額格式化：整數元加上千分位逗號。 */
export function formatAmount(amount: number): string {
  return amount.toLocaleString("zh-Hant");
}

/** 帶正負號的金額格式化：支出加負號，收入不加。 */
export function formatSignedAmount(amount: number, type: LedgerEntryType): string {
  const sign = type === "expense" ? "-" : "+";
  return `${sign}${formatAmount(amount)}`;
}

/** 依 sortOrder 排序，數字小的在上面。 */
export function sortLedgerCategories(categories: LedgerCategory[]): LedgerCategory[] {
  return [...categories].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

/** 未封存的分類，按收支類型分開。 */
export function activeCategories(state: DailyState, type?: LedgerEntryType): LedgerCategory[] {
  return sortLedgerCategories(
    state.ledger.categories.filter((cat) => !cat.archived && (type ? cat.type === type : true)),
  );
}

/** 用 id 查分類名稱；找不到時回傳空字串。 */
export function categoryLabel(state: DailyState, categoryId: string | null): string {
  if (!categoryId) return "未分類";
  return state.ledger.categories.find((cat) => cat.id === categoryId)?.name ?? "未分類";
}

/** 用 id 查分類 emoji；找不到時回傳空字串。 */
export function categoryEmoji(state: DailyState, categoryId: string | null): string {
  if (!categoryId) return "📝";
  return state.ledger.categories.find((cat) => cat.id === categoryId)?.emoji ?? "📝";
}

export interface LedgerSummary {
  income: number;
  expense: number;
  balance: number;
}

/** 計算某個月的收支摘要。monthIso 為該月任一天。 */
export function monthSummary(state: DailyState, monthIso: IsoDate): LedgerSummary {
  const key = monthKey(monthIso);
  let income = 0;
  let expense = 0;
  for (const entry of state.ledger.entries) {
    if (!entry.date.startsWith(key)) continue;
    if (entry.type === "income") income += entry.amount;
    else expense += entry.amount;
  }
  return { income, expense, balance: income - expense };
}

/** 計算某段期間的收支摘要。 */
export function rangeSummary(state: DailyState, from: IsoDate, to: IsoDate): LedgerSummary {
  let income = 0;
  let expense = 0;
  for (const entry of state.ledger.entries) {
    if (entry.date < from || entry.date > to) continue;
    if (entry.type === "income") income += entry.amount;
    else expense += entry.amount;
  }
  return { income, expense, balance: income - expense };
}

/** 該月的流水帳，由新到舊。 */
export function monthEntries(state: DailyState, monthIso: IsoDate): LedgerEntry[] {
  const key = monthKey(monthIso);
  return state.ledger.entries
    .filter((entry) => entry.date.startsWith(key))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt.localeCompare(a.createdAt)));
}

export interface CategoryTotal {
  category: LedgerCategory | null;
  amount: number;
  count: number;
}

/** 依分類統計某段期間的金額，由大到小排列。type 篩選支出或收入。 */
export function categoryBreakdown(
  state: DailyState,
  from: IsoDate,
  to: IsoDate,
  type: LedgerEntryType,
): CategoryTotal[] {
  const totals = new Map<string, CategoryTotal>();
  for (const entry of state.ledger.entries) {
    if (entry.type !== type) continue;
    if (entry.date < from || entry.date > to) continue;
    const key = entry.categoryId ?? "__uncategorized__";
    const existing = totals.get(key);
    if (existing) {
      existing.amount += entry.amount;
      existing.count += 1;
    } else {
      const cat = entry.categoryId
        ? state.ledger.categories.find((c) => c.id === entry.categoryId) ?? null
        : null;
      totals.set(key, { category: cat, amount: entry.amount, count: 1 });
    }
  }
  return [...totals.values()].sort((a, b) => b.amount - a.amount);
}

export interface MonthReport {
  month: number;
  income: number;
  expense: number;
  balance: number;
}

/** 年度報表：每月收支摘要。 */
export function annualMonthlyReport(state: DailyState, year: number): MonthReport[] {
  const reports: MonthReport[] = [];
  for (let month = 1; month <= 12; month++) {
    const monthIso = `${year}-${`${month}`.padStart(2, "0")}-01`;
    const summary = monthSummary(state, monthIso);
    if (summary.income === 0 && summary.expense === 0) {
      reports.push({ month, income: 0, expense: 0, balance: 0 });
    } else {
      reports.push({
        month,
        income: summary.income,
        expense: summary.expense,
        balance: summary.balance,
      });
    }
  }
  return reports;
}

/** 年度收支總計。 */
export function annualTotal(state: DailyState, year: number): LedgerSummary {
  const yearPrefix = `${year}-`;
  let income = 0;
  let expense = 0;
  for (const entry of state.ledger.entries) {
    if (!entry.date.startsWith(yearPrefix)) continue;
    if (entry.type === "income") income += entry.amount;
    else expense += entry.amount;
  }
  return { income, expense, balance: income - expense };
}

/** 花費紀錄曲線：支出與收入兩條線，區間內逐日／逐週／逐月累計。 */
export function ledgerSpendingSeries(
  state: DailyState,
  buckets: Bucket[],
): ChartSeries[] {
  const today = todayIso();
  const expenseValues: (number | null)[] = [];
  const incomeValues: (number | null)[] = [];

  for (const bucket of buckets) {
    let expenseTotal = 0;
    let incomeTotal = 0;
    let has = false;
    for (let cursor = bucket.from; cursor <= bucket.to && cursor <= today; cursor = addDays(cursor, 1)) {
      for (const entry of state.ledger.entries) {
        if (entry.date !== cursor) continue;
        has = true;
        if (entry.type === "expense") expenseTotal += entry.amount;
        else incomeTotal += entry.amount;
      }
    }
    expenseValues.push(has ? expenseTotal : null);
    incomeValues.push(has ? incomeTotal : null);
  }

  return [
    { id: "expense", label: "支出", color: SERIES_COLORS[0], values: expenseValues },
    { id: "income", label: "收入", color: SERIES_COLORS[1], values: incomeValues },
  ];
}

/** 月累計曲線：選定年份裡每個月的收支金額。 */
export function ledgerMonthlySeries(
  state: DailyState,
  year: number,
): { labels: string[]; series: ChartSeries[] } {
  const reports = annualMonthlyReport(state, year);
  const labels = reports.map((r) => `${r.month}月`);
  const series: ChartSeries[] = [
    {
      id: "expense",
      label: "支出",
      color: SERIES_COLORS[0],
      values: reports.map((r) => (r.expense > 0 ? r.expense : null)),
    },
    {
      id: "income",
      label: "收入",
      color: SERIES_COLORS[1],
      values: reports.map((r) => (r.income > 0 ? r.income : null)),
    },
  ];
  return { labels, series };
}
