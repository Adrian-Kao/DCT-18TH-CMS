import "server-only";
import { pageActor } from "./auth";
import type { Draft, Review, Work } from "./content";
export async function selectedWork(id?: string) {
  const actor = await pageActor();
  let query = actor.db
    .from("works")
    .select("*,groups(name,code)")
    .order("created_at");
  if (id) query = query.eq("id", id);
  const { data, error } = await query.limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return { actor, work: data as Work | null };
}
export async function overview() {
  const actor = await pageActor();
  const [workResult, versionResult, jobsResult, logsResult] = await Promise.all(
    [
      actor.db
        .from("works")
        .select("*,groups(name,code),work_drafts(*,profiles(display_name))")
        .order("slug"),
      actor.db
        .from("work_versions")
        .select("id,work_id,version,draft_revision,reviews(*)")
        .order("version", { ascending: false }),
      actor.db
        .from("publish_jobs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
      actor.db
        .from("audit_logs")
        .select("*,profiles(display_name)")
        .order("created_at", { ascending: false })
        .limit(10),
    ],
  );
  for (const r of [workResult, versionResult, jobsResult, logsResult])
    if (r.error) throw new Error(r.error.message);
  return {
    actor,
    works: (workResult.data ?? []) as (Work & {
      work_drafts: Draft | Draft[];
    })[],
    versions: (versionResult.data ?? []) as {
      id: string;
      work_id: string;
      version: number;
      draft_revision: number;
      reviews: Review | Review[];
    }[],
    jobs: jobsResult.data ?? [],
    logs: logsResult.data ?? [],
  };
}
export function one<T>(v: T | T[] | null | undefined): T | undefined {
  return Array.isArray(v) ? v[0] : (v ?? undefined);
}
