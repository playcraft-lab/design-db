-- 把帳號加進可使用名單。在 Supabase → SQL Editor 執行，執行前把兩個〈〉換成真的 email。
-- 只在 Supabase 裡改，改好的內容不要存回 GitHub。
insert into public.app_admins (user_id, role)
select id, case when lower(email) = lower('〈擁有者 email〉') then 'owner' else 'editor' end
from auth.users
where lower(email) in (lower('〈擁有者 email〉'), lower('〈平常使用的 email〉'))
on conflict (user_id) do update set role = excluded.role;

-- 檢查：應該看到兩列，一列 owner、一列 editor
select u.email, a.role from public.app_admins a join auth.users u on u.id = a.user_id;
