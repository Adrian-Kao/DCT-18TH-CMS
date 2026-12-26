"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, Plus, Users } from "lucide-react";
import { api } from "@/lib/client-api";
type Group = { id: string; name: string; code: string };
type Account = {
  id: string;
  display_name: string;
  active: boolean;
  email: string;
  admin: boolean;
  groupId: string;
  role: string;
};
export function AccountManager({
  groups,
  accounts,
}: {
  groups: Group[];
  accounts: Account[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [accountMode, setAccountMode] = useState<"create" | "assign">("create");
  async function submit(e: React.FormEvent<HTMLFormElement>, action: string) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setMessage("");
    try {
      await api("/api/manage", {
        ...values,
        action,
        ...(action === "account" ? { active: values.active === "true" } : {}),
      });
      setMessage(
        action === "create"
          ? "帳號已建立並指派組別，成員可使用 Email 與密碼登入。"
          : action === "assign"
            ? "已指派 Email 帳號的組別與角色。"
            : "設定已儲存。",
      );
      if (action !== "account") form.reset();
      router.refresh();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="account-forms">
        <section className="panel">
          <div className="section-title">
            <Plus size={20} />
            <h2>建立組別與作品</h2>
          </div>
          <form onSubmit={(e) => void submit(e, "group")}>
            <div className="form-row">
              <label>
                組別名稱
                <input
                  name="name"
                  required
                  maxLength={100}
                  placeholder="第一組"
                />
              </label>
              <label>
                組別代碼
                <input name="code" required maxLength={30} placeholder="G01" />
              </label>
            </div>
            <label>
              作品名稱
              <input
                name="title"
                maxLength={120}
                placeholder="可稍後由組員填寫"
              />
            </label>
            <label>
              固定網址代稱
              <input
                name="slug"
                required
                pattern="[a-zA-Z0-9][a-zA-Z0-9_\-]{0,79}"
                placeholder="1"
              />
              <small>
                例如 1 → /works/1。建立後保留網址，方便 QR Code 使用。
              </small>
            </label>
            <button className="button primary" disabled={busy}>
              建立組別與作品
            </button>
          </form>
        </section>
        <section className="panel">
          <div className="section-title">
            <UserPlus size={20} />
            <h2>建立 / 指派 Email 帳號</h2>
          </div>
          <form onSubmit={(e) => void submit(e, accountMode)}>
            <label>
              操作
              <select
                value={accountMode}
                onChange={(e) =>
                  setAccountMode(e.target.value as "create" | "assign")
                }
                disabled={busy}
              >
                <option value="create">建立新帳號與密碼</option>
                <option value="assign">指派既有帳號</option>
              </select>
            </label>
            <div className="form-row">
              <label>
                顯示名稱
                <input
                  name="displayName"
                  required
                  maxLength={100}
                  placeholder="成員姓名"
                />
              </label>
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="member@example.com"
                />
              </label>
            </div>
            {accountMode === "create" && (
              <label>
                初始密碼
                <input
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  disabled={busy}
                />
                <small>至少 12 個字元，密碼由 Supabase Auth 管理。</small>
              </label>
            )}
            <div className="form-row">
              <label>
                所屬組別
                <select name="groupId" required defaultValue="">
                  <option value="" disabled>
                    選擇組別
                  </option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} · {g.code}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                組內角色
                <select name="role">
                  <option value="member">組員 · 編輯與上傳</option>
                  <option value="leader">組長 · 編輯與送審</option>
                </select>
              </label>
            </div>
            <p className="muted">
              先將 Email 加入 .env 的 CMS_ALLOWED_EMAILS
              並同步。已建立的帳號可直接指派組別，不需要先登入。
            </p>
            <button
              className="button primary"
              disabled={busy || !groups.length}
            >
              {accountMode === "create" ? "建立帳號並指派" : "指派組別"}
            </button>
          </form>
        </section>
      </div>
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      <section className="panel">
        <div className="section-title">
          <Users size={20} />
          <h2>帳號與操作資格</h2>
          <span className="count-chip">{accounts.length} 位成員</span>
        </div>
        <div className="accounts-list">
          {accounts.map((account) => (
            <form
              className="account-row"
              key={`${account.id}-${account.groupId}-${account.active}`}
              onSubmit={(e) => void submit(e, "account")}
            >
              <input type="hidden" name="userId" value={account.id} />
              <div className="account-identity">
                <span className="avatar">
                  {account.display_name.slice(0, 1) || "人"}
                </span>
                <div>
                  <strong>{account.display_name || "尚未設定名稱"}</strong>
                  <small>{account.email || account.id.slice(0, 8)}</small>
                  {account.admin && <small>全站管理員</small>}
                </div>
              </div>
              {!account.admin && (
                <>
                  <label>
                    顯示名稱
                    <input
                      aria-label={`${account.display_name}的顯示名稱`}
                      name="displayName"
                      defaultValue={account.display_name}
                      maxLength={100}
                    />
                  </label>
                  <label>
                    組別
                    <select name="groupId" defaultValue={account.groupId}>
                      <option value="">撤銷組別資格</option>
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    角色
                    <select name="role" defaultValue={account.role}>
                      <option value="member">組員</option>
                      <option value="leader">組長</option>
                    </select>
                  </label>
                  <label>
                    狀態
                    <select name="active" defaultValue={String(account.active)}>
                      <option value="true">啟用</option>
                      <option value="false">停用</option>
                    </select>
                  </label>
                  <button className="button small" disabled={busy}>
                    儲存
                  </button>
                </>
              )}
            </form>
          ))}
        </div>
      </section>
    </>
  );
}
