import { pageActor } from "@/lib/auth";
import { overview } from "@/lib/workspace";
import { PageHeading } from "@/components/admin-ui";
import { WorksTable } from "@/components/works-table";
export default async function Works() {
  await pageActor(true);
  const data = await overview();
  return (
    <main className="page-content">
      <PageHeading
        eyebrow="ALL PROJECTS"
        title="所有組別作品"
        description="從第一份草稿到正式公開，一次掌握各組創作進度。"
      />
      <section className="panel work-panel">
        <WorksTable data={data} />
      </section>
    </main>
  );
}
