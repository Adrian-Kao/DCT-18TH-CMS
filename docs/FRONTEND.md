# 獨立官網串接指南

前端維持 [fengyenchia/nccudct18th](https://github.com/fengyenchia/nccudct18th) 的畫面與路由。CMS 提供內容，不提供官網 HTML 或樣式。此次沒有修改該儲存庫。

## 讀取公開作品

前端伺服器環境新增 `CMS_API_URL=https://YOUR_CMS_DOMAIN`。以下為資料讀取範例，可放在前端的 `lib/cms.ts`；不含任何介面設計：

```ts
import "server-only";

const base = process.env.CMS_API_URL!;
async function read<T>(path: string): Promise<T | null> {
  const response = await fetch(new URL(path, base), { cache: "no-store" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`CMS API unavailable (${response.status})`);
  const result = await response.json();
  return result.data as T;
}

// Work 型別由 OpenAPI 產生，或依 Swagger PublicWork 定義。
export const getWorks = () => read<Work[]>("/api/v1/works?view=full");
export const getWork = (slug: string) =>
  read<Work>(`/api/v1/works/${encodeURIComponent(slug)}`);
```

`/works/[slug]/page.tsx` 改成讀取 `getWork(slug)`；404 呼叫 Next.js `notFound()`。503 應顯示暫時不可用，不要當作空作品或退回 `mockWorks`。移除固定五件作品與僅允許 build-time slug 的限制，避免發布新 slug 後必須重新部署。原 `/works/1` 等網址不變。

首頁卡片可讀 `GET /api/v1/works`（預設 summary）。側邊導覽改讀 `GET /api/v1/navigation`，回傳 `{data:[{id,slug,label,href}]}`。列表順序目前依 slug 排序，沒有另外提供首頁設計或展場座標設定。

## 與既有 mockWorks 的欄位對應

| 原欄位 / 顯示區域   | API                                        | 後臺來源                                   |
| ------------------- | ------------------------------------------ | ------------------------------------------ |
| slug / 固定作品網址 | `slug`、`frontendPath`                     | 建組時固定代稱                             |
| title               | `title`                                    | 中文作品名稱                               |
| image               | `image`，也可用完整 `hero`                 | 作品主視覺                                 |
| description         | `description`                              | Paragraph 區塊合併純文字；無段落時使用摘要 |
| galleryImages       | `galleryImages: string[]`                  | 所有 Gallery 區塊依序合併公開圖片          |
| 首頁列表圖片        | `cover.url`、`cover.alt`、`cover.position` | 獨立列表封面與裁切                         |
| 中英文、摘要與標籤  | `titleEn`、`summary`、`tags`               | 固定資料                                   |
| 團隊照片 / 分工     | `members`                                  | 團隊資料                                   |
| 外部連結            | `links`                                    | 連結名稱及網址                             |
| 完整排版            | `blocks`                                   | Puck 區塊類型、順序及設定                  |

原 `galleryImages: [string,string,string]` 請改為 `string[]`，圖片數量不固定。原 `WorkContent` 若仍只使用四個主要欄位，只會顯示這些內容；團隊、圖文區塊與裁切設定需前端自行接上才會呈現。`blocks` 的九種類型與所有 props 在 Swagger 的 PublicWork Schema 中列出。

圖片物件含 `url`、`alt`、`caption`、`position`、`width`、`assetId`；沒選圖片時 URL 為 null。`assetId` 只作識別，顯示請用公開 `url`，不要自行組合私人 Storage 路徑。若使用 `next/image`，前端需將該 Supabase 公開圖片 hostname 加入自己的 remotePatterns。

## 何時變動與快取

儲存、上傳、送審、核准都不改公開 API。只有管理員按發布，才將指定核准版本切成正式資料；之後的新草稿不會跟著公開。下架會讓列表與導覽移除，單件 API 回傳 404。帳號停用不會下架作品。

API 回應 `Cache-Control: no-store`。前端 Next.js 也應使用 `cache: "no-store"`，避免自己的資料 / 頁面快取顯示舊內容。已經開啟的訪客頁面仍需重新載入或由前端重新抓取；此版本沒有推播、自動刷新或跨專案 webhook。若要採用 ISR，前端團隊需另行實作受保護的 revalidation。

## 瀏覽器直接讀取

若官網從瀏覽器 fetch CMS，將官網 Origin 加入 CMS `FRONTEND_ORIGINS`。公開 API 不帶 Cookie 或金鑰：

```ts
const response = await fetch("https://YOUR_CMS_DOMAIN/api/v1/works", {
  credentials: "omit",
  cache: "no-store",
});
```

官網不應使用 `/api/admin/*`、`/api/work`、`/api/manage` 或私人素材 API。這些端點只供 CMS 同源登入操作。

Swagger 文件已獨立為 [api.html](../api.html)。下載這一個檔案後直接用瀏覽器開啟即可，JavaScript、CSS 與規格皆已內嵌，無須啟動 CMS 或連線 CDN。頁面保留後臺操作影響、欄位映射、完整請求 / 回應 Schema，並可下載 OpenAPI JSON。

「CMS 網址」欄位只更新文件範例及下載規格；獨立文件關閉 Try it out，不會送出 API 請求。可用 [openapi.json](openapi.json) 匯入開發工具測試公開 API。管理 API 的同源限制維持不變，不接受從離線文件或其他網站直接登入與修改資料。

CMS 已移除 `/api-docs`、`/api/openapi`，也不提供 `/api.html`。API 修改後，由 CMS 團隊執行 `npm run api:export` 重新產生並交付兩份文件。
