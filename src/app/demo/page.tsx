import type { Metadata } from "next";
import { AdminShell } from "@/components/admin-shell";
import { WorkEditor } from "@/components/editor/work-editor";
import { demoAssets, demoDraft, demoImages } from "@/lib/demo";
import { notFound } from "next/navigation";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "示範編輯器",
  robots: { index: false, follow: false },
};
export default function Demo() {
  if (process.env.CMS_ENABLE_DEMO !== "true") notFound();
  return (
    <AdminShell
      name="示範創作者"
      group="第一組 · 在訊號之間"
      admin={false}
      demo
    >
      <WorkEditor
        workId="demo"
        groupId="demo"
        slug="1"
        draft={demoDraft}
        initialAssets={demoAssets}
        initialImages={demoImages}
        canSubmit={false}
        demo
      />
    </AdminShell>
  );
}
