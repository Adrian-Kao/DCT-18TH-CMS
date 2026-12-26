import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { demoDraft, demoAssetId } from "../src/lib/demo";
import { emptyDocument } from "../src/lib/content";

const admin = "20000000-0000-4000-8000-000000000001";
const leader = "20000000-0000-4000-8000-000000000002";
const member = "20000000-0000-4000-8000-000000000003";
const outsider = "20000000-0000-4000-8000-000000000004";
const uninvited = "20000000-0000-4000-8000-000000000005";
const group = "30000000-0000-4000-8000-000000000001";
const otherGroup = "30000000-0000-4000-8000-000000000002";
const work = "40000000-0000-4000-8000-000000000001";
const otherWork = "40000000-0000-4000-8000-000000000002";
let db: PGlite;
let versionId: string;
let job: { id: string; token: string };
const document = structuredClone(demoDraft.document);
async function asUser<T>(
  user: string | null,
  query: string,
  params: unknown[] = [],
  role = "authenticated",
) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      user || "",
    ]);
    return tx.query<T>(query, params);
  });
}
async function cmd(
  user: string,
  action: string,
  args: Record<string, unknown>,
) {
  const result = await asUser<{ value: Record<string, unknown> }>(
    user,
    "select public.cms_command($1,$2::jsonb) as value",
    [action, JSON.stringify(args)],
  );
  return result.rows[0].value;
}
async function service(action: string, args: Record<string, unknown>) {
  const result = await asUser<{ value: Record<string, unknown> }>(
    null,
    "select public.cms_service($1,$2::jsonb) as value",
    [action, JSON.stringify(args)],
    "service_role",
  );
  return result.rows[0].value;
}
async function syncList(ids = [admin, leader, member, outsider, uninvited]) {
  await asUser(
    null,
    "select public.cms_sync_email_allowlist($1::text[])",
    [ids.map((id) => id + "@example.com")],
    "service_role",
  );
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}');
    create table auth.identities(id uuid default gen_random_uuid(),user_id uuid,provider text,identity_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth,public,storage to anon,authenticated,service_role;
    grant execute on function auth.uid() to anon,authenticated,service_role;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant select on storage.objects to anon,authenticated;
  `);
  for (const file of readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  for (const id of [admin, leader, member, outsider, uninvited]) {
    await db.query(
      "insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",
      [id, id + "@example.com"],
    );
    await db.query(
      "insert into auth.identities(user_id,provider,identity_data) values($1,'email',$2)",
      [id, { email: id + "@example.com", email_verified: true }],
    );
  }
  await syncList();
  await db.query("insert into platform_roles(user_id) values($1)", [admin]);
  await db.query(
    "insert into groups(id,name,code) values($1,'第一組','G01'),($2,'第二組','G02')",
    [group, otherGroup],
  );
  await db.query(
    "insert into group_members values($1,$4,'leader',true),($2,$4,'member',true),($3,$5,'member',true)",
    [leader, member, outsider, group, otherGroup],
  );
  await db.query(
    "insert into works(id,group_id,slug) values($1,$2,'1'),($3,$4,'2')",
    [work, group, otherWork, otherGroup],
  );
  await db.query(
    "insert into assets(id,group_id,name,path,preview_path,status,bytes,width,height) values($1,$2,'image.webp','original','preview.webp','ready',100,100,100)",
    [demoAssetId, group],
  );
  await db.query(
    "insert into work_drafts(work_id,document) values($1,$2),($3,$4)",
    [work, document, otherWork, emptyDocument("其他組")],
  );
  await db.query(
    "insert into storage.objects(bucket_id,name) values('private-assets','preview.webp'),('private-assets','unverified')",
  );
});
afterAll(async () => {
  await db?.close();
});
describe("database authorization and workflow against real PostgreSQL (PGlite)", () => {
  it("enforces Email allowlist, verification and expiry even through direct Supabase access", async () => {
    await expect(
      asUser(member, "select public.cms_sync_email_allowlist('{}'::text[])"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(member, "select private.command('save','{}')"),
    ).rejects.toThrow(/permission denied/);
    await syncList([admin, leader, outsider, uninvited]);
    expect(
      (await asUser(member, "select * from work_drafts")).rows,
    ).toHaveLength(0);
    expect(
      (await asUser(member, "select * from storage.objects")).rows,
    ).toHaveLength(0);
    await expect(
      cmd(member, "save", { workId: work, revision: 0, document }),
    ).rejects.toThrow(/FORBIDDEN_EMAIL/);
    await syncList();
    await db.query(
      "update auth.users set email_confirmed_at=null where id=$1",
      [member],
    );
    expect(
      (await asUser(member, "select * from work_drafts")).rows,
    ).toHaveLength(0);
    await db.query(
      "update auth.users set email_confirmed_at=now() where id=$1",
      [member],
    );
    await db.exec(
      "update private.email_access_state set valid_until=now()-interval '1 second'",
    );
    expect((await asUser(admin, "select * from works")).rows).toHaveLength(0);
    await syncList();
    expect(
      (await asUser(member, "select * from work_drafts")).rows,
    ).toHaveLength(1);
    await syncList([]);
    expect((await asUser(admin, "select * from works")).rows).toHaveLength(0);
    await syncList();
  });
  it("enables RLS on every application table", async () => {
    const { rows } = await db.query<{ relname: string }>(
      "select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and relkind='r' and not relrowsecurity",
    );
    expect(rows).toEqual([]);
  });
  it("anonymous visitors can read only the public projection", async () => {
    expect(
      (await asUser(null, "select * from published_works", [], "anon")).rows,
    ).toHaveLength(0);
    await expect(
      asUser(null, "select * from work_drafts", [], "anon"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(null, "select public.cms_command('group','{}')", [], "anon"),
    ).rejects.toThrow(/permission denied/);
  });
  it("isolates drafts and private storage by current membership", async () => {
    expect(
      (await asUser(member, "select * from work_drafts")).rows,
    ).toHaveLength(1);
    expect(
      (
        await asUser(outsider, "select * from work_drafts where work_id=$1", [
          work,
        ])
      ).rows,
    ).toHaveLength(0);
    expect(
      (await asUser(admin, "select * from work_drafts")).rows,
    ).toHaveLength(2);
    expect(
      (await asUser(uninvited, "select * from work_drafts")).rows,
    ).toHaveLength(0);
    expect(
      (await asUser(member, "select * from storage.objects")).rows,
    ).toHaveLength(1);
    expect(
      (await asUser(outsider, "select * from storage.objects")).rows,
    ).toHaveLength(0);
  });
  it("denies direct role, publication, version and draft writes", async () => {
    for (const table of [
      "platform_roles",
      "group_members",
      "published_works",
      "work_versions",
      "work_drafts",
      "assets",
      "reviews",
    ]) {
      await expect(asUser(member, `delete from ${table}`)).rejects.toThrow(
        /permission denied/,
      );
    }
    await expect(
      asUser(member, "select public.cms_service('finish_asset','{}')"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(member, "select private.service_command('finish_asset','{}')"),
    ).rejects.toThrow(/permission denied/);
  });
  it("allows a member to save and rejects stale revisions and cross-group saves", async () => {
    const result = await cmd(member, "save", {
      workId: work,
      revision: 0,
      document,
    });
    expect(result.revision).toBe(1);
    await expect(
      cmd(leader, "save", { workId: work, revision: 0, document }),
    ).rejects.toThrow(/CONFLICT/);
    await expect(
      cmd(outsider, "save", { workId: work, revision: 1, document }),
    ).rejects.toThrow(/FORBIDDEN/);
  });
  it("validates asset ownership even through a direct RPC call", async () => {
    const invalid = structuredClone(document);
    invalid.meta.cover.assetId = "10000000-0000-4000-8000-000000000099";
    await expect(
      cmd(leader, "save", { workId: work, revision: 1, document: invalid }),
    ).rejects.toThrow(/INVALID_ASSET/);
    await expect(
      cmd(member, "save", { workId: otherWork, revision: 0, document }),
    ).rejects.toThrow(/FORBIDDEN/);
  });
  it("restricts submission to leaders and creates immutable snapshots", async () => {
    await expect(
      cmd(member, "submit", { workId: work, revision: 1 }),
    ).rejects.toThrow(/FORBIDDEN/);
    const result = await cmd(leader, "submit", { workId: work, revision: 1 });
    versionId = result.id as string;
    expect(result.version).toBe(1);
    expect(
      (await asUser(member, "select * from version_assets")).rows,
    ).toHaveLength(1);
    await expect(
      cmd(leader, "submit", { workId: work, revision: 1 }),
    ).rejects.toThrow(/已有待審/);
    const changed = structuredClone(document);
    changed.meta.title = "尚未公開的新稿";
    await cmd(member, "save", { workId: work, revision: 1, document: changed });
    const { rows } = await asUser<{ document: typeof document }>(
      member,
      "select document from work_versions where id=$1",
      [versionId],
    );
    expect(rows[0].document.meta.title).toBe(document.meta.title);
  });
  it("prevents deleting assets used by drafts or retained snapshots", async () => {
    await expect(
      cmd(member, "delete_asset", { assetId: demoAssetId }),
    ).rejects.toThrow(/引用/);
  });
  it("requires approval and administrator identity before publishing", async () => {
    await expect(
      cmd(leader, "review", { workId: work, versionId, decision: "approved" }),
    ).rejects.toThrow(/FORBIDDEN/);
    await expect(
      cmd(admin, "begin_publish", { workId: work, versionId }),
    ).rejects.toThrow(/核准/);
    await expect(
      cmd(admin, "review", {
        workId: work,
        versionId,
        decision: "rejected",
        comment: "",
      }),
    ).rejects.toThrow(/退回意見/);
    await cmd(admin, "review", {
      workId: work,
      versionId,
      decision: "approved",
    });
    await expect(
      cmd(leader, "withdraw", { workId: work, versionId }),
    ).rejects.toThrow(/待審/);
    job = (await cmd(admin, "begin_publish", {
      workId: work,
      versionId,
    })) as typeof job;
    await expect(
      cmd(admin, "begin_publish", { workId: work, versionId }),
    ).rejects.toThrow(/正在處理/);
  });
  it("switches the exact approved snapshot only after every image is prepared", async () => {
    await expect(
      service("finish_publish", {
        actorId: admin,
        jobId: job.id,
        token: job.token,
        imageMap: {},
      }),
    ).rejects.toThrow(/MISSING_PUBLIC_IMAGE/);
    expect(
      (await asUser(null, "select * from published_works", [], "anon")).rows,
    ).toHaveLength(0);
    await service("finish_publish", {
      actorId: admin,
      jobId: job.id,
      token: job.token,
      imageMap: { [demoAssetId]: "https://example.com/image.webp" },
    });
    const { rows } = await asUser<{ document: typeof document }>(
      null,
      "select document from published_works",
      [],
      "anon",
    );
    expect(rows[0].document.meta.title).toBe(document.meta.title);
    const duplicate = await cmd(admin, "begin_publish", {
      workId: work,
      versionId,
    });
    expect(duplicate.alreadyPublished).toBe(true);
    await service("complete_job", { actorId: admin, jobId: job.id });
  });
  it("retains the current public version if preparing a new version fails", async () => {
    const v2 = await cmd(leader, "submit", { workId: work, revision: 2 });
    await cmd(admin, "review", {
      workId: work,
      versionId: v2.id,
      decision: "approved",
    });
    const failedJob = await cmd(admin, "begin_publish", {
      workId: work,
      versionId: v2.id,
    });
    await service("fail_job", {
      jobId: failedJob.id,
      token: failedJob.token,
      error: "image preparation failed",
    });
    const { rows } = await asUser<{ version_id: string }>(
      null,
      "select version_id from published_works",
      [],
      "anon",
    );
    expect(rows[0].version_id).toBe(versionId);
    // A late completion of the failed attempt cannot overwrite publication.
    await expect(
      service("finish_publish", {
        actorId: admin,
        jobId: failedJob.id,
        token: failedJob.token,
        imageMap: { [demoAssetId]: "x" },
      }),
    ).rejects.toThrow(/STALE_JOB/);
    const retry = await cmd(admin, "begin_publish", {
      workId: work,
      versionId: v2.id,
    });
    expect(retry.attempts).toBe(2);
    await cmd(admin, "unpublish", { workId: work });
    await expect(
      service("finish_publish", {
        actorId: admin,
        jobId: retry.id,
        token: retry.token,
        imageMap: { [demoAssetId]: "x" },
      }),
    ).rejects.toThrow(/STALE_JOB/);
    expect(
      (await asUser(null, "select * from published_works", [], "anon")).rows,
    ).toHaveLength(0);
  });
  it("reflects revoked/disabled accounts immediately without relying on stale JWT roles", async () => {
    await cmd(admin, "account", {
      userId: member,
      active: false,
      groupId: group,
      role: "member",
      displayName: "停用組員",
    });
    expect(
      (await asUser(member, "select * from work_drafts")).rows,
    ).toHaveLength(0);
    expect(
      (await asUser(member, "select * from storage.objects")).rows,
    ).toHaveLength(0);
    await expect(
      cmd(member, "save", { workId: work, revision: 2, document }),
    ).rejects.toThrow(/FORBIDDEN/);
    await cmd(admin, "account", {
      userId: member,
      active: true,
      groupId: "",
      role: "member",
      displayName: "已移除資格",
    });
    expect(
      (await asUser(member, "select * from work_drafts")).rows,
    ).toHaveLength(0);
  });
  it("reserves unique uploads, restricts completion, and keeps a deletion tombstone", async () => {
    await expect(
      cmd(outsider, "reserve_asset", {
        groupId: group,
        name: "wrong.png",
        bytes: 10,
      }),
    ).rejects.toThrow(/FORBIDDEN/);
    const asset = await cmd(leader, "reserve_asset", {
      groupId: group,
      name: "new.png",
      bytes: 100,
    });
    expect(asset.path).toBe(`${group}/${asset.id}/original`);
    await expect(
      service("finish_asset", {
        actorId: outsider,
        assetId: asset.id,
        bytes: 100,
        width: 5,
        height: 5,
      }),
    ).rejects.toThrow(/FORBIDDEN/);
    await service("finish_asset", {
      actorId: leader,
      assetId: asset.id,
      bytes: 100,
      width: 5,
      height: 5,
    });
    await cmd(leader, "delete_asset", { assetId: asset.id });
    await service("remove_asset", { assetId: asset.id });
    const { rows } = await asUser<{ status: string }>(
      leader,
      "select status from assets where id=$1",
      [asset.id],
    );
    expect(rows[0].status).toBe("deleting");
    const invalid = structuredClone(document);
    invalid.meta.hero.assetId = asset.id as string;
    await expect(
      cmd(leader, "save", { workId: work, revision: 2, document: invalid }),
    ).rejects.toThrow(/INVALID_ASSET/);
    await db.query(
      "update assets set created_at=now()-interval '25 hours' where id=$1",
      [asset.id],
    );
    await service("remove_asset", { assetId: asset.id });
    expect(
      (await asUser(leader, "select * from assets where id=$1", [asset.id]))
        .rows,
    ).toHaveLength(0);
  });
  it("creates groups with one initial draft and records withdrawn/rejected versions", async () => {
    await expect(
      cmd(leader, "group", {
        name: "第三組",
        code: "G03",
        slug: "3",
        document: emptyDocument(),
      }),
    ).rejects.toThrow(/FORBIDDEN/);
    const third = await cmd(admin, "group", {
      name: "第三組",
      code: "G03",
      slug: "3",
      document: emptyDocument("第三組作品"),
    });
    expect(third.slug).toBe("3");
    expect(
      (
        await asUser(admin, "select * from work_drafts where work_id=$1", [
          third.id,
        ])
      ).rows,
    ).toHaveLength(1);
    const v3 = await cmd(leader, "submit", { workId: work, revision: 2 });
    await cmd(leader, "withdraw", { workId: work, versionId: v3.id });
    await expect(
      cmd(admin, "review", {
        workId: work,
        versionId: v3.id,
        decision: "approved",
      }),
    ).rejects.toThrow(/撤回/);
    const v4 = await cmd(leader, "submit", { workId: work, revision: 2 });
    await cmd(admin, "review", {
      workId: work,
      versionId: v4.id,
      decision: "rejected",
      comment: "請補充說明",
    });
    await expect(
      cmd(admin, "begin_publish", { workId: work, versionId: v4.id }),
    ).rejects.toThrow(/核准/);
  });
  it("treats SQL fragments as literal values and rejects injected IDs and command names", async () => {
    const literal = "O'Reilly'); DROP TABLE public.profiles; --";
    const created = await cmd(admin, "group", {
      name: literal,
      code: "SQL-CHECK",
      slug: "sql-check",
      document: emptyDocument(literal),
    });
    const groupName = await asUser<{ name: string }>(
      admin,
      "select name from groups where id=$1",
      [created.group_id],
    );
    expect(groupName.rows[0].name).toBe(literal);
    const draft = await asUser<{ document: { meta: { title: string } } }>(
      admin,
      "select document from work_drafts where work_id=$1",
      [created.id],
    );
    expect(draft.rows[0].document.meta.title).toBe(literal);
    await expect(
      cmd(admin, "save'; DROP TABLE public.works; --", {}),
    ).rejects.toThrow(/UNKNOWN_ACTION/);
    await expect(
      cmd(leader, "save", {
        workId: work + "' OR '1'='1",
        revision: 2,
        document,
      }),
    ).rejects.toThrow(/uuid/);
    expect((await asUser(admin, "select * from profiles")).rows).toHaveLength(
      5,
    );
    expect(
      (await asUser(leader, "select * from work_drafts")).rows,
    ).toHaveLength(1);
  });
  it("blocks mutation in archive mode at the database boundary", async () => {
    await db.exec("update site_settings set read_only=true");
    await expect(
      cmd(leader, "save", { workId: work, revision: 2, document }),
    ).rejects.toThrow(/READ_ONLY/);
    await expect(
      service("fail_asset", { assetId: demoAssetId }),
    ).rejects.toThrow(/READ_ONLY/);
    expect(
      (await asUser(leader, "select * from work_drafts")).rows,
    ).toHaveLength(1);
  });
});
