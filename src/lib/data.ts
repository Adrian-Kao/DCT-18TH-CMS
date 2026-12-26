import "server-only";
import { publicClient } from "./supabase/server";
import type { Asset, ImageMap, PublishedWork } from "./content";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function publishedWorks(): Promise<PublishedWork[]> {
  const db = publicClient();
  if (!db) throw new Error("Supabase 尚未連接");
  const { data, error } = await db
    .from("published_works")
    .select("*")
    .order("slug");
  if (error) throw new Error("無法讀取正式作品，請稍後重試");
  return data as PublishedWork[];
}

export async function publishedWork(
  slug: string,
): Promise<PublishedWork | null> {
  const db = publicClient();
  if (!db) throw new Error("Supabase 尚未連接");
  const { data, error } = await db
    .from("published_works")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error("無法讀取正式作品");
  return data as PublishedWork | null;
}

export async function signedAssets(db: SupabaseClient, groupId?: string) {
  let q = db
    .from("assets")
    .select("*")
    .eq("status", "ready")
    .order("created_at", { ascending: false });
  if (groupId) q = q.eq("group_id", groupId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const assets = (data ?? []) as Asset[];
  if (!assets.length) return { assets, imageMap: {} as ImageMap };
  const { data: urls, error: urlError } = await db.storage
    .from("private-assets")
    .createSignedUrls(
      assets.map((a) => a.preview_path!),
      900,
    );
  if (urlError) throw new Error(urlError.message);
  const imageMap: ImageMap = {};
  assets.forEach((a, i) => {
    if (urls?.[i]?.signedUrl) {
      a.url = urls[i].signedUrl;
      imageMap[a.id] = a.url;
    }
  });
  return { assets, imageMap };
}
