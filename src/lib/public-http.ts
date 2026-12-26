import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { publicCorsHeaders } from "./cors";
import { AppError } from "./auth";

function cors(req: NextRequest) {
  return publicCorsHeaders(
    req.headers.get("origin"),
    req.nextUrl.origin,
    process.env.FRONTEND_ORIGINS || "",
  );
}
export function publicOptions(req: NextRequest) {
  const headers = cors(req);
  return new NextResponse(null, {
    status: headers ? 204 : 403,
    headers: headers || { "Cache-Control": "no-store", Vary: "Origin" },
  });
}
export async function publicResponse(
  req: NextRequest,
  run: () => Promise<unknown>,
) {
  const headers = cors(req);
  if (!headers)
    return NextResponse.json(
      { error: "此前端來源尚未允許讀取 API" },
      { status: 403, headers: { "Cache-Control": "no-store", Vary: "Origin" } },
    );
  try {
    return NextResponse.json(await run(), { headers });
  } catch (e) {
    if (e instanceof AppError)
      return NextResponse.json(
        { error: e.message },
        { status: e.status, headers },
      );
    if (e instanceof ZodError)
      return NextResponse.json(
        { error: "參數或公開資料格式不正確" },
        { status: 422, headers },
      );
    console.error(
      "Public API failed",
      e instanceof Error ? e.message : "Unknown error",
    );
    return NextResponse.json(
      { error: "公開內容暫時無法讀取，請稍後重試" },
      { status: 503, headers },
    );
  }
}
