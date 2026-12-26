import { z } from "zod";
import { route } from "@/lib/http";
import { requireWork } from "@/lib/auth";
export const GET = route(async (req) => {
  const workId = z.uuid().parse(req.nextUrl.searchParams.get("workId"));
  const { db } = await requireWork(workId);
  const { data, error } = await db
    .from("work_versions")
    .select("*,reviews(*)")
    .eq("work_id", workId)
    .order("version", { ascending: false });
  if (error) throw new Error(error.message);
  return {
    data: data.map((version) => ({
      ...version,
      // PostgREST can embed a unique relation as an object. Keep our API stable.
      reviews: Array.isArray(version.reviews)
        ? version.reviews
        : version.reviews
          ? [version.reviews]
          : [],
    })),
  };
});
