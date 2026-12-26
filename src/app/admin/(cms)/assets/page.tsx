import { selectedWork } from "@/lib/workspace";
import { signedAssets } from "@/lib/data";
import { PageHeading } from "@/components/admin-ui";
import { AssetsLibrary } from "@/components/assets-library";
export default async function Assets({
  searchParams,
}: {
  searchParams: Promise<{ work?: string }>;
}) {
  const { work: id } = await searchParams;
  const { actor, work } = await selectedWork(id);
  const data = work ? await signedAssets(actor.db, work.group_id) : null;
  return (
    <main className="page-content">
      <PageHeading
        eyebrow="ASSET LIBRARY"
        title="素材庫"
        description={`${work?.groups?.name || "本組"}的圖片與視覺素材，在這裡妥善收藏。`}
      />
      {data && work ? (
        <AssetsLibrary groupId={work.group_id} initialAssets={data.assets} />
      ) : (
        <div className="empty-state">
          <h3>請先建立作品與組別</h3>
        </div>
      )}
    </main>
  );
}
