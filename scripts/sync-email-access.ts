import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { parseEmailAllowlist } from "../src/lib/email-policy";

// Only controlled messages are printed; credentials and remote error bodies stay private.
class SyncError extends Error {}

async function main() {
  nextEnv.loadEnvConfig(process.cwd());
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key)
    throw new SyncError(
      "請先填寫 .env 的 NEXT_PUBLIC_SUPABASE_URL 與 SUPABASE_SECRET_KEY。",
    );
  let endpoint: URL;
  try {
    endpoint = new URL(url);
  } catch {
    throw new SyncError(
      "NEXT_PUBLIC_SUPABASE_URL 必須是完整的 Supabase Project URL。",
    );
  }
  if (
    !["https:", "http:"].includes(endpoint.protocol) ||
    endpoint.username ||
    endpoint.password
  )
    throw new SyncError(
      "NEXT_PUBLIC_SUPABASE_URL 必須使用 HTTP / HTTPS，且不能內含帳密。",
    );

  let emails: string[];
  try {
    emails = parseEmailAllowlist(
      process.env.CMS_ALLOWED_EMAILS ??
        process.env.CMS_ALLOWED_GOOGLE_EMAILS ??
        "",
    );
  } catch {
    throw new SyncError(
      "CMS_ALLOWED_EMAILS 必須是完整 Email，以逗號分隔，最多 1000 個，不支援萬用字元。",
    );
  }
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const signal = AbortSignal.timeout(15000);
  const { error, status } = await db
    .rpc("cms_sync_email_allowlist", { p_emails: emails })
    .abortSignal(signal);
  if (error) {
    if (signal.aborted)
      throw new SyncError(
        "連線逾時（15 秒）。請檢查 Supabase 專案狀態及網路後重試。",
      );
    if (error.code === "PGRST202" || error.code === "42883")
      throw new SyncError(
        "資料庫找不到 cms_sync_email_allowlist。請依 docs/SETUP.md 套用 migration（包含 20261226072722_email_password_access.sql），再重試。",
      );
    if (status === 401 || status === 403 || error.code === "42501")
      throw new SyncError(
        "Supabase 拒絕存取。請確認 SUPABASE_SECRET_KEY 是同一專案的 Secret / service_role key，且已套用 migration；不可使用 Publishable / anon key。",
      );
    if (status === 0)
      throw new SyncError(
        "無法連線到 Supabase。請檢查 NEXT_PUBLIC_SUPABASE_URL、DNS、網路及專案是否暫停。",
      );
    const code = /^[A-Z0-9_]{1,20}$/.test(error.code) ? error.code : "UNKNOWN";
    throw new SyncError(
      `Supabase 回報錯誤（HTTP ${status}，${code}），請查看專案 API / PostgreSQL 日誌。`,
    );
  }
  console.log(
    `已同步 ${emails.length} 個 Email 帳號。請重新啟動所有 CMS 執行個體以載入相同 .env。`,
  );
}

// Let Node drain pending work. An uncaught rejection / process.exit() after fetch
// can trigger the Windows libuv shutdown assertion on affected Node releases.
main().catch((error: unknown) => {
  console.error(
    `白名單同步失敗：${error instanceof SyncError ? error.message : "同步程序發生未預期錯誤，請確認環境設定及 Node.js 版本後重試。"}`,
  );
  process.exitCode = 1;
});
