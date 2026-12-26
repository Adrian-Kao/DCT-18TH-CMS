import { route, readJson } from "@/lib/http";
import { AppError, requireActor } from "@/lib/auth";
import { allowedEmails, syncEmailAccess } from "@/lib/email-access";
import { loginSchema } from "@/lib/email-policy";
import { isConfigured, userClient } from "@/lib/supabase/server";

export const POST = route(
  async (request) => {
    const input = loginSchema.parse(await readJson(request));
    if (!isConfigured()) throw new AppError("Supabase 尚未設定", 503);
    if (!allowedEmails().includes(input.email))
      throw new AppError("Email 或密碼不正確，或帳號未獲授權", 401);
    try {
      await syncEmailAccess();
    } catch {
      throw new AppError(
        "Email 白名單尚未就緒，請套用最新 migration 並同步設定",
        503,
      );
    }
    const db = await userClient();
    const { error } = await db.auth.signInWithPassword(input);
    if (error) {
      if (error.status === 429)
        throw new AppError("登入嘗試過於頻繁，請稍後再試", 429);
      if (error.code === "email_provider_disabled")
        throw new AppError("請在 Supabase 啟用 Email 登入提供者", 503);
      throw new AppError("Email 或密碼不正確，或帳號未獲授權", 401);
    }
    try {
      await requireActor();
    } catch (error) {
      await db.auth.signOut();
      throw error;
    }
    return { ok: true, redirectTo: "/admin" };
  },
  { allowReadOnly: true },
);
