import { route, readJson } from "@/lib/http";
import { requireActor, command, AppError } from "@/lib/auth";
import { serviceClient } from "@/lib/supabase/server";
import { emptyDocument } from "@/lib/content";
import { manageCommandSchema } from "@/lib/api-contract";
import { allowedEmails } from "@/lib/email-access";
import { isAllowedEmailUser } from "@/lib/email-policy";

export const POST = route(async (req) => {
  const actor = await requireActor();
  if (!actor.admin) throw new AppError("此操作僅限管理員", 403);
  const args = manageCommandSchema.parse(await readJson(req));
  if (args.action === "group")
    return command(actor.db, "group", {
      ...args,
      document: emptyDocument(args.title),
    });
  if (args.action === "account") return command(actor.db, "account", args);
  const email = args.email.trim().toLowerCase();
  const allowed = allowedEmails();
  if (!allowed.includes(email))
    throw new AppError("請先把此 Email 加入伺服器 .env 白名單並重新啟動", 403);
  const service = serviceClient();
  if (args.action === "create") {
    const { data: group, error: groupError } = await actor.db
      .from("groups")
      .select("id")
      .eq("id", args.groupId)
      .single();
    if (groupError || !group) throw new AppError("組別不存在", 404);
    const { data: settings, error: settingsError } = await actor.db
      .from("site_settings")
      .select("read_only")
      .single();
    if (settingsError || !settings)
      throw new AppError("無法確認網站寫入狀態", 503);
    if (settings.read_only) throw new AppError("展覽已封存", 403);
    const { data, error } = await service.auth.admin.createUser({
      email,
      password: args.password,
      email_confirm: true,
      user_metadata: { display_name: args.displayName },
    });
    if (error || !data.user)
      throw new AppError(
        "建立帳號失敗：請確認 Email 尚未使用，且密碼符合 Supabase 設定",
        400,
      );
    try {
      await command(actor.db, "account", {
        userId: data.user.id,
        displayName: args.displayName,
        active: true,
        groupId: args.groupId,
        role: args.role,
      });
    } catch {
      throw new AppError(
        "帳號已建立，但指派失敗。請使用「指派既有帳號」完成組別設定；帳號目前沒有作品操作權限。",
        503,
      );
    }
    return { ok: true };
  }
  for (let page = 1; ; page++) {
    const { data, error } = await service.auth.admin.listUsers({
      page,
      perPage: 100,
    });
    if (error) throw new AppError("讀取帳號失敗，請稍後再試", 503);
    const user = data.users.find((u) => u.email?.toLowerCase() === email);
    if (user) {
      if (!isAllowedEmailUser(user, allowed))
        throw new AppError("此帳號的 Email 尚未確認", 403);
      await command(actor.db, "account", {
        userId: user.id,
        displayName: args.displayName,
        active: true,
        groupId: args.groupId,
        role: args.role,
      });
      return { ok: true };
    }
    if (data.users.length < 100) break;
  }
  throw new AppError("找不到帳號，請先建立 Email／密碼帳號", 404);
});
