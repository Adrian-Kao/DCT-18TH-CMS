import { workCommandSchema } from "@/lib/api-contract";
import { route, readJson } from "@/lib/http";
import { command, requireWork, AppError } from "@/lib/auth";
import { documentSchema, publicationIssues } from "@/lib/content";
import { invalidateWorks, publish } from "@/lib/publish";
export const maxDuration = 300;
export const POST = route(async (req) => {
  const args = workCommandSchema.parse(await readJson(req));
  const actor = await requireWork(
    args.workId,
    ["submit", "withdraw"].includes(args.action),
  );
  if (["review", "publish", "unpublish"].includes(args.action) && !actor.admin)
    throw new AppError("此操作僅限管理員", 403);
  if (args.action === "submit") {
    const { data: draft } = await actor.db
      .from("work_drafts")
      .select("document")
      .eq("work_id", args.workId)
      .single();
    const document = documentSchema.parse(draft?.document);
    const issues = publicationIssues(document);
    if (issues.length) throw new AppError(issues.join("；"));
  }
  if (args.action === "publish") return publish(args.workId, args.versionId!);
  const data = await command(actor.db, args.action, args);
  if (args.action === "unpublish") invalidateWorks(actor.work.slug);
  return data;
});
