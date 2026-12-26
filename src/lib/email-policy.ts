import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(254));
export const loginSchema = z
  .object({ email: emailSchema, password: z.string().min(1).max(128) })
  .strict();
export const newPasswordSchema = z
  .string()
  .min(12, "密碼至少 12 個字元")
  .max(128);

// Exact matching only. No substring, regex or SQL expressions from user input.
export function parseEmailAllowlist(raw: string | undefined): string[] {
  const emails = (raw || "")
    .split(/[,;\n]/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (emails.length > 1000) throw new Error("Email 白名單最多 1000 個帳號");
  for (const email of emails)
    if (!emailSchema.safeParse(email).success || email.includes("*"))
      throw new Error(
        "CMS_ALLOWED_EMAILS 必須是完整 Email，以逗號分隔，不支援萬用字元",
      );
  return [...new Set(emails)].sort();
}
export function isAllowedEmailUser(
  user: { email?: string; email_confirmed_at?: string },
  allowlist: string[],
) {
  const email = emailSchema.safeParse(user.email);
  return (
    email.success && !!user.email_confirmed_at && allowlist.includes(email.data)
  );
}
