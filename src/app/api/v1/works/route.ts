import { NextRequest } from "next/server";
import { z } from "zod";
import { publishedWorks } from "@/lib/data";
import { toPublicWork, toPublicSummary } from "@/lib/public-contract";
import { publicResponse, publicOptions } from "@/lib/public-http";
export const dynamic = "force-dynamic";
export const OPTIONS = publicOptions;
export function GET(req: NextRequest) {
  return publicResponse(req, async () => {
    const view = z
      .enum(["summary", "full"])
      .parse(req.nextUrl.searchParams.get("view") || "summary");
    const rows = await publishedWorks();
    return {
      data: rows.map((row) =>
        view === "full" ? toPublicWork(row) : toPublicSummary(row),
      ),
      meta: { total: rows.length, apiVersion: "1" },
    };
  });
}
