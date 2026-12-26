import { route } from "@/lib/http";
import { requireActor } from "@/lib/auth";
export const GET = route(async () => {
  const actor = await requireActor();
  return {
    data: {
      id: actor.user.id,
      email: actor.user.email,
      displayName: actor.profile.display_name,
      admin: actor.admin,
      memberships: actor.memberships,
    },
  };
});
