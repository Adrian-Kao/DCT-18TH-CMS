import "server-only";
import { redirect } from "next/navigation";
import { isConfigured, userClient } from "./supabase/server";
import { allowedEmails, syncEmailAccess } from "./email-access";
import { isAllowedEmailUser } from "./email-policy";

export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export async function requireActor() {
  if (!isConfigured()) throw new AppError("Supabase 尚未設定", 503);
  const db = await userClient();
  const {
    data: { user },
    error,
  } = await db.auth.getUser();
  if (error || !user) throw new AppError("請先登入", 401);
  try {
    await syncEmailAccess();
  } catch {
    throw new AppError(
      "Email 白名單授權尚未就緒，請確認 migration 與伺服器設定",
      503,
    );
  }
  if (!isAllowedEmailUser(user, allowedEmails()))
    throw new AppError("請使用白名單內且已驗證的 Email 帳號登入", 403);
  const { data: profile } = await db
    .from("profiles")
    .select("id,display_name,active")
    .eq("id", user.id)
    .single();
  if (!profile?.active) throw new AppError("帳號尚未啟用或已停用", 403);
  const { data: roles } = await db
    .from("platform_roles")
    .select("user_id")
    .eq("user_id", user.id);
  const admin = !!roles?.length;
  const { data: memberships } = await db
    .from("group_members")
    .select("group_id,role,active,groups(name,code)")
    .eq("user_id", user.id)
    .eq("active", true);
  if (!admin && !memberships?.length)
    throw new AppError("尚未取得組別資格，請聯絡管理員", 403);
  return { db, user, profile, admin, memberships: memberships ?? [] };
}
export async function pageActor(adminOnly = false) {
  if (!isConfigured()) redirect("/admin/login");
  let actor;
  try {
    actor = await requireActor();
  } catch {
    redirect("/admin/login?notice=access");
  }
  if (adminOnly && !actor.admin) redirect("/admin");
  return actor;
}
export async function requireWork(id: string, leader = false) {
  const actor = await requireActor();
  const { data: work, error } = await actor.db
    .from("works")
    .select("*")
    .eq("id", id)
    .single();
  if (error || !work) throw new AppError("找不到作品或沒有存取權限", 404);
  if (
    leader &&
    !actor.admin &&
    !actor.memberships.some(
      (m) => m.group_id === work.group_id && m.role === "leader",
    )
  )
    throw new AppError("只有組長可以送審或撤回", 403);
  return { ...actor, work };
}
export async function command(
  db: Awaited<ReturnType<typeof userClient>>,
  action: string,
  args: Record<string, unknown>,
) {
  const { data, error } = await db.rpc("cms_command", {
    p_action: action,
    p_args: args,
  });
  if (error) {
    if (error.message.includes("CONFLICT"))
      throw new AppError(
        "內容已有更新。你的修改仍保留，請匯出後重新載入，或手動合併。",
        409,
      );
    if (error.message.includes("FORBIDDEN"))
      throw new AppError("你沒有此操作的權限，或帳號資格已變更", 403);
    throw new AppError(error.message);
  }
  return data;
}
