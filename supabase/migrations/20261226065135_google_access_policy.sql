-- Server .env is the source of truth. Authenticated clients cannot alter this
-- table or the sync RPC, and cannot bypass the Google gate by calling Supabase.
create table private.google_allowlist (
 email text primary key check (email=lower(email) and position('@' in email)>1)
);
create table private.google_access_state (
 id boolean primary key default true check(id), valid_until timestamptz not null
);
alter table private.google_allowlist enable row level security;
alter table private.google_access_state enable row level security;
revoke all on private.google_allowlist,private.google_access_state from public,anon,authenticated;
insert into private.google_access_state values(true,'-infinity');

create function private.sync_google_allowlist(p_emails text[]) returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if p_emails is null or cardinality(p_emails)>1000 or exists(select 1 from unnest(p_emails) e where e is null or e !~ '^[^\s@*]+@[^\s@*]+\.[^\s@*]+$') then raise exception 'INVALID_ALLOWLIST'; end if;
 perform 1 from private.google_access_state where id for update;
 delete from private.google_allowlist where email not in (select lower(trim(e)) from unnest(p_emails) e);
 insert into private.google_allowlist select distinct lower(trim(e)) from unnest(p_emails) e on conflict do nothing;
 update private.google_access_state set valid_until=now()+interval '10 minutes' where id;
 select count(*) into n from private.google_allowlist;
 return n;
end $$;
create function public.cms_sync_google_allowlist(p_emails text[]) returns integer language sql security invoker set search_path='' as $$ select private.sync_google_allowlist(p_emails) $$;
revoke all on function private.sync_google_allowlist(text[]),public.cms_sync_google_allowlist(text[]) from public,anon,authenticated;
grant execute on function private.sync_google_allowlist(text[]),public.cms_sync_google_allowlist(text[]) to service_role;

create function private.is_allowed_google(u uuid default auth.uid()) returns boolean language sql stable security definer set search_path='' as $$
 select u is not null and exists(
  select 1 from auth.users au
  join private.google_allowlist al on al.email=lower(au.email)
  join auth.identities i on i.user_id=au.id and i.provider='google'
  where au.id=u and au.email_confirmed_at is not null
   and lower(i.identity_data->>'email')=lower(au.email)
   and i.identity_data->>'email_verified'='true'
   and exists(select 1 from private.google_access_state where id and valid_until>now())
 )
$$;
revoke all on function private.is_allowed_google(uuid) from public,anon,authenticated;
grant execute on function private.is_allowed_google(uuid) to authenticated;

create or replace function private.is_admin(u uuid default auth.uid()) returns boolean language sql stable security definer set search_path='' as $$
 select private.is_allowed_google(u) and exists(select 1 from public.profiles p join public.platform_roles r on r.user_id=p.id where p.id=u and p.active)
$$;
create or replace function private.can_group(g uuid,leader_only boolean default false,u uuid default auth.uid()) returns boolean language sql stable security definer set search_path='' as $$
 select private.is_allowed_google(u) and (private.is_admin(u) or exists(select 1 from public.group_members m join public.profiles p on p.id=m.user_id where p.id=u and p.active and m.group_id=g and m.active and (not leader_only or m.role='leader')))
$$;

drop policy profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using(private.is_allowed_google() and (id=(select auth.uid()) or private.is_admin() or exists(select 1 from public.group_members m where m.user_id=profiles.id and m.active and private.can_group(m.group_id))));
drop policy roles_read on public.platform_roles;
create policy roles_read on public.platform_roles for select to authenticated using(private.is_allowed_google() and (user_id=(select auth.uid()) or private.is_admin()));

-- Every mutating branch in the existing private.command checks can_group or
-- is_admin. The wrappers below also explicitly reject a stale/non-Google user.
create function private.google_command(p_action text,p_args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not private.is_allowed_google() then raise exception 'FORBIDDEN_GOOGLE_ACCOUNT'; end if;
 return private.command(p_action,p_args);
end $$;
revoke all on function private.google_command(text,jsonb) from public,anon,authenticated;
grant execute on function private.google_command(text,jsonb) to authenticated;
revoke execute on function private.command(text,jsonb) from authenticated;
create or replace function public.cms_command(p_action text,p_args jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.google_command(p_action,p_args) $$;
