import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
nextEnv.loadEnvConfig(process.cwd());
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("請先設定 .env 的 Supabase 連線資訊");
if (process.env.CMS_READ_ONLY === "true") throw new Error("封存模式不執行清理");
const db = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data: settings } = await db
  .from("site_settings")
  .select("read_only")
  .single();
if (settings?.read_only) throw new Error("資料庫已封存，不執行清理");
const cutoff = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
const { data: assets, error } = await db
  .from("assets")
  .select("*")
  .in("status", ["uploading", "failed", "deleting"])
  .lt("created_at", cutoff);
if (error) throw error;
const apply = process.argv.includes("--apply");
console.log(
  `${apply ? "清理" : "預覽"}：${assets?.length ?? 0} 個超過 24 小時的未完成上傳或刪除工作。`,
);
for (const asset of assets ?? []) {
  console.log(`${asset.id} ${asset.status}`);
  if (!apply) continue;
  // Claim an abandoned upload atomically before touching its object. A completed
  // upload is never removed; live upload URLs expire well before this cutoff.
  if (asset.status === "uploading") {
    const { data: claimed, error: claimError } = await db
      .from("assets")
      .update({ status: "failed" })
      .eq("id", asset.id)
      .eq("status", "uploading")
      .select("id");
    if (claimError) throw claimError;
    if (!claimed?.length) continue;
  }
  const { data: refs, error: refError } = await db
    .from("version_assets")
    .select("asset_id")
    .eq("asset_id", asset.id)
    .limit(1);
  if (refError) throw refError;
  if (refs?.length) throw new Error(`素材 ${asset.id} 被版本引用，已中止清理`);
  const { error: removeError } = await db.storage
    .from("private-assets")
    .remove([
      asset.path,
      asset.preview_path || `${asset.group_id}/${asset.id}/preview.webp`,
    ]);
  if (removeError) throw removeError;
  const { error: deleteError } = await db.rpc("cms_service", {
    p_action: "remove_asset",
    p_args: { assetId: asset.id },
  });
  if (deleteError) throw deleteError;
}
if (!apply)
  console.log(
    "確認清單後執行 npm run cleanup -- --apply。公開圖片與保留版本不會被此工具清理。",
  );
