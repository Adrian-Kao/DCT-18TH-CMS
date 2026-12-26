"use client";
import { Puck } from "@puckeditor/core";
import "@puckeditor/core/puck.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Download,
  Eye,
  ImageIcon,
  LoaderCircle,
  Save,
  Send,
  X,
} from "lucide-react";
import { api } from "@/lib/client-api";
import {
  documentSchema,
  publicationIssues,
  type Asset,
  type Draft,
  type ImageMap,
  type WorkDocument,
} from "@/lib/content";
import { createEditorConfig } from "./config";
import { MetaForm } from "./meta-form";
import { AssetsLibrary } from "../assets-library";
import { WorkContent } from "../work-content";
import { zhTW } from "./dictionary";

type SaveStatus = "saved" | "dirty" | "saving" | "error" | "conflict";
export function WorkEditor({
  workId,
  groupId,
  slug,
  draft,
  initialAssets,
  initialImages,
  canSubmit,
  demo = false,
}: {
  workId: string;
  groupId: string;
  slug: string;
  draft: Draft;
  initialAssets: Asset[];
  initialImages: ImageMap;
  canSubmit: boolean;
  demo?: boolean;
}) {
  const [document, setDocument] = useState(draft.document);
  const [assets, setAssets] = useState(initialAssets);
  const [images, setImages] = useState(initialImages);
  const [tab, setTab] = useState("content");
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [message, setMessage] = useState("");
  const [savedAt, setSavedAt] = useState(draft.updated_at);
  const [library, setLibrary] = useState(false);
  const [preview, setPreview] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const current = useRef(document);
  const revision = useRef(draft.revision);
  const saved = useRef(JSON.stringify(draft.document));
  const saving = useRef(false);
  const blocked = useRef(false);
  const saveAgain = useRef<() => Promise<boolean>>(async () => false);
  const storageKey = `dct-local-draft-${demo ? "demo" : workId}`;
  const [recovery, setRecovery] = useState<WorkDocument | null>(null);

  const change = useCallback(
    (next: WorkDocument) => {
      current.current = next;
      setDocument(next);
      setStatus(
        blocked.current
          ? "conflict"
          : JSON.stringify(next) === saved.current
            ? "saved"
            : "dirty",
      );
      try {
        if (JSON.stringify(next) !== saved.current)
          localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* Save remains available if browser storage is full. */
      }
    },
    [storageKey],
  );
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw && raw !== saved.current) {
        const parsed = documentSchema.safeParse(JSON.parse(raw));
        if (parsed.success) setRecovery(parsed.data);
      }
    } catch {
      /* Ignore malformed local recovery data. */
    }
  }, [storageKey]);
  const save = useCallback(async () => {
    if (saving.current || blocked.current) return false;
    const snapshot = current.current;
    if (JSON.stringify(snapshot) === saved.current) return true;
    const parsed = documentSchema.safeParse(snapshot);
    if (!parsed.success) {
      setStatus("error");
      setMessage(
        parsed.error.issues
          .map((i) => `${i.path.join(".")}：${i.message}`)
          .join("；"),
      );
      return false;
    }
    saving.current = true;
    setStatus("saving");
    try {
      const data = demo
        ? {
            revision: revision.current + 1,
            updated_at: new Date().toISOString(),
          }
        : await api<Draft>("/api/work", {
            action: "save",
            workId,
            revision: revision.current,
            document: parsed.data,
          });
      revision.current = data.revision;
      saved.current = JSON.stringify(snapshot);
      setSavedAt(data.updated_at);
      setMessage("");
      const dirty = JSON.stringify(current.current) !== saved.current;
      setStatus(dirty ? "dirty" : "saved");
      if (!dirty && !demo) {
        try {
          localStorage.removeItem(storageKey);
        } catch {
          /* Server save already succeeded. */
        }
      }
      if (dirty) setTimeout(() => void saveAgain.current(), 800);
      return !dirty;
    } catch (e) {
      blocked.current = (e as { status?: number }).status === 409;
      setStatus(blocked.current ? "conflict" : "error");
      setMessage((e as Error).message);
      return false;
    } finally {
      saving.current = false;
    }
  }, [demo, workId, storageKey]);
  useEffect(() => {
    saveAgain.current = save;
  }, [save]);
  useEffect(() => {
    if (status !== "dirty") return;
    const timer = setTimeout(() => void save(), 1300);
    return () => clearTimeout(timer);
  }, [document, status, save]);
  useEffect(() => {
    const leaving = (e: BeforeUnloadEvent) => {
      if (
        JSON.stringify(current.current) !== saved.current ||
        saving.current ||
        uploading
      ) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const click = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement).closest("a[href]");
      if (
        anchor &&
        !anchor.getAttribute("href")?.startsWith("#") &&
        (JSON.stringify(current.current) !== saved.current || uploading) &&
        !confirm("有尚未儲存的修改，確定離開？本機復原副本會保留。")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", leaving);
    window.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", leaving);
      window.removeEventListener("click", click, true);
    };
  }, [uploading]);
  useEffect(() => {
    if (demo) return;
    const refresh = async () => {
      try {
        const data = await api<{ assets: Asset[]; imageMap: ImageMap }>(
          `/api/assets?groupId=${groupId}`,
        );
        setAssets(data.assets);
        setImages(data.imageMap);
      } catch {
        /* A later request displays access errors; don't discard edits. */
      }
    };
    const timer = setInterval(() => void refresh(), 10 * 60 * 1000);
    return () => clearInterval(timer);
  }, [demo, groupId]);
  const config = useMemo(
    () => createEditorConfig(document, images, assets),
    [document, images, assets],
  );
  function exportDraft() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(current.current, null, 2)], {
        type: "application/json",
      }),
    );
    const a = window.document.createElement("a");
    a.href = url;
    a.download = `work-${slug}-draft.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
  async function submit() {
    setSubmitting(true);
    try {
      const issues = publicationIssues(current.current);
      if (issues.length) throw new Error(issues.join("；"));
      if (!(await save())) throw new Error("請先完成儲存，再送審");
      await api("/api/work", {
        action: "submit",
        workId,
        revision: revision.current,
      });
      setMessage(
        "已建立送審快照。你可以繼續編輯下一份草稿，送審版本不會變動。",
      );
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <div className="editor-page">
      <div className="editor-toolbar">
        <div className="editor-identity">
          <span className="eyebrow">WORKSPACE / {slug}</span>
          <h1>{document.meta.title || "未命名作品"}</h1>
        </div>
        <div className={`save-state ${status}`} role="status">
          {status === "saving" ? (
            <LoaderCircle className="spin" size={14} />
          ) : status === "saved" ? (
            <Check size={14} />
          ) : (
            <span className="status-dot" />
          )}
          <span>
            {
              {
                saved: demo ? "已儲存至此瀏覽器" : "所有變更已儲存",
                dirty: "尚未儲存",
                saving: "儲存中…",
                error: "儲存失敗",
                conflict: "發現編輯衝突",
              }[status]
            }
            <small suppressHydrationWarning>
              {savedAt
                ? new Date(savedAt).toLocaleTimeString("zh-TW", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : ""}
            </small>
          </span>
        </div>
        <div className="toolbar-actions">
          <button className="button subtle" onClick={() => setLibrary(true)}>
            <ImageIcon size={16} />
            素材庫
          </button>
          <button className="button subtle" onClick={() => setPreview(true)}>
            <Eye size={16} />
            預覽
          </button>
          <button
            className="button"
            onClick={() => void save()}
            disabled={status === "saving" || status === "conflict"}
          >
            <Save size={15} />
            儲存
          </button>
          <button
            className="button primary"
            onClick={() => void submit()}
            disabled={
              demo ||
              !canSubmit ||
              uploading ||
              submitting ||
              status === "conflict"
            }
          >
            <Send size={15} />
            {submitting ? "送審中…" : "送出審核"}
          </button>
        </div>
      </div>
      {demo && (
        <div className="demo-banner">
          <span className="status-dot" />
          編輯器示範 · 修改只儲存在此瀏覽器，正式作品不受影響。
          <a href="/admin/login">
            連接工作空間 <ArrowUpRight size={14} />
          </a>
        </div>
      )}
      {recovery && (
        <div className="notice recovery">
          找到本機尚未送出的草稿。
          <button
            className="button small"
            onClick={() => {
              change(recovery);
              setRecovery(null);
              setEditorKey((k) => k + 1);
            }}
          >
            恢復修改
          </button>
          <button
            className="text-button"
            onClick={() => {
              localStorage.removeItem(storageKey);
              setRecovery(null);
            }}
          >
            捨棄副本
          </button>
        </div>
      )}
      {message && (
        <div
          className={`notice ${status === "conflict" || status === "error" ? "error-notice" : ""}`}
          role="alert"
        >
          {message}
          {status === "conflict" && (
            <div className="actions">
              <button className="button small" onClick={exportDraft}>
                <Download size={14} />
                匯出我的草稿
              </button>
              <button
                className="button small"
                onClick={() => window.location.reload()}
              >
                重新載入最新版
              </button>
            </div>
          )}
        </div>
      )}
      <div className="editor-tabs">
        <button
          className={tab === "content" ? "active" : ""}
          onClick={() => setTab("content")}
        >
          頁面編排 <span>{document.content.content.length}</span>
        </button>
        <button
          className={tab === "meta" ? "active" : ""}
          onClick={() => setTab("meta")}
        >
          基本資料與團隊
        </button>
        <button className="export-button" onClick={exportDraft}>
          <Download size={14} />
          匯出草稿
        </button>
      </div>
      <div
        style={{ display: tab === "content" ? "block" : "none" }}
        className="puck-wrapper"
      >
        <Puck
          key={editorKey}
          config={config}
          dictionary={zhTW}
          data={document.content}
          onChange={(data) =>
            change({
              ...current.current,
              content: {
                root: { props: {} },
                content: data.content as WorkDocument["content"]["content"],
              },
            })
          }
          headerTitle="頁面編排"
          headerPath={`/works/${slug}`}
          overrides={{
            headerActions: () => (
              <small className="puck-hint">拖曳區塊，選取後編輯內容</small>
            ),
          }}
          viewports={[
            { width: 1200, height: "auto", label: "桌機" },
            { width: 390, height: "auto", label: "手機" },
          ]}
          height="calc(100vh - 210px)"
        />
      </div>
      {tab === "meta" && (
        <MetaForm
          value={document.meta}
          onChange={(meta) => change({ ...current.current, meta })}
          assets={assets}
        />
      )}
      {library && (
        <div
          className="drawer-backdrop"
          onClick={() => !uploading && setLibrary(false)}
        >
          <section
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-label="本組素材庫"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-header">
              <div>
                <span className="eyebrow">ASSET LIBRARY</span>
                <h2>本組素材庫</h2>
              </div>
              <button
                className="icon-button"
                disabled={uploading}
                onClick={() => setLibrary(false)}
                aria-label="關閉素材庫"
              >
                <X />
              </button>
            </div>
            <AssetsLibrary
              groupId={groupId}
              initialAssets={assets}
              demo={demo}
              onUpdate={(a, i) => {
                setAssets(a);
                setImages(i);
              }}
              onBusy={setUploading}
            />
          </section>
        </div>
      )}
      {preview && (
        <div
          className="preview-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="草稿預覽"
        >
          <div className="preview-bar">
            <strong>草稿預覽</strong>
            <span>此預覽尚未發布</span>
            <button className="button" onClick={() => setPreview(false)}>
              <X size={16} />
              返回編輯器
            </button>
          </div>
          <div className="preview-content">
            <WorkContent document={document} images={images} />
          </div>
        </div>
      )}
    </div>
  );
}
