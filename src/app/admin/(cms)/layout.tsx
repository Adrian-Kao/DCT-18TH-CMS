import { pageActor } from "@/lib/auth";
import { AdminShell } from "@/components/admin-shell";
export default async function CmsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await pageActor();
  const membership = actor.memberships[0];
  const group = membership?.groups as unknown as { name: string } | null;
  return (
    <AdminShell
      name={actor.profile.display_name || "創作者"}
      group={actor.admin ? "展覽管理中心" : group?.name || "創作團隊"}
      admin={actor.admin}
    >
      {children}
    </AdminShell>
  );
}
