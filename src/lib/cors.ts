export function publicCorsHeaders(
  origin: string | null,
  cmsOrigin: string,
  allowedOrigins: string,
): Headers | null {
  const headers = new Headers({
    "Cache-Control": "no-store",
    Vary: "Origin",
    "X-Content-Type-Options": "nosniff",
  });
  const allowed = new Set([
    cmsOrigin,
    ...allowedOrigins
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  ]);
  if (origin && !allowed.has(origin)) return null;
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Accept, Content-Type");
  return headers;
}
