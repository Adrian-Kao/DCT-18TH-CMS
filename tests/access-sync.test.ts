import { spawn } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

const secret = "test-secret-must-not-be-printed";
let responseStatus = 204;
let responseBody: unknown = null;
let disconnect = false;
let stall = false;
let requests: {
  url: string | undefined;
  method: string | undefined;
  body: unknown;
}[] = [];
const server = createServer(async (req, res) => {
  if (disconnect) {
    req.socket.destroy();
    return;
  }
  if (stall) return;
  let body = "";
  for await (const chunk of req) body += chunk;
  requests.push({ url: req.url, method: req.method, body: JSON.parse(body) });
  res.writeHead(responseStatus, { "Content-Type": "application/json" });
  res.end(responseStatus === 204 ? undefined : JSON.stringify(responseBody));
});
let url: string;
beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
beforeEach(() => {
  responseStatus = 204;
  responseBody = null;
  disconnect = false;
  stall = false;
  requests = [];
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

async function runSync(env: Record<string, string> = {}) {
  const child = spawn(
    process.execPath,
    ["--import", "tsx", "scripts/sync-email-access.ts"],
    {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      env: {
        ...process.env,
        NODE_ENV: "test",
        NEXT_PUBLIC_SUPABASE_URL: url,
        SUPABASE_SECRET_KEY: secret,
        CMS_ALLOWED_EMAILS: " MEMBER@EXAMPLE.COM , member@example.com",
        CMS_ALLOWED_GOOGLE_EMAILS: "",
        ...env,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });
  const timer = setTimeout(() => child.kill(), 18000);
  const code = await new Promise<number | null>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", resolve);
  }).finally(() => clearTimeout(timer));
  expect(output).not.toMatch(
    /UV_HANDLE_CLOSING|Assertion failed|triggerUncaughtException/,
  );
  expect(output).not.toContain(secret);
  expect(output).not.toContain("member@example.com");
  return { code, output };
}

it("syncs normalized exact emails and exits successfully", async () => {
  const result = await runSync();
  expect(result.code).toBe(0);
  expect(result.output).toContain("已同步 1 個 Email 帳號");
  expect(requests).toEqual([
    {
      url: "/rest/v1/rpc/cms_sync_email_allowlist",
      method: "POST",
      body: { p_emails: ["member@example.com"] },
    },
  ]);
});
it("syncs an explicit empty list without falling back to the legacy variable", async () => {
  const result = await runSync({
    CMS_ALLOWED_EMAILS: "",
    CMS_ALLOWED_GOOGLE_EMAILS: "old@example.com",
  });
  expect(result.code).toBe(0);
  expect(requests[0].body).toEqual({ p_emails: [] });
});
it("reports a missing migration and exits with code 1 instead of throwing", async () => {
  responseStatus = 404;
  responseBody = { code: "PGRST202", message: secret };
  const result = await runSync();
  expect(result.code).toBe(1);
  expect(result.output).toContain("20261226072722_email_password_access.sql");
  expect(result.output).not.toContain("已同步");
});
it.each([401, 403])(
  "explains a rejected server key (HTTP %s)",
  async (status) => {
    responseStatus = status;
    responseBody = { code: "42501", message: secret };
    const result = await runSync();
    expect(result.code).toBe(1);
    expect(result.output).toContain("不可使用 Publishable / anon key");
  },
);
it("reports connection failures without a native shutdown crash", async () => {
  disconnect = true;
  const result = await runSync();
  expect(result.code).toBe(1);
  expect(result.output).toContain("無法連線到 Supabase");
});
it("bounds a stalled request and exits normally", async () => {
  stall = true;
  const result = await runSync();
  expect(result.code).toBe(1);
  expect(result.output).toContain("連線逾時（15 秒）");
});
it.each([
  [{ SUPABASE_SECRET_KEY: "" }, "請先填寫 .env"],
  [{ NEXT_PUBLIC_SUPABASE_URL: "invalid" }, "完整的 Supabase Project URL"],
  [{ CMS_ALLOWED_EMAILS: "*@example.com" }, "必須是完整 Email"],
])(
  "rejects invalid configuration before network access (%s)",
  async (env, message) => {
    const result = await runSync(env);
    expect(result.code).toBe(1);
    expect(result.output).toContain(message);
    expect(requests).toHaveLength(0);
  },
);
it("reports an unexpected API error without dumping remote details", async () => {
  responseStatus = 500;
  responseBody = {
    code: "P0001",
    message: secret,
    details: "member@example.com",
  };
  const result = await runSync();
  expect(result.code).toBe(1);
  expect(result.output).toContain("HTTP 500，P0001");
});
