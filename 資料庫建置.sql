-- 資料庫建置（Supabase → SQL Editor 貼上後按 Run，可重複執行，不會刪資料）
-- 規則：所有資料表都開保護（RLS），只有登入且在 app_admins 名單裡的帳號能讀寫。
-- 不可以在這個檔案寫入真實的 email、姓名或任何個資。

-- ── 1. 誰可以用 ─────────────────────────────
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'editor' check (role in ('owner','editor')),
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;
grant select on public.app_admins to authenticated;
drop policy if exists admins_read_self on public.app_admins;
create policy admins_read_self on public.app_admins for select to authenticated
  using (user_id = (select auth.uid()));
-- 名單只能在 Supabase 後台改，網頁沒有新增或修改名單的權限。

create or replace function public.is_app_admin() returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from public.app_admins where user_id = (select auth.uid()));
$$;
revoke all on function public.is_app_admin() from public, anon;
grant execute on function public.is_app_admin() to authenticated;

create or replace function public.touch_row() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
revoke all on function public.touch_row() from public, anon;

-- ── 2. 遊戲設計資料庫 ───────────────────────
create table if not exists public.game_characters (
  id text primary key, name text not null, image text, kind text, look text, personality text,
  secret text, action text, lines text, status text, game text, by text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by uuid
);
create table if not exists public.game_puzzles (
  id text primary key, name text not null, image text, place text, play text, hints text, answer text,
  subject text, topic text, home text, status text, game text, by text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by uuid
);
create table if not exists public.game_playtests (
  id text primary key, stuck text not null, wish text, image text, tester text, device text, feeling text,
  status text, played_on text, game text, by text, example boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by uuid
);
create table if not exists public.game_character_puzzle (
  character_id text not null references public.game_characters(id) on delete cascade,
  puzzle_id text not null references public.game_puzzles(id) on delete cascade,
  primary key (character_id, puzzle_id)
);
create table if not exists public.game_playtest_puzzle (
  playtest_id text not null references public.game_playtests(id) on delete cascade,
  puzzle_id text not null references public.game_puzzles(id) on delete cascade,
  primary key (playtest_id, puzzle_id)
);
create table if not exists public.game_playtest_character (
  playtest_id text not null references public.game_playtests(id) on delete cascade,
  character_id text not null references public.game_characters(id) on delete cascade,
  primary key (playtest_id, character_id)
);

-- ── 3. 道具服資料庫（打版紀錄、圖片建模紀錄）──
create table if not exists public.costume_records (
  id text primary key, kind text not null check (kind in ('draft','model')), name text not null,
  at bigint not null, s text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by uuid
);

-- ── 4. 設定（填寫人名字、遊戲名稱等，只存雲端）──
create table if not exists public.app_settings (
  key text primary key, value jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by uuid
);

-- ── 5. 每張表統一開保護 ─────────────────────
do $$
declare t text;
begin
  foreach t in array array['game_characters','game_puzzles','game_playtests','game_character_puzzle',
    'game_playtest_puzzle','game_playtest_character','costume_records','app_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format('create policy admin_all on public.%I for all to authenticated using ((select public.is_app_admin())) with check ((select public.is_app_admin()))', t);
  end loop;
  foreach t in array array['game_characters','game_puzzles','game_playtests','costume_records','app_settings'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before insert or update on public.%I for each row execute function public.touch_row()', t);
  end loop;
end $$;

-- ── 6. 圖片空間（不公開，要登入才看得到）────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('game-images', 'game-images', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists game_images_admin on storage.objects;
create policy game_images_admin on storage.objects for all to authenticated
  using (bucket_id = 'game-images' and (select public.is_app_admin()))
  with check (bucket_id = 'game-images' and (select public.is_app_admin()));
