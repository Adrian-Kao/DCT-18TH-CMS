import { loginSchema } from "./email-policy";
import { z } from "zod";
import {
  assetCommandSchema,
  assetSchema,
  draftSchema,
  manageCommandSchema,
  publishResultSchema,
  workCommandSchema,
} from "./api-contract";
import { documentSchema } from "./content";
import {
  publicWorkSchema,
  publicWorkSummarySchema,
  navigationSchema,
  frontendEffects,
  fieldEffects,
} from "./public-contract";

const json = (schema: z.ZodType) => {
  const { $schema: _dialect, ...value } = z.toJSONSchema(schema, {
    target: "draft-2020-12",
    io: "input",
  });
  return value;
};
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const response = (description: string, schema: object) => ({
  description,
  content: { "application/json": { schema } },
});
const errors = Object.fromEntries(
  [
    [400, "流程或內容不完整"],
    [401, "尚未登入"],
    [403, "Email 白名單、角色、組別、Origin 或唯讀限制"],
    [404, "不存在、未發布或無存取權限"],
    [409, "草稿版本衝突；保留本機修改後手動合併"],
    [413, "請求大小超過限制"],
    [422, "欄位格式驗證失敗"],
    [500, "操作或發布工作失敗，可重試"],
    [503, "Supabase 尚未設定或服務暫時無法使用"],
  ].map(([status, description]) => [
    status,
    response(String(description), ref("Error")),
  ]),
);
const envelope = (schema: object) => ({
  type: "object",
  required: ["data"],
  properties: { data: schema },
});
const array = (schema: object) => ({ type: "array", items: schema });
const cookie = [{ cmsSession: [] }];
const uuidQuery = (name: string, required = true) => ({
  name,
  in: "query",
  required,
  schema: { type: "string", format: "uuid" },
});
const read = (summary: string, schema: object, parameters: object[] = []) => ({
  tags: ["CMS 查詢"],
  summary,
  security: cookie,
  parameters,
  responses: { "200": response("成功（僅授權資料）", schema), ...errors },
});
const write = (
  summary: string,
  schema: string,
  result: object,
  description: string,
) => ({
  tags: ["CMS 操作"],
  summary,
  description,
  security: cookie,
  requestBody: {
    required: true,
    content: { "application/json": { schema: ref(schema) } },
  },
  responses: { "200": response("成功", result), ...errors },
});
const version = z.object({
  id: z.uuid(),
  work_id: z.uuid(),
  version: z.number().int(),
  draft_revision: z.number().int(),
  document: documentSchema,
  created_at: z.string(),
  created_by: z.uuid(),
});
const review = z.object({
  id: z.uuid(),
  version_id: z.uuid(),
  status: z.enum(["pending", "approved", "rejected", "withdrawn"]),
  comment: z.string(),
  reviewed_at: z.string().nullable(),
  reviewer_id: z.uuid().nullable(),
});
const effectDescription = frontendEffects
  .map((e) => `- **${e.label}**：${e.effect}`)
  .join("\n");

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "DCT 18th CMS · 前端串接 API",
    version: "1.0.0",
    description: `本專案只提供 CMS 與 API，官網維持獨立設計。公開 API 無須登入；只讀 published_works，不提供草稿、Email 或審核意見。\n\n${effectDescription}\n\n公開回應使用 no-store。前端亦須停用 fetch / ISR 快取，或自行實作重新驗證；文件本身不會修改前端程式。\n\n**登入方式**：管理 API 只供 CMS 同源操作，需在 /admin/login 完成白名單 Email／密碼登入。寫入請求需同源 Origin；不接受任意 Bearer token，也不開放跨網域管理操作。獨立 api.html 提供離線查閱與 OpenAPI 下載，不執行登入或 API 請求。圖片與連結僅接受程式定義格式；連結須為 http、https 或 mailto。`,
  },
  servers: [
    {
      url: "http://localhost:3000",
      description: "本機 CMS 範例；串接時替換成正式 CMS 網址",
    },
  ],
  tags: [
    {
      name: "前端公開資料",
      description:
        "給獨立官網使用。GET /api/v1/works?view=full 的 data 與既有 mockWorks 主要欄位相容。",
    },
    { name: "CMS 查詢" },
    { name: "CMS 操作" },
  ],
  "x-cms-effects": frontendEffects,
  "x-field-mapping": fieldEffects,
  paths: {
    "/api/auth/login": {
      post: {
        tags: ["CMS 操作"],
        summary: "Email／密碼登入",
        description:
          "由伺服器做完整 Email 白名單比對，再呼叫 Supabase Auth 驗證密碼。須同源 Origin；成功設定 Session Cookie。帳號需已啟用且具組別或管理員資格。",
        security: [],
        requestBody: {
          required: true,
          content: { "application/json": { schema: ref("LoginRequest") } },
        },
        responses: {
          "200": response("登入成功", {
            type: "object",
            required: ["ok", "redirectTo"],
            properties: {
              ok: { const: true },
              redirectTo: { const: "/admin" },
            },
          }),
          ...errors,
          "429": response("嘗試過於頻繁", ref("Error")),
        },
      },
    },
    "/api/v1/works": {
      get: {
        tags: ["前端公開資料"],
        operationId: "listPublishedWorks",
        summary: "已發布作品列表 / 首頁作品入口",
        security: [],
        parameters: [
          {
            name: "view",
            in: "query",
            schema: {
              type: "string",
              enum: ["summary", "full"],
              default: "summary",
            },
            description: "summary 適用卡片；full 包含內容與既有 mockWorks 欄位",
          },
        ],
        responses: {
          "200": response("已發布列表；尚無作品時 data 為空陣列", {
            type: "object",
            required: ["data", "meta"],
            properties: {
              data: array({
                anyOf: [ref("PublicWorkSummary"), ref("PublicWork")],
              }),
              meta: {
                type: "object",
                required: ["total", "apiVersion"],
                properties: {
                  total: { type: "integer" },
                  apiVersion: { const: "1", type: "string" },
                },
              },
            },
          }),
          "403": errors[403],
          "422": errors[422],
          "503": errors[503],
        },
      },
    },
    "/api/v1/works/{slug}": {
      get: {
        tags: ["前端公開資料"],
        operationId: "getPublishedWork",
        summary: "作品頁內容 / 主視覺 / 區塊 / 團隊",
        security: [],
        parameters: [
          {
            name: "slug",
            in: "path",
            required: true,
            schema: {
              type: "string",
              pattern: "^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$",
            },
            example: "1",
          },
        ],
        responses: {
          "200": response("目前正式版本", envelope(ref("PublicWork"))),
          "404": errors[404],
          "403": errors[403],
          "422": errors[422],
          "503": errors[503],
        },
      },
    },
    "/api/v1/navigation": {
      get: {
        tags: ["前端公開資料"],
        operationId: "getWorkNavigation",
        summary: "作品側邊導覽 / 作品名稱與固定網址",
        security: [],
        responses: {
          "200": response(
            "依 slug 排序的已發布導覽",
            envelope(array(ref("NavigationItem"))),
          ),
          "403": errors[403],
          "503": errors[503],
        },
      },
    },
    "/api/admin/session": {
      get: read(
        "目前帳號與組別資格",
        envelope({
          type: "object",
          required: ["id", "email", "displayName", "admin", "memberships"],
          properties: {
            id: { type: "string", format: "uuid" },
            email: { type: "string" },
            displayName: { type: "string" },
            admin: { type: "boolean" },
            memberships: array({ type: "object" }),
          },
        }),
      ),
    },
    "/api/admin/works": {
      get: read(
        "可管理的作品（RLS 限制本組或管理員）",
        envelope(
          array({
            type: "object",
            properties: {
              id: { type: "string", format: "uuid" },
              group_id: { type: "string", format: "uuid" },
              slug: { type: "string" },
              publication_status: {
                enum: ["unpublished", "published", "unlisted"],
              },
              groups: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  code: { type: "string" },
                },
              },
            },
          }),
        ),
      ),
    },
    "/api/admin/draft": {
      get: read("本組草稿與衝突檢查 revision", envelope(ref("Draft")), [
        uuidQuery("workId"),
      ]),
    },
    "/api/admin/versions": {
      get: read(
        "不可變版本與審核紀錄（不公開）",
        envelope(array(ref("VersionWithReviews"))),
        [uuidQuery("workId")],
      ),
    },
    "/api/work": {
      post: write(
        "儲存 / 送審 / 撤回 / 審核 / 發布 / 下架",
        "WorkCommand",
        {
          anyOf: [
            ref("Draft"),
            ref("Version"),
            ref("PublishResult"),
            { type: "object" },
          ],
        },
        `${effectDescription}\n\nsave、submit 必須傳入目前 revision。組長可 submit、withdraw；管理員可 review、publish、unpublish。發布使用 versionId 的快照，與後續草稿分開。還原舊版請發布仍核准的歷史 versionId。`,
      ),
    },
    "/api/assets": {
      get: read(
        "私人素材庫與短效預覽網址",
        {
          type: "object",
          required: ["assets", "imageMap"],
          properties: {
            assets: array(ref("Asset")),
            imageMap: {
              type: "object",
              additionalProperties: { type: "string" },
            },
          },
        },
        [uuidQuery("groupId", false)],
      ),
      post: write(
        "預約上傳 / 驗證完成 / 刪除未引用素材",
        "AssetCommand",
        {
          anyOf: [
            {
              type: "object",
              required: ["asset", "token"],
              properties: { asset: ref("Asset"), token: { type: "string" } },
            },
            {
              type: "object",
              required: ["ok"],
              properties: { ok: { type: "boolean" } },
            },
          ],
        },
        "reserve 取得 asset.path 與 token 後，使用 Supabase SDK storage.from('private-assets').uploadToSignedUrl(path, token, file) 上傳，再呼叫 complete。只接受 JPEG、PNG、WebP，單張 10 MB；伺服器檢查實際內容與尺寸。私人預覽 URL 15 分鐘到期。上傳不影響公開 API。被草稿或版本引用的素材不可刪除。",
      ),
    },
    "/api/manage": {
      post: write(
        "建立組別 / 建立或指派 Email 帳號 / 停用資格",
        "ManageCommand",
        { type: "object" },
        "僅管理員。create 建立 Email／密碼帳號（至少 12 字元）並指派；assign 要求帳號已建立、Email 已確認且在伺服器白名單。account 的 groupId 空字串代表撤銷組別。這些操作不改變已發布內容；需要移除官網作品時另行 unpublish。",
      ),
    },
  },
  components: {
    securitySchemes: {
      cmsSession: {
        type: "apiKey",
        in: "cookie",
        name: "sb-<project-ref>-auth-token",
        description:
          "由 Supabase SSR 管理的登入 Cookie，名稱依專案且可能分塊。管理 API 由 CMS 的同源登入工作階段呼叫；獨立 api.html 不收集 Cookie 或執行管理操作。",
      },
    },
    schemas: {
      LoginRequest: json(loginSchema),
      Error: json(z.object({ error: z.string() })),
      PublicWork: json(publicWorkSchema),
      PublicWorkSummary: json(publicWorkSummarySchema),
      NavigationItem: json(navigationSchema),
      WorkCommand: json(workCommandSchema),
      AssetCommand: json(assetCommandSchema),
      ManageCommand: json(manageCommandSchema),
      Asset: json(assetSchema),
      Draft: json(draftSchema),
      Version: json(version),
      VersionWithReviews: json(version.extend({ reviews: z.array(review) })),
      PublishResult: json(publishResultSchema),
    },
  },
};
