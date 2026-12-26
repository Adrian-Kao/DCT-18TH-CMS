import { pageActor } from "@/lib/auth";
import { PageHeading, Badge, DateText } from "@/components/admin-ui";
import { VersionList } from "@/components/version-list";
export default async function Reviews() {
  const actor = await pageActor(true);
  const [versions, works, jobs] = await Promise.all([
    actor.db
      .from("work_versions")
      .select("*,reviews(*)")
      .order("created_at", { ascending: false }),
    actor.db.from("published_works").select("work_id"),
    actor.db
      .from("publish_jobs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  for (const r of [versions, works, jobs])
    if (r.error) throw new Error(r.error.message);
  return (
    <main className="page-content">
      <PageHeading
        eyebrow="REVIEW & PUBLISH"
        title="審核與發布"
        description="先預覽送審快照，再核准與發布。作品的新草稿不會隨著此版本公開。"
      />
      <VersionList
        versions={versions.data ?? []}
        admin
        leader
        publishedWorkIds={works.data?.map((w) => w.work_id) ?? []}
      />
      <section className="panel">
        <h2>發布工作紀錄</h2>
        <p className="muted">
          失敗或快取待更新時，點選對應版本的「發布此版本 / 重試」。處理中逾 10
          分鐘可重新啟動。
        </p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>建立時間</th>
                <th>版本</th>
                <th>狀態</th>
                <th>嘗試</th>
                <th>錯誤訊息</th>
              </tr>
            </thead>
            <tbody>
              {jobs.data?.map((j) => (
                <tr key={j.id}>
                  <td>
                    <DateText value={j.created_at} />
                  </td>
                  <td>{j.version_id.slice(0, 8)}</td>
                  <td>
                    <Badge status={j.status} />
                  </td>
                  <td>{j.attempts}</td>
                  <td>{j.error || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
