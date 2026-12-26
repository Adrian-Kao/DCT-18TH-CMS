import { assetCommandSchema } from "@/lib/api-contract";
import { z } from "zod";
import { processImage } from "@/lib/images";
import { route, readJson } from "@/lib/http";
import { requireActor, command, AppError } from "@/lib/auth";
import { serviceClient } from "@/lib/supabase/server";
import { serviceStep } from "@/lib/publish";
import { signedAssets } from "@/lib/data";
export const runtime = "nodejs";
export const maxDuration = 60;
export const GET = route(async (req) => {
  const actor = await requireActor();
  const group = z
    .uuid()
    .optional()
    .parse(req.nextUrl.searchParams.get("groupId") || undefined);
  return signedAssets(actor.db, group);
});
export const POST = route(async (req) => {
  const args = assetCommandSchema.parse(await readJson(req));
  const actor = await requireActor();
  const service = serviceClient();
  if (args.action === "reserve") {
    const asset = await command(actor.db, "reserve_asset", args);
    const { data, error } = await service.storage
      .from("private-assets")
      .createSignedUploadUrl(asset.path, { upsert: false });
    if (error) {
      await serviceStep("fail_asset", { assetId: asset.id });
      throw new AppError("取得上傳授權失敗，請重試");
    }
    return { asset, token: data.token };
  }
  const { data: asset } = await actor.db
    .from("assets")
    .select("*")
    .eq("id", args.assetId)
    .single();
  if (!asset) throw new AppError("素材不存在或無權存取", 404);
  if (args.action === "delete") {
    await command(actor.db, "delete_asset", args);
    const { error } = await service.storage
      .from("private-assets")
      .remove([
        asset.path,
        asset.preview_path || `${asset.group_id}/${asset.id}/preview.webp`,
      ]);
    if (error) throw new AppError("刪除檔案失敗，可再次重試");
    await serviceStep("remove_asset", { assetId: asset.id });
    return { ok: true };
  }
  if (asset.status === "ready") return { ok: true };
  if (asset.status !== "uploading")
    throw new AppError("此上傳已失效，請重新選擇檔案");
  try {
    const { data, error } = await service.storage
      .from("private-assets")
      .download(asset.path);
    if (error || !data) throw new Error("未收到上傳檔案");
    if (data.size > 10 * 1024 * 1024 || data.size !== asset.bytes)
      throw new Error("檔案大小不符或超過 10 MB");
    const bytes = Buffer.from(await data.arrayBuffer());
    const preview = await processImage(bytes, asset.bytes);
    const previewPath = `${asset.group_id}/${asset.id}/preview.webp`;
    const { error: uploadError } = await service.storage
      .from("private-assets")
      .upload(previewPath, preview.data, {
        contentType: "image/webp",
        upsert: true,
      });
    if (uploadError) throw new Error("產生預覽圖失敗");
    await serviceStep("finish_asset", {
      actorId: actor.user.id,
      assetId: asset.id,
      bytes: data.size,
      width: preview.info.width,
      height: preview.info.height,
    });
    return { ok: true };
  } catch (e) {
    await serviceStep("fail_asset", { assetId: asset.id });
    throw new AppError(e instanceof Error ? e.message : "圖片驗證失敗");
  }
});
