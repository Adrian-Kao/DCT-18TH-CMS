import Link from "next/link";
import { selectedWork } from "@/lib/workspace";
import { signedAssets } from "@/lib/data";
import { WorkEditor } from "@/components/editor/work-editor";
import type { Draft } from "@/lib/content";
export default async function WorkPage({
  searchParams,
}: {
  searchParams: Promise<{ work?: string }>;
}) {
  const { work: id } = await searchParams;
  const { actor, work } = await selectedWork(id);
  if (!work)
    return (
      <div className="empty-state">
        <h1>尚無可編輯作品</h1>
        <p>請由管理員建立組別及作品，並指派帳號資格。</p>
        <Link className="button" href="/admin">
          返回總覽
        </Link>
      </div>
    );
  const [{ data: draft, error }, library] = await Promise.all([
    actor.db.from("work_drafts").select("*").eq("work_id", work.id).single(),
    signedAssets(actor.db, work.group_id),
  ]);
  if (error) throw new Error(error.message);
  return (
    <WorkEditor
      workId={work.id}
      groupId={work.group_id}
      slug={work.slug}
      draft={draft as Draft}
      initialAssets={library.assets}
      initialImages={library.imageMap}
      canSubmit={
        actor.admin ||
        actor.memberships.some(
          (m) => m.group_id === work.group_id && m.role === "leader",
        )
      }
    />
  );
}
