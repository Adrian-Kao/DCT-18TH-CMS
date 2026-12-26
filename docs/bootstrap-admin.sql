-- Replace ONLY the Email value, then run once in Supabase SQL Editor.
-- This cannot be called from a browser. Keep platform_roles admin-managed.
do $$
declare admin_id uuid;
begin
 select id into admin_id from auth.users where email = 'adrian950125@gmail.com';
 if admin_id is null then raise exception '請先在 Supabase Auth 建立並確認此 Email 帳號、加入白名單，再替換 Email'; end if;
 insert into public.profiles(id,display_name,active) values(admin_id,'網站管理員',true)
 on conflict(id) do update set active=true;
 insert into public.platform_roles(user_id) values(admin_id) on conflict do nothing;
end $$;
