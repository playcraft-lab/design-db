-- 讓遊戲讀取「正在使用的那一份劇本」（Supabase → SQL Editor 貼上後按 Run，可重複執行，不會改動或刪除任何資料）
-- 使用者 2027-01-01 同意：只開放這一份。草稿、保存的版本、道具服和其他資料，仍然要登入才看得到。
--
-- 做了什麼：新增一個「查詢窗口」active_game_script。沒登入的遊戲只能問「這款遊戲現在用哪份劇本」，
-- 窗口只看 app_settings 裡 gamescriptlive:遊戲代號 這一列，其他列一律不回答。沒有選用時回傳空的（null）。
-- 只給人看的註記（角色的長相說明、個性、祕密，場景說明，整份的備註）在這裡就拿掉，遊戲和外面的人都讀不到。
-- 所有資料表本身仍然不公開，這裡沒有開放任何資料表。
create or replace function public.active_game_script(p_game text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select (s.value -> 'script') - 'note' || jsonb_build_object(
    'characters', (select coalesce(jsonb_agg(c.v - array['look', 'personality', 'secret'] order by c.n), '[]')
      from jsonb_array_elements(case when jsonb_typeof(s.value #> '{script,characters}') = 'array' then s.value #> '{script,characters}' else '[]' end) with ordinality c(v, n) where jsonb_typeof(c.v) = 'object'),
    'scenes', (select coalesce(jsonb_agg(c.v - 'about' order by c.n), '[]')
      from jsonb_array_elements(case when jsonb_typeof(s.value #> '{script,scenes}') = 'array' then s.value #> '{script,scenes}' else '[]' end) with ordinality c(v, n) where jsonb_typeof(c.v) = 'object'))
  from public.app_settings s
  where p_game ~ '^[a-z0-9-]{1,60}$'
    and s.key = 'gamescriptlive:' || p_game
    and s.value -> 'script' ->> 'format' = 'game-script'
    and s.value -> 'script' ->> 'gameId' = p_game;
$$;
revoke all on function public.active_game_script(text) from public;
grant execute on function public.active_game_script(text) to anon, authenticated;
notify pgrst, 'reload schema';

-- 復原（不想再公開時）：只貼下面這一行並拿掉最前面的兩個減號，再按 Run。遊戲就讀不到，資料都還在。
-- drop function if exists public.active_game_script(text);
