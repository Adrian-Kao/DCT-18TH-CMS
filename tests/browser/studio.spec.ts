import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
test("public routes do not publish sample content and private routes require login", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "登入管理後臺" }),
  ).toBeVisible();
  await expect(page.getByText("在訊號之間", { exact: true })).toHaveCount(0);
  await expect(page).toHaveURL(/\/admin\/login/);
  const missing = await page.goto("/works/1");
  expect(missing?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "找不到此管理頁面" }),
  ).toBeVisible();
  await page.goto("/admin/manage/accounts");
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(
    page.getByRole("button", { name: "登入管理後臺" }),
  ).toBeDisabled();
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  await expect(page.getByLabel("密碼", { exact: true })).toHaveAttribute(
    "type",
    "password",
  );
  await expect(page.getByRole("button", { name: /Google/ })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: /Swagger|API 文件/ }),
  ).toHaveCount(0);
  const crossOrigin = await request.post("/api/work", {
    headers: { Origin: "https://untrusted.example" },
    data: { action: "save" },
  });
  expect(crossOrigin.status()).toBe(403);
  const response = await request.get("/admin/login");
  expect(response.headers()["x-robots-tag"]).toContain("noindex");
  expect(response.headers()["cache-control"]).toContain("no-store");
});
test("editor edits metadata, autosaves, recovers and renders the same preview", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/demo");
  await expect(
    page.getByRole("link", { name: /Swagger|API 文件/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "在訊號之間", exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "基本資料與團隊" }).click();
  await page
    .getByLabel("作品名稱", { exact: true })
    .fill("測試作品：在訊號之間");
  await page.getByLabel("一句話摘要").fill("這是編輯器自動儲存與預覽的測試。");
  await expect(page.locator(".save-state")).toContainText("已儲存至此瀏覽器");
  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("dct-local-draft-demo")!),
  );
  expect(stored.meta.title).toBe("測試作品：在訊號之間");
  await page.getByRole("button", { name: "預覽", exact: true }).click();
  await expect(
    page
      .getByRole("dialog", { name: "草稿預覽" })
      .getByRole("heading", { name: "測試作品：在訊號之間", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("dialog", { name: "草稿預覽" })
      .getByText("這是編輯器自動儲存與預覽的測試。", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "返回編輯器" }).click();
  await page.reload();
  await expect(
    page.getByText("找到本機尚未送出的草稿。", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "恢復修改" }).click();
  await expect(
    page
      .getByRole("heading", { name: "測試作品：在訊號之間", exact: true })
      .first(),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "送出審核" })).toBeDisabled();
  const previewFrame = page.frameLocator("iframe");
  await expect(
    previewFrame.getByRole("heading", {
      name: "測試作品：在訊號之間",
      exact: true,
    }),
  ).toBeVisible();
  await previewFrame
    .getByRole("heading", { name: "在連線與斷線之間， 找到相遇的可能。" })
    .click();
  await page
    .getByRole("textbox", { name: "標題文字", exact: true })
    .fill("透過區塊設定編輯的新標題");
  await expect(
    previewFrame.getByRole("heading", { name: "透過區塊設定編輯的新標題" }),
  ).toBeVisible();
  await expect(page.locator(".save-state")).toContainText("已儲存至此瀏覽器");
  await page.screenshot({
    path: testInfo.outputPath("editor-desktop.png"),
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
test("asset drawer and responsive preview remain usable on a phone", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo");
  await page.getByRole("button", { name: "素材庫", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "本組素材庫" })).toBeVisible();
  await expect(page.getByRole("button", { name: "選擇圖片" })).toBeDisabled();
  await expect(
    page.getByAltText("between-signals-key-visual.svg（示範）"),
  ).toBeVisible();
  await page.getByRole("button", { name: "關閉素材庫" }).click();
  await page.getByRole("button", { name: "預覽", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "草稿預覽" })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  await page.screenshot({
    path: testInfo.outputPath("preview-mobile.png"),
    fullPage: true,
  });
});

test("documentation is removed from the website and public API remains available", async ({
  request,
}) => {
  for (const path of ["/api-docs", "/api/openapi", "/api.html"]) {
    expect((await request.get(path)).status()).toBe(404);
  }
  const res = await request.get("/api/v1/works", {
    headers: { Origin: "http://localhost:3001" },
  });
  expect(res.status()).toBe(503);
  expect(res.headers()["access-control-allow-origin"]).toBe(
    "http://localhost:3001",
  );
  expect(await res.json()).toHaveProperty("error");
});

test("standalone api.html opens offline, shows schemas and downloads its embedded spec", async ({
  page,
  context,
}, testInfo) => {
  const errors: string[] = [];
  const remoteRequests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (/^https?:/.test(request.url())) remoteRequests.push(request.url());
  });
  await context.setOffline(true);
  await page.goto(pathToFileURL(resolve("api.html")).href);
  await expect(
    page.getByRole("heading", { name: "CMS API 與前端串接文件" }),
  ).toBeVisible();
  await expect(page.locator("#effects tbody tr")).toHaveCount(7);
  await expect(
    page.locator(".swagger-ui").getByText("/api/v1/works", { exact: true }),
  ).toBeVisible();
  const operation = page
    .locator(".opblock")
    .filter({ has: page.getByText("/api/v1/works", { exact: true }) });
  await operation.locator(".opblock-summary-control").click();
  await expect(
    operation.getByText("view", { exact: true }).first(),
  ).toBeVisible();
  const responseExample = operation.locator(".responses-wrapper pre").first();
  await expect(responseExample).toContainText('"slug"');
  await expect(responseExample).toContainText('"title"');
  await expect(page.locator(".errors-wrapper")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Try it out|Execute/ }),
  ).toHaveCount(0);
  await page
    .getByLabel("CMS 網址", { exact: true })
    .fill("https://cms.example.test");
  await page.getByRole("button", { name: "更新範例網址" }).click();
  await expect(page.locator("#fetch-example")).toContainText(
    "https://cms.example.test/api/v1/works?view=full",
  );
  expect(await page.locator("#fetch-example").textContent()).toContain("\n");
  await expect(responseExample).toContainText('"slug"');
  await expect(page.locator(".errors-wrapper")).toHaveCount(0);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "下載 OpenAPI JSON" }).click();
  const download = await downloading;
  const output = testInfo.outputPath("openapi.json");
  await download.saveAs(output);
  const spec = JSON.parse(readFileSync(output, "utf8"));
  expect(spec.openapi).toBe("3.1.0");
  expect(spec.servers[0].url).toBe("https://cms.example.test");
  expect(spec.paths).toHaveProperty("/api/work");
  expect(spec.components.schemas).toHaveProperty("PublicWork");
  await page
    .getByLabel("CMS 網址", { exact: true })
    .fill("https://cms.example.test/admin");
  await page.getByRole("button", { name: "更新範例網址" }).click();
  await expect(page.getByRole("status")).toContainText("不含帳密、子路徑");
  await page.screenshot({
    path: testInfo.outputPath("api-document-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
  ).toBe(false);
  expect(remoteRequests).toEqual([]);
  expect(errors).toEqual([]);
});
