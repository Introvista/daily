"use client";

import { useMemo, useState } from "react";

import { LineChart } from "@/components/charts/line-chart";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Field, Select, TextInput } from "@/components/ui/field";
import { RangeTabs } from "@/components/ui/range-tabs";
import { Segmented } from "@/components/ui/segmented";
import { Card, EmptyState, PageHeading, SectionHeading, StatTile } from "@/components/ui/surfaces";
import { addMonths, formatMonthLabel, startOfMonth, todayIso } from "@/lib/date";
import {
  activeCategories,
  annualMonthlyReport,
  annualTotal,
  categoryBreakdown,
  categoryEmoji,
  categoryLabel,
  formatAmount,
  formatSignedAmount,
  ledgerMonthlySeries,
  ledgerSpendingSeries,
  monthEntries,
  monthSummary,
  rangeSummary,
  sortLedgerCategories,
} from "@/lib/ledger";
import { buildRangeWindow, RANGE_OPTIONS, type RangeId } from "@/lib/series";
import type { DailyState, IsoDate, LedgerCategory, LedgerEntry, LedgerEntryType } from "@/lib/types";
import { useDailyStore } from "@/lib/store";

type LedgerTab = "log" | "categories" | "curve" | "annual";

const LEDGER_TABS: readonly { id: LedgerTab; label: string }[] = [
  { id: "log", label: "流水帳" },
  { id: "categories", label: "帳本" },
  { id: "curve", label: "曲線" },
  { id: "annual", label: "年度報表" },
];

const TYPE_OPTIONS: readonly { value: string; label: string }[] = [
  { value: "expense", label: "支出" },
  { value: "income", label: "收入" },
];

export function LedgerScreen() {
  const { state, ready } = useDailyStore();
  const [tab, setTab] = useState<LedgerTab>("log");
  const [monthCursor, setMonthCursor] = useState<IsoDate>(() => startOfMonth(todayIso()));

  if (!ready) {
    return (
      <div className="mx-auto max-w-3xl space-y-4" aria-busy>
        <div className="h-8 w-32 rounded-lg bg-paper-tint" />
        <div className="grid grid-cols-3 gap-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="h-20 rounded-xl bg-paper-tint" />
          ))}
        </div>
        <div className="h-10 rounded-lg bg-paper-tint" />
        <div className="h-40 rounded-xl bg-paper-tint" />
      </div>
    );
  }

  const summary = monthSummary(state, monthCursor);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeading
        title="記帳"
        description="記下每日收支的流水帳，查看花費曲線與年度報表。"
      />

      <Card className="px-4 py-4 sm:px-5">
        <SectionHeading
          title="月收支"
          description="切換月份查看當月收入、支出與結餘。"
          action={
            <MonthNav
              label={formatMonthLabel(monthCursor)}
              onPrev={() => setMonthCursor(addMonths(monthCursor, -1))}
              onNext={() => setMonthCursor(addMonths(monthCursor, 1))}
            />
          }
        />
        <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
          <StatTile label="收入" value={formatAmount(summary.income)} unit="元" />
          <StatTile label="支出" value={formatAmount(summary.expense)} unit="元" />
          <StatTile
            label="結餘"
            value={formatAmount(summary.balance)}
            unit="元"
            hint={summary.balance >= 0 ? "盈餘" : "透支"}
          />
        </div>
      </Card>

      <RangeTabs options={LEDGER_TABS} value={tab} onChange={setTab} ariaLabel="記帳功能" />

      {tab === "log" ? <LedgerLogTab state={state} monthCursor={monthCursor} /> : null}
      {tab === "categories" ? <LedgerCategoriesTab state={state} /> : null}
      {tab === "curve" ? <LedgerCurveTab state={state} /> : null}
      {tab === "annual" ? <LedgerAnnualTab state={state} /> : null}
    </div>
  );
}

function MonthNav({
  label,
  onPrev,
  onNext,
}: {
  label: string;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <Button
        size="sm"
        variant="ghost"
        aria-label="上一月"
        className="size-10 shrink-0 p-0"
        onClick={onPrev}
      >
        <ChevronLeftIcon className="size-8" strokeWidth={2.2} />
      </Button>
      <span className="min-w-0 max-w-[11rem] truncate px-1 text-center text-[13px] text-ink-muted sm:max-w-none">
        {label}
      </span>
      <Button
        size="sm"
        variant="ghost"
        aria-label="下一月"
        className="size-10 shrink-0 p-0"
        onClick={onNext}
      >
        <ChevronRightIcon className="size-8" strokeWidth={2.2} />
      </Button>
    </div>
  );
}

