import { notFound } from "next/navigation";
import { pageActor } from "@/lib/auth";
import { signedAssets } from "@/lib/data";
import { WorkContent } from "@/components/work-content";
import { documentSchema } from "@/lib/content";
export default async function Preview({
  searchParams,
}: {
  searchParams: Promise<{ version?: string }>;
}) {
  const actor = await pageActor();
  const { version } = await searchParams;
  const { data } = await actor.db
    .from("work_versions")
    .select("document,version,works(group_id)")
    .eq("id", version || "")
    .maybeSingle();
  if (!data) notFound();
  const group = data.works as unknown as { group_id: string };
  const images = await signedAssets(actor.db, group.group_id);
  return (
    <main className="private-preview">
      <div className="notice">
        私人版本快照 · V{data.version} · 此內容不會公開顯示
      </div>
      <WorkContent
        document={documentSchema.parse(data.document)}
        images={images.imageMap}
      />
    </main>
  );
}
