import { z } from "zod";
import { route } from "@/lib/http";
import { requireWork, AppError } from "@/lib/auth";
export const GET = route(async (req) => {
  const workId = z.uuid().parse(req.nextUrl.searchParams.get("workId"));
  const { db } = await requireWork(workId);
  const { data, error } = await db
    .from("work_drafts")
    .select("*")
    .eq("work_id", workId)
    .single();
  if (error) throw new AppError("找不到草稿", 404);
  return { data };
});
