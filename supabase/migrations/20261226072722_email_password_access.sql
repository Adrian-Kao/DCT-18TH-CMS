-- Preserve existing accounts, group memberships and content. Auth credentials
-- remain managed by Supabase; CMS only checks confirmed Email + exact allowlist.
alter table private.google_allowlist rename to email_allowlist;
alter table private.google_access_state rename to email_access_state;
update private.email_access_state set valid_until='-infinity';

create function private.sync_email_allowlist(p_emails text[]) returns integer
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if p_emails is null or cardinality(p_emails)>1000 or exists(select 1 from unnest(p_emails) e where e is null or e !~ '^[^\s@*]+@[^\s@*]+\.[^\s@*]+$') then raise exception 'INVALID_ALLOWLIST'; end if;
 perform 1 from private.email_access_state where id for update;
 delete from private.email_allowlist where email not in (select lower(trim(e)) from unnest(p_emails) e);
 insert into private.email_allowlist select distinct lower(trim(e)) from unnest(p_emails) e on conflict do nothing;
 update private.email_access_state set valid_until=now()+interval '10 minutes' where id;
 select count(*) into n from private.email_allowlist;
 return n;
end $$;
create function public.cms_sync_email_allowlist(p_emails text[]) returns integer
language sql security invoker set search_path='' as $$ select private.sync_email_allowlist(p_emails) $$;
revoke all on function private.sync_email_allowlist(text[]),public.cms_sync_email_allowlist(text[]) from public,anon,authenticated;
grant execute on function private.sync_email_allowlist(text[]),public.cms_sync_email_allowlist(text[]) to service_role;

create function private.is_allowed_email(u uuid default auth.uid()) returns boolean
language sql stable security definer set search_path='' as $$
 select u is not null and exists(
  select 1 from auth.users au
  join private.email_allowlist al on al.email=lower(au.email)
  where au.id=u and au.email_confirmed_at is not null
   and exists(select 1 from private.email_access_state where id and valid_until>now())
 )
$$;
revoke all on function private.is_allowed_email(uuid) from public,anon,authenticated;
grant execute on function private.is_allowed_email(uuid) to authenticated;

create or replace function private.is_admin(u uuid default auth.uid()) returns boolean language sql stable security definer set search_path='' as $$
 select private.is_allowed_email(u) and exists(select 1 from public.profiles p join public.platform_roles r on r.user_id=p.id where p.id=u and p.active)
$$;
create or replace function private.can_group(g uuid,leader_only boolean default false,u uuid default auth.uid()) returns boolean language sql stable security definer set search_path='' as $$
 select private.is_allowed_email(u) and (private.is_admin(u) or exists(select 1 from public.group_members m join public.profiles p on p.id=m.user_id where p.id=u and p.active and m.group_id=g and m.active and (not leader_only or m.role='leader')))
$$;
drop policy profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using(private.is_allowed_email() and (id=(select auth.uid()) or private.is_admin() or exists(select 1 from public.group_members m where m.user_id=profiles.id and m.active and private.can_group(m.group_id))));
drop policy roles_read on public.platform_roles;
create policy roles_read on public.platform_roles for select to authenticated using(private.is_allowed_email() and (user_id=(select auth.uid()) or private.is_admin()));

create function private.email_command(p_action text,p_args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not private.is_allowed_email() then raise exception 'FORBIDDEN_EMAIL_ACCOUNT'; end if;
 -- p_action selects fixed CASE branches. p_args are values, never SQL text.
 return private.command(p_action,p_args);
end $$;
revoke all on function private.email_command(text,jsonb) from public,anon,authenticated;
grant execute on function private.email_command(text,jsonb) to authenticated;
create or replace function public.cms_command(p_action text,p_args jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.email_command(p_action,p_args) $$;

-- Old deployments must not refresh the previous Google policy after migration.
drop function private.google_command(text,jsonb);
drop function private.is_allowed_google(uuid);
drop function public.cms_sync_google_allowlist(text[]);
drop function private.sync_google_allowlist(text[]);