// ── 流水帳 ──

function LedgerLogTab({
  state,
  monthCursor,
}: {
  state: DailyState;
  monthCursor: IsoDate;
}) {
  const { addLedgerEntry, updateLedgerEntry, deleteLedgerEntry } = useDailyStore();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const entries = monthEntries(state, monthCursor);
  const editing = editingId ? state.ledger.entries.find((e) => e.id === editingId) : undefined;

  const handleSubmit = (input: {
    date: IsoDate;
    categoryId: string | null;
    amount: number;
    type: LedgerEntryType;
    note: string;
  }) => {
    if (editing) {
      updateLedgerEntry(editing.id, input);
      setEditingId(null);
    } else {
      addLedgerEntry(input);
      setShowForm(false);
    }
  };

  return (
    <div className="space-y-4">
      {!showForm && !editing ? (
        <Button onClick={() => setShowForm(true)}>
          <PlusIcon className="size-4" />
          新增一筆
        </Button>
      ) : null}

      {showForm || editing ? (
        <EntryForm
          initial={editing}
          state={state}
          onSubmit={handleSubmit}
          onCancel={() => {
            setShowForm(false);
            setEditingId(null);
          }}
        />
      ) : null}

      {entries.length === 0 ? (
        <Card>
          <EmptyState
            emoji="📝"
            title="這個月還沒有記帳"
            description="按「新增一筆」開始記錄今天的收支。"
          />
        </Card>
      ) : (
        <ul className="space-y-2">
          {entries.map((entry) => (
            <li key={entry.id}>
              <EntryRow
                state={state}
                entry={entry}
                onEdit={() => setEditingId(entry.id)}
                onDelete={() => {
                  if (!window.confirm("確定刪除這筆紀錄？")) return;
                  deleteLedgerEntry(entry.id);
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EntryForm({
  initial,
  state,
  onSubmit,
  onCancel,
}: {
  initial: LedgerEntry | undefined;
  state: DailyState;
  onSubmit: (input: {
    date: IsoDate;
    categoryId: string | null;
    amount: number;
    type: LedgerEntryType;
    note: string;
  }) => void;
  onCancel: () => void;
}) {
  const [type, setType] = useState<LedgerEntryType>(initial?.type ?? "expense");
  const [date, setDate] = useState<IsoDate>(initial?.date ?? todayIso());
  const [categoryId, setCategoryId] = useState<string>(initial?.categoryId ?? "");
  const [amountText, setAmountText] = useState(initial ? String(initial.amount) : "");
  const [note, setNote] = useState(initial?.note ?? "");

  const categories = activeCategories(state, type);

  const submit = () => {
    const amount = Math.max(0, Math.round(Number(amountText) || 0));
    if (amount <= 0) return;
    onSubmit({
      date,
      categoryId: categoryId || null,
      amount,
      type,
      note,
    });
  };

  return (
    <Card className="space-y-4 px-4 py-5 sm:px-5">
      <h2 className="text-base font-semibold text-ink">{initial ? "編輯紀錄" : "新增一筆"}</h2>

      <Segmented
        ariaLabel="收支類型"
        value={type}
        options={TYPE_OPTIONS}
        onChange={(value) => {
          setType(value as LedgerEntryType);
          setCategoryId("");
        }}
      />

      <div className="grid grid-cols-2 gap-3">
        <Field label="日期">
          <TextInput
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        <Field label="金額（元）">
          <TextInput
            type="number"
            inputMode="numeric"
            min={0}
            placeholder="0"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
          />
        </Field>
      </div>

      <Field label="分類">
        <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">未分類</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.emoji} {cat.name}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="備註">
        <TextInput
          placeholder="選填"
          maxLength={100}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          取消
        </Button>
        <Button onClick={submit} disabled={!amountText || Number(amountText) <= 0}>
          {initial ? "儲存" : "記入"}
        </Button>
      </div>
    </Card>
  );
}

function EntryRow({
  state,
  entry,
  onEdit,
  onDelete,
}: {
  state: DailyState;
  entry: LedgerEntry;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const emoji = categoryEmoji(state, entry.categoryId);
  const label = categoryLabel(state, entry.categoryId);
  const day = Number(entry.date.slice(8, 10));

  return (
    <div className="card flex items-center gap-3 px-3 py-2.5">
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-base leading-none"
      >
        {emoji}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-ink">{label}</span>
          {entry.note ? (
            <span className="truncate text-xs text-ink-muted">{entry.note}</span>
          ) : null}
        </div>
        <p className="text-[11px] text-ink-subtle">
          {entry.date.slice(5, 7)}/{day}
        </p>
      </div>
      <span
        className={cn(
          "shrink-0 font-semibold tabular-nums text-sm",
          entry.type === "income" ? "text-accent" : "text-ink",
        )}
      >
        {formatSignedAmount(entry.amount, entry.type)}
      </span>
      <div className="flex shrink-0 items-center">
        <Button
          size="sm"
          variant="ghost"
          aria-label="編輯"
          className="!size-8 !px-0"
          onClick={onEdit}
        >
          <PencilIcon className="size-4" strokeWidth={2} />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label="刪除"
          className="!size-8 !px-0 text-alert"
          onClick={onDelete}
        >
          <TrashIcon className="size-4" strokeWidth={2} />
        </Button>
      </div>
    </div>
  );
}

// ── 帳本 ──

function LedgerCategoriesTab({ state }: { state: DailyState }) {
  const { addLedgerCategory, updateLedgerCategory, deleteLedgerCategory } = useDailyStore();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const editing = editingId ? state.ledger.categories.find((c) => c.id === editingId) : undefined;
  const expenseCats = sortLedgerCategories(
    state.ledger.categories.filter((c) => c.type === "expense"),
  );
  const incomeCats = sortLedgerCategories(
    state.ledger.categories.filter((c) => c.type === "income"),
  );

  return (
    <div className="space-y-4">
      {!showForm && !editing ? (
        <Button onClick={() => setShowForm(true)}>
          <PlusIcon className="size-4" />
          新增分類
        </Button>
      ) : null}

      {showForm || editing ? (
        <CategoryForm
          initial={editing}
          onSubmit={(input) => {
            if (editing) {
              updateLedgerCategory(editing.id, input);
              setEditingId(null);
            } else {
              addLedgerCategory(input);
              setShowForm(false);
            }
          }}
          onCancel={() => {
            setShowForm(false);
            setEditingId(null);
          }}
        />
      ) : null}

      <div className="space-y-4">
        <CategorySection
          title="支出分類"
          categories={expenseCats}
          state={state}
          onEdit={(id) => setEditingId(id)}
          onArchive={(id) => updateLedgerCategory(id, { archived: true })}
          onDelete={(id) => {
            if (!window.confirm("刪除分類後，指向它的紀錄會變成「未分類」，確定嗎？")) return;
            deleteLedgerCategory(id);
          }}
        />
        <CategorySection
          title="收入分類"
          categories={incomeCats}
          state={state}
          onEdit={(id) => setEditingId(id)}
          onArchive={(id) => updateLedgerCategory(id, { archived: true })}
          onDelete={(id) => {
            if (!window.confirm("刪除分類後，指向它的紀錄會變成「未分類」，確定嗎？")) return;
            deleteLedgerCategory(id);
          }}
        />
      </div>
    </div>
  );
}

function CategoryForm({
  initial,
  onSubmit,
  onCancel,
}: {
  initial: LedgerCategory | undefined;
  onSubmit: (input: {
    name: string;
    emoji: string;
    type: LedgerEntryType;
  }) => void;
  onCancel: () => void;
}) {
  const [type, setType] = useState<LedgerEntryType>(initial?.type ?? "expense");
  const [name, setName] = useState(initial?.name ?? "");
  const [emoji, setEmoji] = useState(initial?.emoji ?? "");

  const submit = () => {
    if (!name.trim()) return;
    onSubmit({ name: name.trim(), emoji: emoji.trim(), type });
  };

  return (
    <Card className="space-y-4 px-4 py-5 sm:px-5">
      <h2 className="text-base font-semibold text-ink">
        {initial ? "編輯分類" : "新增分類"}
      </h2>

      <Segmented
        ariaLabel="分類收支類型"
        value={type}
        options={TYPE_OPTIONS}
        onChange={(value) => setType(value as LedgerEntryType)}
      />

      <div className="grid grid-cols-4 gap-3">
        <Field label="圖示">
          <TextInput
            placeholder="🍜"
            maxLength={4}
            value={emoji}
            onChange={(e) => setEmoji(e.target.value)}
            className="text-center"
          />
        </Field>
        <div className="col-span-3">
          <Field label="名稱">
            <TextInput
              placeholder="例如：餐飲"
              maxLength={20}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          取消
        </Button>
        <Button onClick={submit} disabled={!name.trim()}>
          {initial ? "儲存" : "建立"}
        </Button>
      </div>
    </Card>
  );
}

function CategorySection({
  title,
  categories,
  state,
  onEdit,
  onArchive,
  onDelete,
}: {
  title: string;
  categories: LedgerCategory[];
  state: DailyState;
  onEdit: (id: string) => void;
  onArchive: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const active = categories.filter((c) => !c.archived);
  const archived = categories.filter((c) => c.archived);

  if (active.length === 0 && archived.length === 0) return null;

  return (
    <div className="space-y-2">
      <h2 className="px-1 text-sm font-semibold text-ink">{title}</h2>
      {active.length === 0 ? (
        <Card>
          <p className="px-4 py-6 text-center text-[13px] text-ink-muted">
            尚無{title}，按「新增分類」建立。
          </p>
        </Card>
      ) : (
        <ul className="space-y-2">
          {active.map((cat) => {
            const count = state.ledger.entries.filter(
              (e) => e.categoryId === cat.id,
            ).length;
            return (
              <li key={cat.id}>
                <CategoryRow
                  category={cat}
                  entryCount={count}
                  onEdit={() => onEdit(cat.id)}
                  onArchive={() => onArchive(cat.id)}
                  onDelete={() => onDelete(cat.id)}
                />
              </li>
            );
          })}
        </ul>
      )}
      {archived.length > 0 ? (
        <details className="group">
          <summary className="cursor-pointer px-1 text-xs text-ink-subtle">
            已封存（{archived.length}）
          </summary>
          <ul className="mt-2 space-y-2">
            {archived.map((cat) => (
              <li
                key={cat.id}
                className="card flex items-center gap-3 px-4 py-2.5 opacity-70"
              >
                <span aria-hidden className="text-base">
                  {cat.emoji}
                </span>
                <span className="flex-1 truncate text-sm text-ink">{cat.name}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function CategoryRow({
  category,
  entryCount,
  onEdit,
  onArchive,
  onDelete,
}: {
  category: LedgerCategory;
  entryCount: number;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="card flex items-center gap-3 px-3 py-2.5">
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-base leading-none"
      >
        {category.emoji}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-semibold text-ink">{category.name}</h3>
        <p className="text-[11px] text-ink-subtle">{entryCount} 筆紀錄</p>
      </div>
      <div className="flex shrink-0 items-center">
        <Button
          size="sm"
          variant="ghost"
          aria-label="編輯"
          className="!size-8 !px-0"
          onClick={onEdit}
        >
          <PencilIcon className="size-4" strokeWidth={2} />
        </Button>
        <Button size="sm" variant="ghost" className="!h-8 !px-2 text-xs" onClick={onArchive}>
          封存
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label="刪除"
          className="!size-8 !px-0 text-alert"
          onClick={onDelete}
        >
          <TrashIcon className="size-4" strokeWidth={2} />
        </Button>
      </div>
    </div>
  );
}

// ── 花費紀錄曲線 ──

function LedgerCurveTab({ state }: { state: DailyState }) {
  const [range, setRange] = useState<RangeId>("1m");
  const window = useMemo(() => buildRangeWindow(state, range), [state, range]);
  const series = useMemo(
    () => ledgerSpendingSeries(state, window.buckets),
    [state, window.buckets],
  );
  const rangeLabel = RANGE_OPTIONS.find((option) => option.id === range)?.label ?? "";
  const summary = rangeSummary(state, window.from, window.to);

  return (
    <div className="space-y-4">
      <RangeTabs options={RANGE_OPTIONS} value={range} onChange={setRange} ariaLabel="曲線區間" />

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <StatTile label="期間收入" value={formatAmount(summary.income)} unit="元" />
        <StatTile label="期間支出" value={formatAmount(summary.expense)} unit="元" />
        <StatTile label="期間結餘" value={formatAmount(summary.balance)} unit="元" />
      </div>

      <Card className="px-4 py-4 sm:px-5">
        <SectionHeading
          title="花費紀錄曲線"
          description={`${rangeLabel}的每日收支金額，可切換不同區間查看趨勢。`}
        />
        <div className="mt-4">
          <LineChart
            labels={window.buckets.map((bucket) => bucket.label)}
            series={series}
            yMin={0}
            formatValue={(value) => `${formatAmount(Math.round(value))} 元`}
            emptyHint="這段期間還沒有記帳紀錄。"
          />
        </div>
      </Card>
    </div>
  );
}

// ── 年度報表 ──

function LedgerAnnualTab({ state }: { state: DailyState }) {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);

  const total = annualTotal(state, year);
  const reports = annualMonthlyReport(state, year);
  const breakdown = categoryBreakdown(
    state,
    `${year}-01-01`,
    `${year}-12-31`,
    "expense",
  );
  const monthlyChart = ledgerMonthlySeries(state, year);
  const hasData = total.income > 0 || total.expense > 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="text-base font-semibold text-ink">年度報表</h2>
        <div className="flex items-center gap-0.5">
          <Button
            size="sm"
            variant="ghost"
            aria-label="前一年"
            className="size-10 p-0"
            onClick={() => setYear((y) => y - 1)}
          >
            <ChevronLeftIcon className="size-8" strokeWidth={2.2} />
          </Button>
          <span className="min-w-0 px-1 text-center text-[13px] font-medium text-ink">
            {year} 年
          </span>
          <Button
            size="sm"
            variant="ghost"
            aria-label="後一年"
            className="size-10 p-0"
            disabled={year >= currentYear}
            onClick={() => setYear((y) => y + 1)}
          >
            <ChevronRightIcon className="size-8" strokeWidth={2.2} />
          </Button>
        </div>
      </div>

      {hasData ? (
        <>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <StatTile label="年度收入" value={formatAmount(total.income)} unit="元" />
            <StatTile label="年度支出" value={formatAmount(total.expense)} unit="元" />
            <StatTile
              label="年度結餘"
              value={formatAmount(total.balance)}
              unit="元"
              hint={total.balance >= 0 ? "盈餘" : "透支"}
            />
          </div>

          <Card className="px-4 py-4 sm:px-5">
            <SectionHeading title="月收支趨勢" description={`${year} 年每月的收入與支出。`} />
            <div className="mt-4">
              <LineChart
                labels={monthlyChart.labels}
                series={monthlyChart.series}
                yMin={0}
                formatValue={(value) => `${formatAmount(Math.round(value))} 元`}
                emptyHint="這一年還沒有記帳紀錄。"
              />
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <SectionHeading title="每月明細" description={`${year} 年每月的收入、支出與結餘。`} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full caption-bottom text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface-muted">
                    <th className="px-4 py-2.5 text-left text-xs font-medium text-ink-muted sm:px-5">
                      月份
                    </th>
                    <th className="px-3 py-2.5 text-right text-xs font-medium text-ink-muted">
                      收入
                    </th>
                    <th className="px-3 py-2.5 text-right text-xs font-medium text-ink-muted">
                      支出
                    </th>
                    <th className="px-4 py-2.5 text-right text-xs font-medium text-ink-muted sm:px-5">
                      結餘
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((r) => {
                    const hasMonth = r.income > 0 || r.expense > 0;
                    return (
                      <tr
                        key={r.month}
                        className={cn(
                          "border-b border-line transition-colors",
                          hasMonth ? "hover:bg-surface-muted" : "opacity-50",
                        )}
                      >
                        <td className="px-4 py-2.5 text-ink sm:px-5">{r.month} 月</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-accent">
                          {hasMonth ? formatAmount(r.income) : "—"}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                          {hasMonth ? formatAmount(r.expense) : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-ink-muted sm:px-5">
                          {hasMonth ? formatAmount(r.balance) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-surface-muted font-semibold">
                    <td className="px-4 py-2.5 text-ink sm:px-5">合計</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-accent">
                      {formatAmount(total.income)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                      {formatAmount(total.expense)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-ink sm:px-5">
                      {formatAmount(total.balance)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>

          {breakdown.length > 0 ? (
            <Card className="px-4 py-4 sm:px-5">
              <SectionHeading
                title="支出分類排行"
                description={`${year} 年支出金額最大的分類排前面。`}
              />
              <ul className="mt-3 space-y-2">
                {breakdown.map((item) => {
                  const maxAmount = breakdown[0].amount || 1;
                  const percent = Math.round((item.amount / maxAmount) * 100);
                  return (
                    <li key={item.category?.id ?? "__uncategorized__"} className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span aria-hidden className="text-base">
                          {item.category?.emoji ?? "📝"}
                        </span>
                        <span className="flex-1 truncate text-sm text-ink">
                          {item.category?.name ?? "未分類"}
                        </span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                          {formatAmount(item.amount)} 元
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ) : null}
        </>
      ) : (
        <Card>
          <EmptyState
            emoji="📊"
            title={`${year} 年還沒有記帳紀錄`}
            description="開始記帳後，這裡會出現每月收支明細與分類排行。"
          />
        </Card>
      )}
    </div>
  );
}
