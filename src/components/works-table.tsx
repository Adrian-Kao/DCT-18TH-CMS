import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Badge, DateText } from "./admin-ui";
import { one, type overview } from "@/lib/workspace";
export function WorksTable({
  data,
}: {
  data: Awaited<ReturnType<typeof overview>>;
}) {
  if (!data.works.length)
    return (
      <div className="empty-state">
        <h3>第一個作品，從這裡開始。</h3>
        <p>
          {data.actor.admin
            ? "先建立組別與作品，再指派白名單 Email 帳號。"
            : "管理員尚未為你的組別建立作品。"}
        </p>
        {data.actor.admin && (
          <Link className="button primary" href="/admin/manage/accounts">
            建立組別 ↗
          </Link>
        )}
      </div>
    );
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>作品 / 組別</th>
            <th>官網狀態</th>
            <th>編輯狀態</th>
            <th>最新修改</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {data.works.map((work) => {
            const draft = one(work.work_drafts);
            const version = data.versions.find((v) => v.work_id === work.id);
            const review = one(version?.reviews);
            const newDraft =
              version && (draft?.revision ?? 0) > version.draft_revision;
            return (
              <tr key={work.id}>
                <td>
                  <Link
                    className="table-title"
                    href={`/admin/work?work=${work.id}`}
                  >
                    {draft?.document.meta.title || "未命名作品"}
                  </Link>
                  <small>
                    {work.groups?.name} <span>· /works/{work.slug}</span>
                  </small>
                </td>
                <td>
                  <Badge status={work.publication_status} />
                </td>
                <td>
                  <Badge status={review?.status || "draft"} />
                  {newDraft && <small className="new-draft">另有新草稿</small>}
                  {draft?.revision === 0 && <small>尚未開始</small>}
                </td>
                <td>
                  {draft && <DateText value={draft.updated_at} />}
                  <small>
                    {draft?.profiles?.display_name ||
                      (draft?.updated_by
                        ? `${draft.updated_by.slice(0, 8)}…`
                        : "尚無修改")}
                  </small>
                </td>
                <td>
                  <Link
                    className="icon-button"
                    href={`/admin/work?work=${work.id}`}
                    aria-label={`編輯 ${draft?.document.meta.title}`}
                  >
                    <ArrowUpRight size={20} />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
