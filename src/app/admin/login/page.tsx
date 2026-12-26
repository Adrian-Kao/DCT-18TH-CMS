import { AuthForm } from "@/components/auth-form";
import { isConfigured } from "@/lib/supabase/server";
import { allowedEmails } from "@/lib/email-access";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
  let allowlistReady = false;
  try {
    allowlistReady = allowedEmails().length > 0;
  } catch {
    /* Invalid config keeps sign-in disabled. */
  }
  return (
    <AuthForm
      configured={isConfigured()}
      allowlistReady={allowlistReady}
      notice={notice}
    />
  );
}
