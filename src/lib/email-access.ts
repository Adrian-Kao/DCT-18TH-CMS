import "server-only";
import { serviceClient } from "./supabase/server";
import { parseEmailAllowlist } from "./email-policy";

let expires = 0;
let signature = "";
let pending: Promise<void> | undefined;

export function allowedEmails() {
  return parseEmailAllowlist(
    process.env.CMS_ALLOWED_EMAILS ?? process.env.CMS_ALLOWED_GOOGLE_EMAILS,
  );
}

// Sync only from trusted server configuration. DB grants expire after 10 min;
// active CMS requests refresh at most once/minute. Empty lists revoke all access.
export async function syncEmailAccess() {
  const emails = allowedEmails();
  const nextSignature = emails.join(",");
  if (Date.now() < expires && nextSignature === signature) return;
  if (pending) {
    await pending;
    if (signature === nextSignature && Date.now() < expires) return;
  }
  pending = (async () => {
    const { error } = await serviceClient().rpc("cms_sync_email_allowlist", {
      p_emails: emails,
    });
    if (error)
      throw new Error("Email 白名單同步失敗，請確認 migration 與伺服器金鑰");
    signature = nextSignature;
    expires = Date.now() + 60_000;
  })();
  try {
    await pending;
  } finally {
    pending = undefined;
  }
}
