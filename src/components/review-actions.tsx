"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client-api";
export function ReviewActions({
  workId,
  versionId,
  status,
  admin,
  leader,
  published,
}: {
  workId: string;
  versionId: string;
  status: string;
  admin: boolean;
  leader: boolean;
  published: boolean;
}) {
  const router = useRouter();
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function act(action: string, decision?: string) {
    if (action === "unpublish" && !confirm("確定下架？官網將不再顯示此作品。"))
      return;
    if (action === "publish" && !confirm("確定將此已核准版本發布到官網？"))
      return;
    setBusy(true);
    setMessage("");
    try {
      const result = await api<{
        apiUrl?: string;
        frontendUrl?: string | null;
      }>("/api/work", {
        action,
        workId,
        versionId,
        decision,
        comment,
      });
      setMessage(
        result.apiUrl
          ? `已更新公開 API：${result.apiUrl}。前端重新讀取後即可取得此版本。${result.frontendUrl ? `前端網址：${result.frontendUrl}` : ""}`
          : "操作已完成",
      );
      router.refresh();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="review-actions">
      {admin && status === "pending" && (
        <label>
          審核意見
          <textarea
            value={comment}
            maxLength={3000}
            onChange={(e) => setComment(e.target.value)}
            placeholder="退回時必須填寫修改建議"
            rows={2}
          />
        </label>
      )}
      <div className="actions">
        {admin && status === "pending" && (
          <>
            <button
              className="button primary"
              disabled={busy}
              onClick={() => void act("review", "approved")}
            >
              核准版本
            </button>
            <button
              className="button danger"
              disabled={busy || !comment.trim()}
              onClick={() => void act("review", "rejected")}
            >
              退回修改
            </button>
          </>
        )}
        {leader && status === "pending" && (
          <button
            className="button subtle"
            disabled={busy}
            onClick={() => void act("withdraw")}
          >
            撤回送審
          </button>
        )}
        {admin && status === "approved" && (
          <button
            className="button primary"
            disabled={busy}
            onClick={() => void act("publish")}
          >
            {busy ? "正在發布…" : "發布此版本 / 重試"}
          </button>
        )}
        {admin && published && (
          <button
            className="button subtle danger"
            disabled={busy}
            onClick={() => void act("unpublish")}
          >
            下架作品
          </button>
        )}
      </div>
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
