"use client";
import { useRef, useState } from "react";
import { UploadCloud, ImageIcon, Trash2, RefreshCw } from "lucide-react";
import { browserClient } from "@/lib/supabase/browser";
import { api } from "@/lib/client-api";
import type { Asset, ImageMap } from "@/lib/content";
export function AssetsLibrary({
  groupId,
  initialAssets,
  demo = false,
  onUpdate,
  onBusy,
}: {
  groupId: string;
  initialAssets: Asset[];
  demo?: boolean;
  onUpdate?: (assets: Asset[], imageMap: ImageMap) => void;
  onBusy?: (busy: boolean) => void;
}) {
  const [assets, setAssets] = useState(initialAssets);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const input = useRef<HTMLInputElement>(null);
  async function refresh() {
    if (demo) return;
    const data = await api<{ assets: Asset[]; imageMap: ImageMap }>(
      `/api/assets?groupId=${groupId}`,
    );
    setAssets(data.assets);
    onUpdate?.(data.assets, data.imageMap);
  }
  async function upload(files: FileList | null) {
    if (!files?.length || busy || demo) return;
    setBusy(true);
    onBusy?.(true);
    setMessage("正在上傳及驗證圖片…");
    try {
      for (const file of Array.from(files)) {
        if (
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          file.size > 10 * 1024 * 1024
        )
          throw new Error(`${file.name}：僅接受 10 MB 內的 JPEG、PNG、WebP`);
        const { asset, token } = await api<{ asset: Asset; token: string }>(
          "/api/assets",
          {
            action: "reserve",
            groupId,
            name: file.name,
            bytes: file.size,
            mime: file.type,
          },
        );
        const { error } = await browserClient()
          .storage.from("private-assets")
          .uploadToSignedUrl(asset.path, token, file, {
            contentType: file.type,
          });
        if (error) throw new Error("上傳中斷，請重新選擇檔案重試");
        await api("/api/assets", { action: "complete", assetId: asset.id });
      }
      setMessage("圖片已加入素材庫。");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "上傳失敗");
    } finally {
      await refresh().catch(() => setMessage("圖片清單更新失敗，請點重新整理"));
      setBusy(false);
      onBusy?.(false);
      if (input.current) input.current.value = "";
    }
  }
  async function remove(asset: Asset) {
    if (!confirm(`刪除「${asset.name}」？已被草稿或版本引用的素材會保留。`))
      return;
    setBusy(true);
    try {
      await api("/api/assets", { action: "delete", assetId: asset.id });
      await refresh();
      setMessage("素材已刪除");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="asset-library">
      <div
        className="drop-zone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void upload(e.dataTransfer.files);
        }}
      >
        <UploadCloud size={28} />
        <h3>讓靈感，有畫面。</h3>
        <p>拖曳圖片至此，或從電腦選擇檔案</p>
        <button
          className="button primary"
          disabled={busy || demo}
          onClick={() => input.current?.click()}
        >
          {busy ? "圖片處理中…" : "選擇圖片"}
        </button>
        <small>JPEG、PNG、WebP · 每張 10 MB 以內</small>
        <input
          ref={input}
          type="file"
          hidden
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => void upload(e.target.files)}
        />
      </div>
      {demo && (
        <p className="notice">
          示範模式提供範例素材；連接 Supabase 後可上傳你的圖片。
        </p>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      <div className="section-toolbar">
        <input
          aria-label="搜尋素材"
          placeholder="搜尋素材名稱…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button
          className="button subtle"
          onClick={() => void refresh().catch((e) => setMessage(e.message))}
          disabled={demo || busy}
        >
          <RefreshCw size={15} />
          重新整理
        </button>
      </div>
      <div className="asset-grid">
        {assets
          .filter((a) => a.name.toLowerCase().includes(search.toLowerCase()))
          .map((asset) => (
            <article className="asset-card" key={asset.id}>
              <img src={asset.url} alt={asset.name} loading="lazy" />
              <div>
                <strong title={asset.name}>{asset.name}</strong>
                <small>
                  {asset.width} × {asset.height} ·{" "}
                  {(asset.bytes / 1024 / 1024).toFixed(1)} MB
                </small>
                <button
                  className="icon-button danger"
                  aria-label={`刪除 ${asset.name}`}
                  disabled={busy || demo}
                  onClick={() => void remove(asset)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </article>
          ))}
      </div>
      {!assets.length && (
        <div className="empty-state">
          <ImageIcon />
          <h3>素材庫準備好了</h3>
          <p>上傳第一張圖片，開始構築你的作品。</p>
        </div>
      )}
    </div>
  );
}
