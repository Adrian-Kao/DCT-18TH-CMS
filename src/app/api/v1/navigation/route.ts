import { NextRequest } from "next/server";
import { publishedWorks } from "@/lib/data";
import { publicResponse, publicOptions } from "@/lib/public-http";
export const dynamic = "force-dynamic";
export const OPTIONS = publicOptions;
export function GET(req: NextRequest) {
  return publicResponse(req, async () => {
    const rows = await publishedWorks();
    return {
      data: rows.map((w) => ({
        id: w.work_id,
        slug: w.slug,
        label: w.document.meta.title,
        href: `/works/${w.slug}`,
      })),
    };
  });
}
