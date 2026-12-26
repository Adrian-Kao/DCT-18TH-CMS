import { route } from "@/lib/http";
import { requireActor } from "@/lib/auth";
export const GET = route(async () => {
  const { db } = await requireActor();
  const { data, error } = await db
    .from("works")
    .select("id,group_id,slug,publication_status,groups(name,code)")
    .order("slug");
  if (error) throw new Error(error.message);
  return { data };
});
