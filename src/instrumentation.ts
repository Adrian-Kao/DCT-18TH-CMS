export async function register() {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.NEXT_PHASE === "phase-production-build"
  )
    return;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY)
    return;
  const { syncEmailAccess } = await import("./lib/email-access");
  // Requests retry and fail closed if startup sync cannot reach the database.
  await syncEmailAccess().catch(() =>
    console.error(
      "CMS Email access sync failed; protected requests remain blocked until synchronization succeeds.",
    ),
  );
}
