-- 個人流水記帳功能：帳本分類與流水帳。
--
-- 對應 DailyState.ledger（src/lib/types.ts 的 LedgerState）。
-- 未登入時 App 仍走 localStorage（src/lib/storage.ts）；登入後 src/lib/supabase-sync.ts
-- 會把本機資料同步進這兩張表，之後每次修改鏡射過去。
--
-- 與 routines／routine_checks 同一套模式：每張表 user_id + RLS `auth.uid() = user_id`，
-- 前端用 anon client 直接讀寫本人的資料。

-- ─────────────────────────────────────────────
-- ledger_categories：帳本分類（收入／支出），對應 LedgerCategory。
-- ─────────────────────────────────────────────
create table if not exists public.ledger_categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  emoji       text not null default '',
  type        text not null check (type in ('income', 'expense')),
  archived    boolean not null default false,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists ledger_categories_user_id_idx on public.ledger_categories (user_id);

alter table public.ledger_categories enable row level security;

create policy "ledger_categories_all_own" on public.ledger_categories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create trigger ledger_categories_updated_at
  before update on public.ledger_categories
  for each row execute function public.set_updated_at();


-- ─────────────────────────────────────────────
-- ledger_entries：流水帳，對應 LedgerEntry。
-- category_id 為 null 表示未分類；刪除分類時由前端將對應 entry 的 category_id 改為 null，
-- 不用 on delete cascade 以免刪掉分類就丟失歷史紀錄。
-- ─────────────────────────────────────────────
create table if not exists public.ledger_entries (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  date         date not null,
  category_id  uuid references public.ledger_categories(id) on delete set null,
  amount       integer not null default 0,
  type         text not null check (type in ('income', 'expense')),
  note         text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists ledger_entries_user_id_idx on public.ledger_entries (user_id);
create index if not exists ledger_entries_user_date_idx on public.ledger_entries (user_id, date desc);

alter table public.ledger_entries enable row level security;

create policy "ledger_entries_all_own" on public.ledger_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create trigger ledger_entries_updated_at
  before update on public.ledger_entries
  for each row execute function public.set_updated_at();
