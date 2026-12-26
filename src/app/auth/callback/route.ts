import { NextRequest, NextResponse } from "next/server";
export function GET(request: NextRequest) {
  return NextResponse.redirect(
    new URL(
      "/admin/login?notice=password",
      process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin,
    ),
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
