import { pageActor } from "@/lib/auth";
import { serviceClient } from "@/lib/supabase/server";
import { PageHeading } from "@/components/admin-ui";
import { AccountManager } from "@/components/account-manager";
export default async function Accounts() {
  const actor = await pageActor(true);
  const [groups, profiles, members, admins, users] = await Promise.all([
    actor.db.from("groups").select("*").order("code"),
    actor.db.from("profiles").select("*").order("created_at"),
    actor.db.from("group_members").select("*").eq("active", true),
    actor.db.from("platform_roles").select("user_id"),
    serviceClient().auth.admin.listUsers({ perPage: 1000, page: 1 }),
  ]);
  for (const result of [groups, profiles, members, admins])
    if (result.error) throw new Error(result.error.message);
  const accounts =
    profiles.data?.map((p) => {
      const membership = members.data?.find((m) => m.user_id === p.id);
      return {
        ...p,
        email: users.data?.users.find((u) => u.id === p.id)?.email || "",
        admin: !!admins.data?.some((a) => a.user_id === p.id),
        groupId: membership?.group_id || "",
        role: membership?.role || "member",
      };
    }) ?? [];
  return (
    <main className="page-content">
      <PageHeading
        eyebrow="PEOPLE & GROUPS"
        title="帳號與組別"
        description="每位成員有自己的帳號，每份作品由整個團隊共同擁有。"
      />
      <AccountManager groups={groups.data ?? []} accounts={accounts} />
    </main>
  );
}
