import { test, expect } from "@playwright/test";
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

test("Swagger loads the real contract and public API reports missing configuration", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/api-docs");
  await expect(page.locator(".swagger-ui")).toBeVisible();
  await expect(
    page.locator(".swagger-ui").getByText("/api/v1/works", { exact: true }),
  ).toBeVisible();
  const spec = await request.get("/api/openapi");
  expect((await spec.json()).openapi).toBe("3.1.0");
  const res = await request.get("/api/v1/works", {
    headers: { Origin: "http://localhost:3001" },
  });
  expect(res.status()).toBe(503);
  expect(res.headers()["access-control-allow-origin"]).toBe(
    "http://localhost:3001",
  );
  expect(await res.json()).toHaveProperty("error");
  expect(errors).toEqual([]);
});
