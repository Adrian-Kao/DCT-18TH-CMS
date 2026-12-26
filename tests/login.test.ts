import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("server-only", () => ({}));
const mock = vi.hoisted(() => ({
  signIn: vi.fn(),
  signOut: vi.fn(),
  actor: vi.fn(),
  sync: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  isConfigured: () => true,
  userClient: async () => ({
    auth: { signInWithPassword: mock.signIn, signOut: mock.signOut },
  }),
}));
vi.mock("@/lib/email-access", () => ({
  allowedEmails: () => ["member@example.com"],
  syncEmailAccess: mock.sync,
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  requireActor: mock.actor,
}));
import { AppError } from "../src/lib/auth";
import { POST } from "../src/app/api/auth/login/route";
function request(body: unknown, origin = "http://localhost:3000") {
  return new NextRequest("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(body),
  });
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
  vi.stubEnv("CMS_READ_ONLY", "false");
  mock.signIn.mockResolvedValue({ error: null });
  mock.signOut.mockResolvedValue({ error: null });
  mock.actor.mockResolvedValue({});
  mock.sync.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllEnvs());
describe("Email/password login boundary", () => {
  it("normalizes Email, verifies the unchanged password with Supabase and checks current roles", async () => {
    const password = "  P@ssword ' OR 1=1 --  ";
    const response = await POST(
      request({ email: " Member@Example.COM ", password }),
    );
    expect(response.status).toBe(200);
    expect(mock.signIn).toHaveBeenCalledWith({
      email: "member@example.com",
      password,
    });
    expect(mock.actor).toHaveBeenCalledOnce();
    expect(await response.json()).toEqual({ ok: true, redirectTo: "/admin" });
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
  it("rejects non-allowlisted Email before contacting password authentication", async () => {
    expect(
      (
        await POST(
          request({
            email: "member@example.com.attacker.test",
            password: "anything",
          }),
        )
      ).status,
    ).toBe(401);
    expect(mock.signIn).not.toHaveBeenCalled();
  });
  it("rejects SQL-shaped Email, malformed types and privilege fields", async () => {
    for (const body of [
      { email: "member@example.com' OR 1=1 --", password: "anything" },
      { email: { $ne: null }, password: "anything" },
      { email: "member@example.com", password: "anything", role: "admin" },
    ])
      expect((await POST(request(body))).status).toBe(422);
    expect(mock.signIn).not.toHaveBeenCalled();
  });
  it("does not authenticate wrong passwords, even when Email matches", async () => {
    mock.signIn.mockResolvedValue({
      error: { status: 400, code: "invalid_credentials" },
    });
    expect(
      (await POST(request({ email: "member@example.com", password: "wrong" })))
        .status,
    ).toBe(401);
    expect(mock.actor).not.toHaveBeenCalled();
  });
  it("clears the new session if disabled or lacking group access", async () => {
    mock.actor.mockRejectedValue(new AppError("帳號已停用", 403));
    expect(
      (
        await POST(
          request({ email: "member@example.com", password: "password" }),
        )
      ).status,
    ).toBe(403);
    expect(mock.signOut).toHaveBeenCalledOnce();
  });
  it("blocks cross-origin login but permits authenticated reading in archive mode", async () => {
    expect(
      (
        await POST(
          request(
            { email: "member@example.com", password: "password" },
            "https://attacker.example",
          ),
        )
      ).status,
    ).toBe(403);
    expect(mock.signIn).not.toHaveBeenCalled();
    vi.stubEnv("CMS_READ_ONLY", "true");
    expect(
      (
        await POST(
          request({ email: "member@example.com", password: "password" }),
        )
      ).status,
    ).toBe(200);
  });
  it("fails closed if the policy cannot sync and preserves Auth rate limits", async () => {
    mock.sync.mockRejectedValueOnce(new Error("migration missing"));
    expect(
      (
        await POST(
          request({ email: "member@example.com", password: "password" }),
        )
      ).status,
    ).toBe(503);
    expect(mock.signIn).not.toHaveBeenCalled();
    mock.signIn.mockResolvedValue({ error: { status: 429 } });
    expect(
      (
        await POST(
          request({ email: "member@example.com", password: "password" }),
        )
      ).status,
    ).toBe(429);
  });
});
