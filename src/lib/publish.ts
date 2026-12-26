import "server-only";
import { revalidatePath } from "next/cache";
import { command, AppError, requireWork } from "./auth";
import { serviceClient } from "./supabase/server";
import {
  collectAssetIds,
  documentSchema,
  publicationIssues,
  type ImageMap,
} from "./content";

export function invalidateWorks(_slug?: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/manage/works");
  revalidatePath("/admin/manage/reviews");
}
function publicationResult(slug: string, versionId: string) {
  const frontend = process.env.FRONTEND_SITE_URL;
  return {
    apiUrl: `/api/v1/works/${slug}`,
    versionId,
    frontendUrl: frontend
      ? new URL(`/works/${slug}`, frontend).toString()
      : null,
  };
}
export async function publish(workId: string, versionId: string) {
  const actor = await requireWork(workId);
  if (!actor.admin) throw new AppError("只有管理員可以發布", 403);
  const { data: version, error } = await actor.db
    .from("work_versions")
    .select("*")
    .eq("id", versionId)
    .eq("work_id", workId)
    .single();
  if (error || !version) throw new AppError("找不到送審版本", 404);
  const document = documentSchema.parse(version.document);
  const issues = publicationIssues(document);
  if (issues.length) throw new AppError(issues.join("；"));
  const job = await command(actor.db, "begin_publish", { workId, versionId });
  const service = serviceClient();
  if (job.alreadyPublished) {
    invalidateWorks(job.slug);
    const { data: jobs } = await actor.db
      .from("publish_jobs")
      .select("id")
      .eq("work_id", workId)
      .eq("version_id", versionId)
      .eq("status", "cache_pending");
    for (const pending of jobs ?? [])
      await serviceStep("complete_job", {
        jobId: pending.id,
        actorId: actor.user.id,
      });
    return {
      ...publicationResult(job.slug, versionId),
      alreadyPublished: true,
    };
  }
  try {
    const imageMap: ImageMap = {};
    const ids = collectAssetIds(document);
    for (const id of ids) {
      const { data: asset, error: assetError } = await actor.db
        .from("assets")
        .select("*")
        .eq("id", id)
        .eq("group_id", actor.work.group_id)
        .eq("status", "ready")
        .single();
      if (assetError || !asset?.preview_path)
        throw new Error("圖片不存在或尚未完成處理");
      const { data: bytes, error: downloadError } = await service.storage
        .from("private-assets")
        .download(asset.preview_path);
      if (downloadError || !bytes) throw new Error("讀取圖片失敗");
      const path = `${workId}/${versionId}/${id}.webp`;
      const { error: uploadError } = await service.storage
        .from("published-assets")
        .upload(path, bytes, {
          contentType: "image/webp",
          upsert: true,
          cacheControl: "31536000",
        });
      if (uploadError) throw new Error("準備公開圖片失敗");
      imageMap[id] = service.storage
        .from("published-assets")
        .getPublicUrl(path).data.publicUrl;
    }
    const completed = await serviceStep("finish_publish", {
      jobId: job.id,
      token: job.token,
      actorId: actor.user.id,
      imageMap,
    });
    // If cache invalidation fails, the persisted cache_pending state is retriable.
    invalidateWorks(completed.slug);
    await serviceStep("complete_job", {
      jobId: job.id,
      actorId: actor.user.id,
    });
    return publicationResult(completed.slug, versionId);
  } catch (e) {
    await serviceStep("fail_job", {
      jobId: job.id,
      token: job.token,
      error: e instanceof Error ? e.message : "發布失敗",
    });
    throw new AppError(
      "發布尚未完成，請至審核頁查看工作狀態並重試。舊版在圖片準備期間保持不變。",
      503,
    );
  }
}
export async function serviceStep(
  action: string,
  args: Record<string, unknown>,
) {
  const { data, error } = await serviceClient().rpc("cms_service", {
    p_action: action,
    p_args: args,
  });
  if (error) throw new Error(error.message);
  return data;
}
