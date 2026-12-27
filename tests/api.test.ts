import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import SwaggerParser from "@apidevtools/swagger-parser";
import { NextRequest } from "next/server";
import { demoDraft, demoAssetId } from "../src/lib/demo";
import { toPublicWork, publicWorkSchema } from "../src/lib/public-contract";
import { openApiDocument } from "../src/lib/openapi";
import {
  parseEmailAllowlist,
  isAllowedEmailUser,
} from "../src/lib/email-policy";

vi.mock("server-only", () => ({}));
const data = vi.hoisted(() => ({
  publishedWorks: vi.fn(),
  publishedWork: vi.fn(),
}));
vi.mock("@/lib/data", () => data);
import { GET as list, OPTIONS } from "../src/app/api/v1/works/route";
import { GET as detail } from "../src/app/api/v1/works/[slug]/route";
import { GET as navigation } from "../src/app/api/v1/navigation/route";
const row = {
  work_id: "40000000-0000-4000-8000-000000000001",
  slug: "1",
  version_id: "50000000-0000-4000-8000-000000000001",
  document: demoDraft.document,
  image_map: {
    [demoAssetId]:
      "https://example.supabase.co/storage/v1/object/public/published-assets/image.webp",
  },
  published_at: "2026-12-26T00:00:00Z",
};
describe("Email account policy", () => {
  it("normalizes exact emails and fails closed for empty/wildcard/invalid settings", () => {
    expect(
      parseEmailAllowlist(" A@example.com, a@EXAMPLE.com; b@example.com\n"),
    ).toEqual(["a@example.com", "b@example.com"]);
    expect(parseEmailAllowlist("")).toEqual([]);
    expect(() => parseEmailAllowlist("*@example.com")).toThrow();
    expect(() => parseEmailAllowlist("not-an-email")).toThrow();
  });
  it("requires a confirmed Supabase Email and exact allowlist match without Google identity", () => {
    const user = { email: "A@example.com", email_confirmed_at: "2026-01-01" };
    expect(isAllowedEmailUser(user, ["a@example.com"])).toBe(true);
    expect(isAllowedEmailUser(user, [])).toBe(false);
    expect(
      isAllowedEmailUser({ ...user, email_confirmed_at: undefined }, [
        "a@example.com",
      ]),
    ).toBe(false);
    expect(
      isAllowedEmailUser({ ...user, email: "a@example.com.attacker.test" }, [
        "a@example.com",
      ]),
    ).toBe(false);
    expect(
      isAllowedEmailUser({ ...user, email: "a@example.com' OR '1'='1" }, [
        "a@example.com",
      ]),
    ).toBe(false);
    const forged = {
      ...user,
      email_confirmed_at: undefined,
      user_metadata: { email_verified: true },
    };
    expect(isAllowedEmailUser(forged, ["a@example.com"])).toBe(false);
  });
});

describe("public API and frontend contract", () => {
  it("projects legacy frontend fields and blocks without leaking internal records", () => {
    const result = toPublicWork({
      ...row,
      email: "private@example.com",
      reviews: [{ comment: "private" }],
      draft_revision: 3,
    } as typeof row);
    expect(publicWorkSchema.safeParse(result).success).toBe(true);
    expect(result.image).toBe(row.image_map[demoAssetId]);
    expect(result.cover.url).toBe(result.image);
    expect(result.title).toBe(row.document.meta.title);
    expect(result).not.toHaveProperty("reviews");
    expect(result).not.toHaveProperty("email");
    expect(result).not.toHaveProperty("draft_revision");
    expect(JSON.stringify(result)).not.toContain("private-assets");
    expect(
      toPublicWork({
        ...row,
        image_map: { [demoAssetId]: "javascript:alert(1)" },
      }).hero.url,
    ).toBeNull();
  });
  it("returns only published data, summary/full variants and navigation", async () => {
    data.publishedWorks.mockResolvedValue([row]);
    data.publishedWork.mockResolvedValue(row);
    const summary = await (
      await list(new NextRequest("http://localhost/api/v1/works"))
    ).json();
    expect(summary.data[0]).not.toHaveProperty("blocks");
    const full = await (
      await list(new NextRequest("http://localhost/api/v1/works?view=full"))
    ).json();
    expect(full.data[0].image).toBe(row.image_map[demoAssetId]);
    expect(full.meta).toEqual({ total: 1, apiVersion: "1" });
    const single = await (
      await detail(new NextRequest("http://localhost/api/v1/works/1"), {
        params: Promise.resolve({ slug: "1" }),
      })
    ).json();
    expect(single.data.versionId).toBe(row.version_id);
    const nav = await (
      await navigation(new NextRequest("http://localhost/api/v1/navigation"))
    ).json();
    expect(nav.data).toEqual([
      {
        id: row.work_id,
        slug: "1",
        label: row.document.meta.title,
        href: "/works/1",
      },
    ]);
    data.publishedWork.mockResolvedValue(null);
    expect(
      (
        await detail(new NextRequest("http://localhost/api/v1/works/1"), {
          params: Promise.resolve({ slug: "1" }),
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await list(
          new NextRequest("http://localhost/api/v1/works?view=private"),
        )
      ).status,
    ).toBe(422);
  });
  it("reports unavailable backend and enforces configured CORS with no credentials or cache", async () => {
    vi.stubEnv("FRONTEND_ORIGINS", "https://frontend.example");
    data.publishedWorks.mockRejectedValue(new Error("unavailable"));
    const response = await list(
      new NextRequest("http://localhost/api/v1/works", {
        headers: { Origin: "https://frontend.example" },
      }),
    );
    expect(response.status).toBe(503);
    expect(response.headers.get("access-control-allow-origin")).toBe(
      "https://frontend.example",
    );
    expect(response.headers.get("access-control-allow-credentials")).toBeNull();
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(
      OPTIONS(
        new NextRequest("http://localhost/api/v1/works", {
          headers: { Origin: "https://bad.example" },
        }),
      ).status,
    ).toBe(403);
    expect(
      OPTIONS(
        new NextRequest("http://localhost/api/v1/works", {
          headers: { Origin: "https://frontend.example" },
        }),
      ).status,
    ).toBe(204);
    vi.unstubAllEnvs();
  });
  it("embeds the same valid OpenAPI 3.1 contract in the standalone HTML and JSON", async () => {
    expect(JSON.parse(readFileSync("docs/openapi.json", "utf8"))).toEqual(
      openApiDocument,
    );
    const html = readFileSync("api.html", "utf8");
    const embedded = html.match(
      /<script id="openapi-document" type="application\/json">([\s\S]*?)<\/script>/,
    )?.[1];
    expect(JSON.parse(embedded!)).toEqual(openApiDocument);
    const resolved = await SwaggerParser.validate(
      structuredClone(openApiDocument) as never,
      { resolve: { external: false }, dereference: { circular: false } },
    );
    expect(resolved).toHaveProperty("openapi", "3.1.0");
    const display = html.match(
      /<script id="openapi-display" type="application\/json">([\s\S]*?)<\/script>/,
    )?.[1];
    expect(JSON.parse(display!)).toEqual(resolved);
  });
});
