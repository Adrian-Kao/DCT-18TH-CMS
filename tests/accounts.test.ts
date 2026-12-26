import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("server-only", () => ({}));
const mock = vi.hoisted(() => ({
  actor: vi.fn(),
  command: vi.fn(),
  createUser: vi.fn(),
  from: vi.fn(),
}));
vi.mock("@/lib/auth", async (original) => ({
  ...(await original<typeof import("../src/lib/auth")>()),
  requireActor: mock.actor,
  command: mock.command,
}));
vi.mock("@/lib/email-access", () => ({
  allowedEmails: () => ["member@example.com"],
}));
vi.mock("@/lib/supabase/server", () => ({
  serviceClient: () => ({ auth: { admin: { createUser: mock.createUser } } }),
}));
import { POST } from "../src/app/api/manage/route";
const groupId = "30000000-0000-4000-8000-000000000001";
const userId = "20000000-0000-4000-8000-000000000003";
const payload = {
  action: "create",
  email: "member@example.com",
  password: "T3st!password-123",
  displayName: "成員",
  groupId,
  role: "member",
};
const request = (body = payload) =>
  new NextRequest("http://localhost:3000/api/manage", {
    method: "POST",
    headers: {
      Origin: "http://localhost:3000",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
  vi.stubEnv("CMS_READ_ONLY", "false");
  mock.actor.mockResolvedValue({ admin: true, db: { from: mock.from } });
  mock.from.mockImplementation((table) => {
    const query = { select: vi.fn(), eq: vi.fn(), single: vi.fn() };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.single.mockResolvedValue({
      data: table === "groups" ? { id: groupId } : { read_only: false },
      error: null,
    });
    return query;
  });
  mock.createUser.mockResolvedValue({
    data: { user: { id: userId } },
    error: null,
  });
  mock.command.mockResolvedValue({});
});
afterEach(() => vi.unstubAllEnvs());
it("only admins can create password accounts", async () => {
  mock.actor.mockResolvedValue({ admin: false });
  expect((await POST(request())).status).toBe(403);
  expect(mock.createUser).not.toHaveBeenCalled();
});
it("sends passwords only to Supabase Auth and never to RPC, metadata or response", async () => {
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(mock.createUser).toHaveBeenCalledWith({
    email: payload.email,
    password: payload.password,
    email_confirm: true,
    user_metadata: { display_name: payload.displayName },
  });
  expect(mock.command.mock.calls[0][2]).toEqual({
    userId,
    displayName: payload.displayName,
    active: true,
    groupId,
    role: "member",
  });
  expect(await response.json()).toEqual({ ok: true });
});
it("blocks non-allowlisted accounts and short passwords before creating users", async () => {
  expect(
    (await POST(request({ ...payload, email: "other@example.com" }))).status,
  ).toBe(403);
  expect((await POST(request({ ...payload, password: "short" }))).status).toBe(
    422,
  );
  expect(mock.createUser).not.toHaveBeenCalled();
});
it("reports partial account creation without pretending that group access was granted", async () => {
  mock.command.mockRejectedValue(new Error("group assignment failed"));
  const response = await POST(request());
  expect(response.status).toBe(503);
  const result = await response.json();
  expect(result.error).toContain("指派既有帳號");
  expect(JSON.stringify(result)).not.toContain(payload.password);
});
