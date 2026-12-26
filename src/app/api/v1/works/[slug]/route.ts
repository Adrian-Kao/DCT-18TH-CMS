import { NextRequest } from "next/server";
import { z } from "zod";
import { publishedWork } from "@/lib/data";
import { toPublicWork } from "@/lib/public-contract";
import { publicResponse, publicOptions } from "@/lib/public-http";
import { AppError } from "@/lib/auth";
export const dynamic = "force-dynamic";
export const OPTIONS = publicOptions;
export function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  return publicResponse(req, async () => {
    const { slug } = await context.params;
    z.string()
      .regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/)
      .parse(slug);
    const row = await publishedWork(slug);
    if (!row) throw new AppError("作品尚未發布、不存在或已下架", 404);
    return { data: toPublicWork(row) };
  });
}
