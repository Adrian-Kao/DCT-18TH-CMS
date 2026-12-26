import Link from "next/link";
import {
  ArrowUpRight,
  Layers3,
  Clock3,
  Globe2,
  PencilRuler,
} from "lucide-react";
import { PageHeading, DateText } from "@/components/admin-ui";
import { WorksTable } from "@/components/works-table";
import { overview, one } from "@/lib/workspace";
export default async function Dashboard() {
  const data = await overview();
  const pending = data.versions.filter(
    (v) => one(v.reviews)?.status === "pending",
  ).length;
  const stats = [
    {
      label: "作品總數",
      value: data.works.length,
      icon: Layers3,
      note: "每個想法的起點",
    },
    {
      label: "編輯中的作品",
      value: data.works.filter((w) => (one(w.work_drafts)?.revision ?? 0) > 0)
        .length,
      icon: PencilRuler,
      note: "創作正在發生",
    },
    { label: "等待審核", value: pending, icon: Clock3, note: "準備好被看見" },
    {
      label: "已公開作品",
      value: data.works.filter((w) => w.publication_status === "published")
        .length,
      icon: Globe2,
      note: "與世界相遇",
    },
  ];
  const actions: Record<string, string> = {
    save: "儲存了作品草稿",
    submit: "送出了作品審核",
    review: "完成了版本審核",
    published: "發布了正式作品",
    unpublish: "下架了作品",
    group: "建立了新組別",
    invite: "邀請了新成員",
    account: "更新了帳號資格",
    withdraw: "撤回了送審版本",
    reserve_asset: "新增了圖片上傳",
    delete_asset: "移除了素材",
  };
  return (
    <main className="page-content">
      <PageHeading
        eyebrow="YOUR CREATIVE WORKSPACE"
        title={`你好，${data.actor.profile.display_name || "創作者"}`}
        description="從這裡掌握進度，讓每一份創作好好發生。"
      >
        <Link
          className="button primary"
          href={data.actor.admin ? "/admin/manage/reviews" : "/admin/work"}
        >
          {data.actor.admin ? "查看待審作品" : "繼續編輯作品"}
          <ArrowUpRight size={16} />
        </Link>
      </PageHeading>
      <section className="welcome-strip">
        <div>
          <span className="eyebrow">DCT 18TH / CONTENT STUDIO</span>
          <h2>
            讓想法成形，
            <br />
            讓作品發聲。
          </h2>
          <p>儲存草稿 → 組長送審 → 管理員發布</p>
        </div>
        <div className="strip-art" aria-hidden="true">
          <i />
          <i />
          <i />
          <b>18</b>
        </div>
        <span className="strip-note">
          CREATE.
          <br />
          CONNECT.
          <br />
          EXHIBIT.
        </span>
      </section>
      <section className="stats-grid">
        {stats.map((s) => (
          <div className="stat-card" key={s.label}>
            <div>
              <span>{s.label}</span>
              <s.icon size={19} />
            </div>
            <strong>{String(s.value).padStart(2, "0")}</strong>
            <small>{s.note}</small>
          </div>
        ))}
      </section>
      <section className="panel work-panel">
        <div className="section-title">
          <div>
            <span className="eyebrow">PROJECTS</span>
            <h2>{data.actor.admin ? "所有作品動態" : "本組作品"}</h2>
          </div>
          <span className="count-chip">{data.works.length} 件作品</span>
        </div>
        <WorksTable data={data} />
      </section>
      <div className="dashboard-bottom">
        <section className="panel">
          <div className="section-title">
            <h2>最近活動</h2>
            <HistoryMark />
          </div>
          {data.logs.length ? (
            <ul className="activity-list">
              {data.logs.map((log) => (
                <li key={log.id}>
                  <span className="activity-dot" />
                  <div>
                    <p>
                      <strong>
                        {log.profiles?.display_name || "團隊成員"}
                      </strong>{" "}
                      {actions[log.action] || log.action}
                    </p>
                    <DateText value={log.created_at} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">開始編輯後，操作紀錄會出現在這裡。</p>
          )}
        </section>
        <section className="panel guide-card">
          <span className="eyebrow">A LITTLE REMINDER</span>
          <h2>
            儲存，是創作的延續。
            <br />
            發布，是與世界的見面。
          </h2>
          <p>
            編輯中的內容只有你和團隊看得到。送審後會留下固定版本，管理員核准並發布後，前端才可讀取新的正式內容。
          </p>
          <Link href="/admin/versions">
            查看版本與審核紀錄 <ArrowUpRight size={16} />
          </Link>
        </section>
      </div>
    </main>
  );
}
function HistoryMark() {
  return <Clock3 size={18} />;
}
