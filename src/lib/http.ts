import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "./auth";
export function route(
  fn: (req: NextRequest) => Promise<unknown>,
  options: { allowReadOnly?: boolean } = {},
) {
  return async (req: NextRequest) => {
    try {
      if (!["GET", "HEAD"].includes(req.method)) {
        const expected = process.env.NEXT_PUBLIC_SITE_URL;
        if (!expected || req.headers.get("origin") !== new URL(expected).origin)
          throw new AppError("請由本站操作", 403);
        if (process.env.CMS_READ_ONLY === "true" && !options.allowReadOnly)
          throw new AppError("展覽已封存，目前為唯讀模式", 403);
        if (Number(req.headers.get("content-length") || 0) > 1_000_000)
          throw new AppError("請求過大", 413);
      }
      return NextResponse.json(await fn(req), {
        headers: { "Cache-Control": "private, no-store" },
      });
    } catch (e) {
      if (e instanceof ZodError)
        return NextResponse.json(
          {
            error: e.issues
              .map((i) => `${i.path.join(".")}：${i.message}`)
              .join("；"),
          },
          { status: 422 },
        );
      if (e instanceof AppError)
        return NextResponse.json({ error: e.message }, { status: e.status });
      console.error(
        "CMS request failed",
        e instanceof Error ? e.message : "Unknown error",
      );
      return NextResponse.json(
        { error: "操作失敗，請稍後重試或聯絡管理員" },
        { status: 500 },
      );
    }
  };
}
export async function readJson(req: NextRequest) {
  const reader = req.body?.getReader();
  if (!reader) throw new AppError("缺少請求內容");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 1_000_000) {
      await reader.cancel();
      throw new AppError("內容超過大小限制", 413);
    }
    chunks.push(value);
  }
  const body = Buffer.concat(chunks).toString("utf8");
  try {
    return JSON.parse(body);
  } catch {
    throw new AppError("無效的 JSON");
  }
}
