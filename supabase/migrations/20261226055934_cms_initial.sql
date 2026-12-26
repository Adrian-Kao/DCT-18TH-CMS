-- DCT 18: mutable drafts, immutable review snapshots, separate public projections.
-- All mutations are transactional commands. Ordinary callers retain their auth.uid().
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default '', active boolean not null default true,
 created_at timestamptz not null default now()
);
create function private.create_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,display_name) values(new.id,left(coalesce(new.raw_user_meta_data->>'display_name',''),100));
 return new;
end $$;
create trigger cms_auth_profile after insert on auth.users for each row execute function private.create_profile();
create table public.platform_roles (user_id uuid primary key references public.profiles(id) on delete cascade, role text not null default 'admin' check(role='admin'));
create table public.groups (id uuid primary key default gen_random_uuid(), name text not null, code text not null unique, created_at timestamptz not null default now());
create table public.group_members (
 user_id uuid not null references public.profiles(id) on delete cascade,
 group_id uuid not null references public.groups(id), role text not null check(role in ('member','leader')), active boolean not null default true,
 primary key(user_id,group_id)
);
create unique index one_active_group_per_user on public.group_members(user_id) where active;
create table public.works (
 id uuid primary key default gen_random_uuid(), group_id uuid not null references public.groups(id),
 slug text not null unique check(slug ~ '^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$'),
 publication_status text not null default 'unpublished' check(publication_status in ('unpublished','published','unlisted')),
 publish_epoch integer not null default 0, created_at timestamptz not null default now()
);
create index works_group on public.works(group_id);
create table public.work_drafts (
 work_id uuid primary key references public.works(id), document jsonb not null,
 revision integer not null default 0, updated_by uuid references public.profiles(id), updated_at timestamptz not null default now()
);
create table public.work_versions (
 id uuid primary key default gen_random_uuid(), work_id uuid not null references public.works(id),
 version integer not null, document jsonb not null, draft_revision integer not null,
 created_by uuid references public.profiles(id), created_at timestamptz not null default now(), unique(work_id,version)
);
create table public.reviews (
 id uuid primary key default gen_random_uuid(), version_id uuid not null unique references public.work_versions(id),
 status text not null default 'pending' check(status in ('pending','approved','rejected','withdrawn')),
 comment text not null default '', reviewer_id uuid references public.profiles(id), reviewed_at timestamptz
);
create table public.published_works (
 work_id uuid primary key references public.works(id), slug text not null unique,
 version_id uuid not null references public.work_versions(id), document jsonb not null,
 image_map jsonb not null, published_at timestamptz not null default now()
);
create table public.assets (
 id uuid primary key default gen_random_uuid(), group_id uuid not null references public.groups(id), name text not null,
 path text not null unique, preview_path text, status text not null default 'uploading' check(status in ('uploading','ready','failed','deleting')),
 bytes bigint not null check(bytes between 1 and 10485760), width integer, height integer,
 created_by uuid references public.profiles(id), created_at timestamptz not null default now()
);
create index assets_group on public.assets(group_id);
create table public.version_assets (version_id uuid not null references public.work_versions(id), asset_id uuid not null references public.assets(id), primary key(version_id,asset_id));
create index version_assets_asset on public.version_assets(asset_id);
create table public.publish_jobs (
 id uuid primary key default gen_random_uuid(), work_id uuid not null references public.works(id), version_id uuid not null references public.work_versions(id),
 status text not null check(status in ('processing','cache_pending','complete','failed')), attempts integer not null default 1,
 token uuid not null default gen_random_uuid(), epoch integer not null, error text,
 created_by uuid references public.profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index one_processing_job on public.publish_jobs(work_id) where status='processing';
create table public.audit_logs (
 id bigint generated always as identity primary key, actor_id uuid references public.profiles(id),
 group_id uuid references public.groups(id), work_id uuid references public.works(id), action text not null,
 detail jsonb not null default '{}', created_at timestamptz not null default now()
);
create index audit_group_time on public.audit_logs(group_id,created_at desc);
create table public.site_settings (id boolean primary key default true check(id), read_only boolean not null default false);
insert into public.site_settings default values;

create function private.is_admin(u uuid default auth.uid()) returns boolean language sql stable security definer set search_path='' as $$
 select u is not null and exists(select 1 from public.profiles p join public.platform_roles r on r.user_id=p.id where p.id=u and p.active)
$$;
create function private.can_group(g uuid, leader_only boolean default false, u uuid default auth.uid()) returns boolean language sql stable security definer set search_path='' as $$
 select u is not null and (private.is_admin(u) or exists(select 1 from public.group_members m join public.profiles p on p.id=m.user_id where p.id=u and p.active and m.group_id=g and m.active and (not leader_only or m.role='leader')))
$$;
create function private.can_work(w uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.works where id=w and private.can_group(group_id))
$$;
create function private.asset_ids(doc jsonb) returns setof uuid language sql immutable set search_path='' as $$
 select distinct (v #>> '{}')::uuid from jsonb_path_query(doc,'$.**.assetId') v where v #>> '{}' <> ''
$$;
create function private.validate_document(doc jsonb,g uuid,complete boolean default false) returns void language plpgsql security definer set search_path='' as $$
declare b jsonb;
begin
 if doc is null or octet_length(doc::text)>800000 or doc->>'schema_version' is distinct from '1' or jsonb_typeof(doc->'meta') is distinct from 'object' or jsonb_typeof(doc#>'{content,content}') is distinct from 'array' then raise exception 'INVALID_DOCUMENT'; end if;
 if jsonb_array_length(doc#>'{content,content}')>100 then raise exception 'TOO_MANY_BLOCKS'; end if;
 for b in select * from jsonb_array_elements(doc#>'{content,content}') loop
  if b->>'type' is null or b->>'type' not in ('Heading','Paragraph','Image','ImageText','ImagePair','Gallery','Team','LinkButton','Spacer') then raise exception 'INVALID_BLOCK'; end if;
  if b->>'type'='LinkButton' and coalesce(b#>>'{props,url}','')<>'' and b#>>'{props,url}' !~ '^(https?://|mailto:)' then raise exception 'INVALID_URL'; end if;
 end loop;
 -- Lock referenced assets: a concurrent delete must wait, then recheck references.
 perform 1 from public.assets a where a.id in (select private.asset_ids(doc)) for share;
 if exists(select 1 from private.asset_ids(doc) x where not exists(select 1 from public.assets a where a.id=x and a.group_id=g and a.status='ready')) then raise exception 'INVALID_ASSET'; end if;
 if complete and (length(trim(coalesce(doc#>>'{meta,title}','')))=0 or length(trim(coalesce(doc#>>'{meta,summary}','')))=0 or coalesce(doc#>>'{meta,cover,assetId}','')='' or coalesce(doc#>>'{meta,hero,assetId}','')='' or jsonb_array_length(doc#>'{content,content}')=0) then raise exception 'INCOMPLETE_DOCUMENT'; end if;
end $$;

-- Default-deny every exposed table, including against Supabase default grants.
do $$ declare t text; begin
 foreach t in array array['profiles','platform_roles','groups','group_members','works','work_drafts','work_versions','reviews','published_works','assets','version_assets','publish_jobs','audit_logs','site_settings'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon, authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
grant select on public.published_works to anon;
grant usage,select on sequence public.audit_logs_id_seq to service_role;
create policy profiles_read on public.profiles for select to authenticated using(id=(select auth.uid()) or private.is_admin() or exists(select 1 from public.group_members m where m.user_id=profiles.id and m.active and private.can_group(m.group_id)));
create policy roles_read on public.platform_roles for select to authenticated using(user_id=(select auth.uid()) or private.is_admin());
create policy groups_read on public.groups for select to authenticated using(private.can_group(id));
create policy members_read on public.group_members for select to authenticated using(private.can_group(group_id));
create policy works_read on public.works for select to authenticated using(private.can_group(group_id));
create policy drafts_read on public.work_drafts for select to authenticated using(private.can_work(work_id));
create policy versions_read on public.work_versions for select to authenticated using(private.can_work(work_id));
create policy reviews_read on public.reviews for select to authenticated using(exists(select 1 from public.work_versions v where v.id=version_id and private.can_work(v.work_id)));
create policy publication_read on public.published_works for select to anon,authenticated using(true);
create policy assets_read on public.assets for select to authenticated using(private.can_group(group_id));
create policy refs_read on public.version_assets for select to authenticated using(exists(select 1 from public.work_versions v where v.id=version_id and private.can_work(v.work_id)));
create policy jobs_read on public.publish_jobs for select to authenticated using(private.can_work(work_id));
create policy logs_read on public.audit_logs for select to authenticated using(private.is_admin() or private.can_group(group_id));
create policy settings_read on public.site_settings for select to authenticated using(private.is_admin());

create function private.command(p_action text,p_args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); w public.works; d public.work_drafts; v public.work_versions; a public.assets; j public.publish_jobs;
 g uuid; target uuid; n integer; result jsonb:='{}'; status_value text;
begin
 if u is null or not exists(select 1 from public.profiles where id=u and active) then raise exception 'FORBIDDEN'; end if;
 if (select read_only from public.site_settings where id) then raise exception 'READ_ONLY'; end if;
 if p_action in ('save','submit','withdraw','unpublish','begin_publish','review') then
  select * into w from public.works where id=(p_args->>'workId')::uuid for update;
  if w.id is null or not private.can_group(w.group_id) then raise exception 'FORBIDDEN'; end if;
  g:=w.group_id;
 end if;
 case p_action
 when 'save' then
  select * into d from public.work_drafts where work_id=w.id for update;
  if d.revision is distinct from (p_args->>'revision')::integer then raise exception 'CONFLICT'; end if;
  perform private.validate_document(p_args->'document',g);
  update public.work_drafts set document=p_args->'document',revision=revision+1,updated_by=u,updated_at=now() where work_id=w.id returning * into d;
  result:=to_jsonb(d);
 when 'submit' then
  if not private.can_group(g,true) then raise exception 'FORBIDDEN'; end if;
  select * into d from public.work_drafts where work_id=w.id for update;
  if d.revision is distinct from (p_args->>'revision')::integer then raise exception 'CONFLICT'; end if;
  if exists(select 1 from public.reviews r join public.work_versions x on r.version_id=x.id where x.work_id=w.id and r.status='pending') then raise exception '已有待審版本，請先撤回或等待審核'; end if;
  perform private.validate_document(d.document,g,true);
  select coalesce(max(version),0)+1 into n from public.work_versions where work_id=w.id;
  insert into public.work_versions(work_id,version,document,draft_revision,created_by) values(w.id,n,d.document,d.revision,u) returning * into v;
  insert into public.version_assets select v.id,x from private.asset_ids(v.document) x;
  insert into public.reviews(version_id) values(v.id);
  result:=to_jsonb(v);
 when 'withdraw' then
  if not private.can_group(g,true) then raise exception 'FORBIDDEN'; end if;
  update public.reviews set status='withdrawn',reviewer_id=u,reviewed_at=now() where version_id=(p_args->>'versionId')::uuid and status='pending' and exists(select 1 from public.work_versions x where x.id=version_id and x.work_id=w.id);
  if not found then raise exception '此版本已不在待審狀態'; end if;
 when 'review' then
  if not private.is_admin() then raise exception 'FORBIDDEN'; end if;
  status_value:=p_args->>'decision';
  if status_value not in ('approved','rejected') or status_value is null then raise exception 'INVALID_DECISION'; end if;
  if status_value='rejected' and length(trim(coalesce(p_args->>'comment','')))=0 then raise exception '請填寫退回意見'; end if;
  update public.reviews set status=status_value,comment=left(coalesce(p_args->>'comment',''),3000),reviewer_id=u,reviewed_at=now()
   where version_id=(p_args->>'versionId')::uuid and status='pending' and exists(select 1 from public.work_versions x where x.id=version_id and x.work_id=w.id);
  if not found then raise exception '此版本已經審核或撤回'; end if;
 when 'unpublish' then
  if not private.is_admin() then raise exception 'FORBIDDEN'; end if;
  delete from public.published_works where work_id=w.id;
  update public.works set publication_status='unlisted',publish_epoch=publish_epoch+1 where id=w.id;
  update public.publish_jobs set status='failed',error='作品已下架，發布工作已取消',updated_at=now() where work_id=w.id and status in ('processing','cache_pending');
 when 'begin_publish' then
  if not private.is_admin() then raise exception 'FORBIDDEN'; end if;
  select x.* into v from public.work_versions x join public.reviews r on r.version_id=x.id where x.id=(p_args->>'versionId')::uuid and x.work_id=w.id and r.status='approved';
  if v.id is null then raise exception '僅能發布已核准的指定版本'; end if;
  perform private.validate_document(v.document,g,true);
  select * into j from public.publish_jobs where work_id=w.id and status='processing' for update;
  if j.id is not null and j.updated_at>now()-interval '10 minutes' then raise exception '發布正在處理，請稍候'; end if;
  if j.id is not null then update public.publish_jobs set status='failed',error='工作逾時，可重試',updated_at=now() where id=j.id; end if;
  if exists(select 1 from public.published_works where work_id=w.id and version_id=v.id) then
   return jsonb_build_object('alreadyPublished',true,'slug',w.slug);
  end if;
  select count(*)+1 into n from public.publish_jobs where work_id=w.id and version_id=v.id;
  insert into public.publish_jobs(work_id,version_id,status,epoch,created_by,attempts) values(w.id,v.id,'processing',w.publish_epoch,u,n) returning * into j;
  result:=to_jsonb(j);
 when 'group' then
  if not private.is_admin() then raise exception 'FORBIDDEN'; end if;
  if length(trim(coalesce(p_args->>'name','')))=0 or length(trim(coalesce(p_args->>'code','')))=0 then raise exception '請填寫組別名稱與代碼'; end if;
  insert into public.groups(name,code) values(left(p_args->>'name',100),left(p_args->>'code',30)) returning id into g;
  insert into public.works(group_id,slug) values(g,p_args->>'slug') returning * into w;
  perform private.validate_document(p_args->'document',g);
  insert into public.work_drafts(work_id,document,updated_by) values(w.id,p_args->'document',u);
  result:=to_jsonb(w);
 when 'account' then
  if not private.is_admin() then raise exception 'FORBIDDEN'; end if;
  target:=(p_args->>'userId')::uuid;
  if target=u then raise exception '不能在此停用或變更自己的管理帳號'; end if;
  if exists(select 1 from public.platform_roles where user_id=target) then raise exception '管理員資格請由資料庫管理者維護'; end if;
  update public.profiles set active=coalesce((p_args->>'active')::boolean,true),display_name=left(coalesce(p_args->>'displayName',display_name),100) where id=target;
  if not found then raise exception '帳號不存在'; end if;
  update public.group_members set active=false where user_id=target;
  g:=nullif(p_args->>'groupId','')::uuid;
  if g is not null then
   insert into public.group_members(user_id,group_id,role,active) values(target,g,p_args->>'role',true) on conflict(user_id,group_id) do update set role=excluded.role,active=true;
  end if;
 when 'reserve_asset' then
  g:=(p_args->>'groupId')::uuid;
  if not private.can_group(g) then raise exception 'FORBIDDEN'; end if;
  perform 1 from public.groups where id=g for update;
  if (select count(*) from public.assets where group_id=g and status in ('ready','uploading'))>=300 or (select coalesce(sum(bytes),0) from public.assets where group_id=g and status in ('ready','uploading'))+(p_args->>'bytes')::bigint>1073741824 then raise exception '本組素材已達 300 張或 1 GB 額度'; end if;
  target:=gen_random_uuid();
  insert into public.assets(id,group_id,name,path,bytes,created_by) values(target,g,left(p_args->>'name',200),g::text||'/'||target::text||'/original',(p_args->>'bytes')::bigint,u) returning * into a;
  result:=to_jsonb(a);
 when 'delete_asset' then
  select * into a from public.assets where id=(p_args->>'assetId')::uuid for update;
  if a.id is null or not private.can_group(a.group_id) then raise exception 'FORBIDDEN'; end if;
  g:=a.group_id;
  if exists(select 1 from public.version_assets where asset_id=a.id) or exists(select 1 from public.work_drafts dr join public.works wk on wk.id=dr.work_id where wk.group_id=g and a.id in (select private.asset_ids(dr.document))) then raise exception '素材仍被草稿或保留版本引用，無法刪除'; end if;
  update public.assets set status='deleting' where id=a.id;
  result:=to_jsonb(a);
 else raise exception 'UNKNOWN_ACTION';
 end case;
 insert into public.audit_logs(actor_id,group_id,work_id,action,detail) values(u,g,w.id,p_action,jsonb_build_object('versionId',p_args->>'versionId','userId',p_args->>'userId','assetId',p_args->>'assetId','revision',d.revision));
 return result;
end $$;

-- Service-only operations handle verified image data and the final atomic switch.
create function private.service_command(p_action text,p_args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.assets; j public.publish_jobs; w public.works; v public.work_versions; u uuid:=(p_args->>'actorId')::uuid;
begin
 if (select read_only from public.site_settings where id) then raise exception 'READ_ONLY'; end if;
 case p_action
 when 'finish_asset' then
  select * into a from public.assets where id=(p_args->>'assetId')::uuid for update;
  if a.id is null or a.status<>'uploading' or not private.can_group(a.group_id,false,u) then raise exception 'FORBIDDEN'; end if;
  update public.assets set status='ready',preview_path=a.group_id::text||'/'||a.id::text||'/preview.webp',bytes=(p_args->>'bytes')::bigint,width=(p_args->>'width')::integer,height=(p_args->>'height')::integer where id=a.id;
 when 'fail_asset' then
  update public.assets set status='failed' where id=(p_args->>'assetId')::uuid and status='uploading';
 when 'remove_asset' then
  -- Retain a tombstone until any outstanding signed upload token has expired.
  -- Cleanup later removes files again before deleting the row.
  delete from public.assets where id=(p_args->>'assetId')::uuid and status in ('deleting','failed') and created_at < now()-interval '24 hours';
 when 'finish_publish' then
  -- Acquire locks in the same order as user commands.
  select * into w from public.works where id=(select work_id from public.publish_jobs where id=(p_args->>'jobId')::uuid) for update;
  select * into j from public.publish_jobs where id=(p_args->>'jobId')::uuid for update;
  if j.id is null or j.status<>'processing' or j.token is distinct from (p_args->>'token')::uuid or j.epoch<>w.publish_epoch or not private.is_admin(u) then raise exception 'FORBIDDEN_OR_STALE_JOB'; end if;
  select x.* into v from public.work_versions x join public.reviews r on r.version_id=x.id where x.id=j.version_id and r.status='approved';
  if v.id is null then raise exception 'NOT_APPROVED'; end if;
  perform private.validate_document(v.document,w.group_id,true);
  if exists(select 1 from private.asset_ids(v.document) x where not (p_args->'imageMap' ? x::text)) then raise exception 'MISSING_PUBLIC_IMAGE'; end if;
  insert into public.published_works(work_id,slug,version_id,document,image_map) values(w.id,w.slug,v.id,v.document,p_args->'imageMap')
   on conflict(work_id) do update set version_id=excluded.version_id,document=excluded.document,image_map=excluded.image_map,published_at=now();
  update public.works set publication_status='published',publish_epoch=publish_epoch+1 where id=w.id;
  update public.publish_jobs set status='cache_pending',updated_at=now(),error=null where id=j.id;
  insert into public.audit_logs(actor_id,group_id,work_id,action,detail) values(u,w.group_id,w.id,'published',jsonb_build_object('versionId',v.id,'jobId',j.id));
  return jsonb_build_object('slug',w.slug);
 when 'complete_job' then
  if not private.is_admin(u) then raise exception 'FORBIDDEN'; end if;
  update public.publish_jobs set status='complete',updated_at=now(),error=null where id=(p_args->>'jobId')::uuid and status='cache_pending';
 when 'fail_job' then
  update public.publish_jobs set status='failed',error=left(p_args->>'error',2000),updated_at=now() where id=(p_args->>'jobId')::uuid and token=(p_args->>'token')::uuid and status='processing';
 when 'attach_invite' then
  if not private.is_admin(u) then raise exception 'FORBIDDEN'; end if;
  insert into public.profiles(id,display_name) values((p_args->>'userId')::uuid,left(p_args->>'displayName',100)) on conflict(id) do nothing;
  insert into public.group_members(user_id,group_id,role) values((p_args->>'userId')::uuid,(p_args->>'groupId')::uuid,p_args->>'role');
  insert into public.audit_logs(actor_id,group_id,action,detail) values(u,(p_args->>'groupId')::uuid,'invite',jsonb_build_object('userId',p_args->>'userId'));
 else raise exception 'UNKNOWN_SERVICE_ACTION';
 end case;
 return '{}';
end $$;
create function public.cms_command(p_action text,p_args jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.command(p_action,p_args) $$;
create function public.cms_service(p_action text,p_args jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.service_command(p_action,p_args) $$;

revoke all on all functions in schema private from public,anon,authenticated;
revoke all on function public.cms_command(text,jsonb),public.cms_service(text,jsonb) from public,anon,authenticated;
grant execute on function private.is_admin(uuid),private.can_group(uuid,boolean,uuid),private.can_work(uuid),private.command(text,jsonb) to authenticated;
grant execute on function public.cms_command(text,jsonb) to authenticated;
grant execute on function private.service_command(text,jsonb),public.cms_service(text,jsonb) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('private-assets','private-assets',false,10485760,array['image/jpeg','image/png','image/webp']),
 ('published-assets','published-assets',true,10485760,array['image/webp'])
on conflict(id) do nothing;
create policy cms_private_read on storage.objects for select to authenticated using(
 bucket_id='private-assets' and exists(select 1 from public.assets a where a.status='ready' and (a.path=storage.objects.name or a.preview_path=storage.objects.name) and private.can_group(a.group_id))
);
-- No client INSERT/UPDATE/DELETE storage policies: upload tokens are issued only
-- for reserved unique paths; only verified files become selectable as assets.
