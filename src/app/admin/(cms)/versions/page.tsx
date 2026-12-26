import { selectedWork } from "@/lib/workspace";
import { PageHeading, DateText } from "@/components/admin-ui";
import { VersionList } from "@/components/version-list";
export default async function Versions({
  searchParams,
}: {
  searchParams: Promise<{ work?: string }>;
}) {
  const { work: id } = await searchParams;
  const { actor, work } = await selectedWork(id);
  const { data: versions, error } = work
    ? await actor.db
        .from("work_versions")
        .select("*,reviews(*)")
        .eq("work_id", work.id)
        .order("version", { ascending: false })
    : { data: [], error: null };
  if (error) throw new Error(error.message);
  const { data: logs } = work
    ? await actor.db
        .from("audit_logs")
        .select("*")
        .eq("work_id", work.id)
        .order("created_at", { ascending: false })
        .limit(100)
    : { data: [] };
  return (
    <main className="page-content">
      <PageHeading
        eyebrow="VERSION HISTORY"
        title="版本與紀錄"
        description="每次送審都是一份完整快照。還原歷史版本時，仍需由管理員發布已核准的版本。"
      />
      <VersionList
        versions={versions ?? []}
        admin={actor.admin}
        leader={
          actor.admin ||
          actor.memberships.some(
            (m) => m.group_id === work?.group_id && m.role === "leader",
          )
        }
        publishedWorkIds={
          work?.publication_status === "published" ? [work.id] : []
        }
      />
      <section className="panel">
        <h2>操作紀錄</h2>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>時間</th>
                <th>操作</th>
                <th>操作帳號</th>
              </tr>
            </thead>
            <tbody>
              {logs?.map((l) => (
                <tr key={l.id}>
                  <td>
                    <DateText value={l.created_at} />
                  </td>
                  <td>{l.action}</td>
                  <td>{l.actor_id?.slice(0, 8)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
