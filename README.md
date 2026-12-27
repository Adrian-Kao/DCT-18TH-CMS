# DCT 18TH CMS / Backend API

政大數位內容第十八屆畢業展的內容管理後臺與 API。管理員與各組使用 Email／密碼帳號登入，編輯作品、上傳圖片、送審及發布；獨立官網透過公開 API 取得正式內容。

官網由 [fengyenchia/nccudct18th](https://github.com/fengyenchia/nccudct18th) 維護。本專案的根網址直接進入管理頁，未登入時導向 `/admin/login`。作品網址 `/works/[slug]`、首頁動畫、3D 展場及全站設計由官網專案負責，CMS 內的預覽僅供編輯與審核。

## 功能與分工

| 部分              | 功能                                                        |
| ----------------- | ----------------------------------------------------------- |
| Next.js CMS       | Email／密碼登入、組別管理、作品欄位、素材庫、版本與審核     |
| Puck 編輯器       | 9 種內容區塊、拖曳排序、桌機 / 手機預覽、自動儲存與衝突保護 |
| Next.js API       | 驗證身分、檢查角色與組別、圖片處理、發布及公開資料查詢      |
| Supabase          | Auth、PostgreSQL、RLS、私人素材與公開圖片 Storage           |
| Swagger / OpenAPI | 獨立離線 API 文件、資料格式、後臺操作影響與前端欄位對照     |

作品歸屬組別，同組帳號共同編輯。草稿、送審快照與正式內容分開保存；官網只取得已發布版本。技術版本固定於 [package.json](package.json) 與 lockfile。

## 快速啟動

需要 Node.js 22.12+ 及 npm。Windows 建議使用 Node.js 24.20.0 或更新的 24.x LTS 修補版，避開舊版程序結束時的 libuv assertion 問題。

```powershell
npm ci
npm run dev
```

- 管理入口：<http://localhost:3000>
- 獨立 Swagger API 文件：[api.html](api.html)，直接用瀏覽器開啟，無須啟動 CMS。
- OpenAPI JSON：[docs/openapi.json](docs/openapi.json)，也能從 HTML 內下載。
- 後臺登入：<http://localhost:3000/admin/login>
- 離線示範（需設定 CMS_ENABLE_DEMO=true）：<http://localhost:3000/demo>

尚未連線時，登入停用，公開 API 回傳 503。此專案不提供另外的官網頁面。示範編輯器的變更儲存在目前瀏覽器；沒有假登入、假上傳、假發布。

Webpack 是此專案的開發與建置預設，可避免受限制 Windows 環境下 Turbopack 建立 junction 的權限問題。Puck 0.24.3 的 React peer range 包含 React 19；目前安裝版本通過 TypeScript 檢查及實際建置驗證。版本固定於 `package.json` 與 lockfile。

## 連接 Supabase 與登入

使用 [.env.example](.env.example) 建立 .env（已有設定時不要覆蓋）：

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
SUPABASE_SECRET_KEY=YOUR_SERVER_SECRET_KEY
NEXT_PUBLIC_SITE_URL=http://localhost:3000
CMS_ALLOWED_EMAILS=admin@example.com,member@example.com
FRONTEND_SITE_URL=http://localhost:3001
FRONTEND_ORIGINS=http://localhost:3001
CMS_READ_ONLY=false
CMS_ENABLE_DEMO=false
```

登入採用 Email 白名單＋Supabase 密碼驗證，不需要 Google Provider 或 OAuth Client ID / Secret。Email 去除頭尾空白、轉小寫後完整比對；空名單拒絕全部，不支援萬用字元或部分字串。密碼由 Supabase Auth 儲存與驗證，不填 .env。Secret Key 只放伺服器，官網讀取公開 API 不需要任何 Supabase 金鑰。

首次設定：

1. 新資料庫依序套用 [初始 migration](supabase/migrations/20261226055934_cms_initial.sql)、[第二版權限 migration](supabase/migrations/20261226065135_google_access_policy.sql)、[Email／密碼更新](supabase/migrations/20261226072722_email_password_access.sql)。前兩份已執行時只需第三份，既有作品與組別會保留。
2. Supabase Authentication → Providers 啟用 Email，關閉一般使用者自行註冊，帳號由管理員建立。
3. 在 Authentication → Users 建立第一位管理員的 Email／密碼並確認 Email，填妥 [bootstrap-admin.sql](docs/bootstrap-admin.sql) 的 Email 後執行。
4. 將管理員加入 .env 的 CMS_ALLOWED_EMAILS，執行 npm run access:sync，再重新啟動 CMS 並登入。
5. 後臺建立組別，將成員 Email 加入白名單後，在「帳號與組別」建立帳號與密碼並指派角色。既有帳號可直接指派，不需要先登入。

成員必須同時符合白名單、已確認 Email、啟用狀態及組別 / 管理員資格。修改名單後重啟所有 CMS 執行個體並同步。相容舊變數 CMS_ALLOWED_GOOGLE_EMAILS，新名稱優先；.env.local 若存在會覆蓋 .env。停用帳號不會自動下架作品。

既有 Google Auth 帳號需另外設定密碼，保留原 user ID；忘記密碼由管理員透過 Supabase Auth 管理功能處理。目前沒有自助註冊或重設密碼信介面。完整步驟見 [SETUP.md](docs/SETUP.md)。

## SQL injection 防護

- API 使用 Supabase 參數化篩選與 RPC；資料庫命令採固定 CASE 分支與型別參數，使用者輸入不拼成 SQL。
- Email、UUID、slug、action、角色與內容經 Zod 驗證；登入請求拒絕額外角色欄位。
- 後端與資料庫 RLS 同時檢查帳號、組別與操作權限。
- 測試覆蓋 SQL 片段、帶單引號文字、惡意 ID、假角色及跨組操作；合法文字仍能儲存，不以刪除單引號作為防護。

## Swagger 與前端連動

Swagger 已獨立為專案根目錄的 [api.html](api.html)，內含規格、Swagger JavaScript / CSS、後臺操作影響與欄位對照，可離線開啟或直接交給前端團隊。網站不再提供 `/api-docs`、`/api/openapi`，登入頁與側欄也沒有文件入口。HTML 放在根目錄而非 `public`，不會成為 CMS 的 `/api.html` 路由。

文件提供唯讀查閱，關閉 Try it out，不會執行登入或管理請求。「CMS 網址」只更新範例與下載規格；需測試 API 時，可將 [docs/openapi.json](docs/openapi.json) 匯入開發工具。公開 API 不需登入；管理 API 仍需 CMS 同源登入與授權，未放寬 CORS 或來源驗證。

修改契約後執行 `npm run api:export`，同時重新產生 `api.html` 與 `docs/openapi.json`；請求驗證與文件共用 Zod Schema。Swagger 靜態套件只用於產生文件，不再載入網站程式。

| 公開 API                    | 前端用途               |
| --------------------------- | ---------------------- |
| GET /api/v1/works           | 作品卡片，預設 summary |
| GET /api/v1/works?view=full | 完整作品列表           |
| GET /api/v1/works/{slug}    | 指定作品正式內容       |
| GET /api/v1/navigation      | 側邊導覽名稱與網址     |

| 後臺操作                     | 公開 API 的變化                   |
| ---------------------------- | --------------------------------- |
| 編輯、儲存、上傳、送審、核准 | 維持現有正式版本                  |
| 發布 / 發布歷史核准版本      | 更新作品列表、單件作品與導覽      |
| 下架                         | 列表與導覽移除；單件 API 回傳 404 |

原官網需把 mockWorks 改成 API 讀取。保留 slug、title、image、description、galleryImages 等相容欄位；galleryImages 改用動態長度 string[]，完整區塊、成員與裁切由前端套用自己的元件。API 與前端 fetch 使用 no-store 或自行更新快取，已開啟的頁面需重新抓取。欄位對照與程式範例見 [FRONTEND.md](docs/FRONTEND.md)。

## 已實作功能

- Email 白名單＋密碼登入、管理員建立帳號、登出、啟用與停用、角色與組別調整。
- 組員編輯、組長送審 / 撤回、管理員審核 / 退回 / 發布 / 下架；可重新發布歷史核准版本。
- Puck 三欄拖曳編輯、9 種內容區塊、Markdown 粗體 / 清單 / 連結、手機 / 桌機預覽。
- 作品中英文名稱、摘要、標籤、封面與主視覺的獨立裁切、成員照片 / 分工、外部連結。
- 1.3 秒停止輸入後自動儲存、手動儲存、離頁提醒、版本號衝突保護、本機復原副本與 JSON 匯出。
- 私人圖片庫、限定路徑 signed upload、實際圖片解碼驗證、10 MB 限制、40 MP 解碼上限、WebP 壓縮、15 分鐘預覽 URL。
- 每組 300 張 / 1 GB 額度；草稿或任何保留版本引用的素材禁止刪除。
- 不可由一般帳號改寫的版本快照、版本圖片引用、審核紀錄、稽核紀錄。
- 發布工作紀錄、重試、並行互斥、逾時恢復、下架使舊工作失效；圖片備齊後才交易切換公開內容。
- 公開 API 只讀 `published_works`，首頁、作品列表與側邊導覽共用資料，新增 slug 不用重新部署。
- 所有應用資料表啟用 RLS、私有頁面禁止公共快取與索引、伺服器 mutation 檢查 Origin。
- 唯讀封存開關與未完成上傳清理工具。

## 路由

| 路由                               | 用途                                |
| ---------------------------------- | ----------------------------------- |
| `/`                                | 直接進入管理頁；未登入時導向登入    |
| `/admin/login`                     | Email／密碼登入                     |
| `/admin`                           | 依角色顯示總覽                      |
| `/admin/work`                      | 本組作品；管理員可加 `?work=UUID`   |
| `/admin/assets`、`/admin/versions` | 素材庫與版本；支援相同 `?work=UUID` |
| `/admin/preview?version=UUID`      | 需登入與組別授權的指定版本快照      |
| `/admin/manage/works`              | 全站作品狀態                        |
| `/admin/manage/reviews`            | 審核、發布、下架與重試              |
| `/admin/manage/accounts`           | 建立組別、建立與指派帳號            |
| `/demo`                            | 本機示範編輯器                      |

## 檢查

```powershell
npm run typecheck
npm test
npm run build
npm run test:e2e
```

資料庫測試使用 **PGlite 的 PostgreSQL 引擎實際執行 migration**，建立 Auth / Storage 系統表的最小替身，再以 `anon`、`authenticated`、`service_role` 角色檢查 RLS 與交易。這不取代真實 Supabase Auth、Storage 及部署環境的整合驗收。

第一次執行瀏覽器測試需 `npx playwright install chromium`。測試會以本機示範驗證編輯、儲存、復原、預覽、手機排版與非登入導向，不需要雲端金鑰。

## 程式位置

| 位置                              | 用途                                     |
| --------------------------------- | ---------------------------------------- |
| `src/app/api/v1`                  | 給獨立官網使用的公開作品 API             |
| `src/app/admin/(cms)`             | 需要登入的後臺                           |
| `src/app/api`                     | 授權、驗證、圖片與管理 API               |
| `src/components/editor`           | Puck 配置、編輯器、固定資料表單          |
| `src/components/work-content.tsx` | 編輯器與審核用預覽元件                   |
| `src/lib/content.ts`              | schema v1、內容驗證與圖片引用            |
| `src/lib/publish.ts`              | 圖片準備、交易切換、快取更新             |
| `supabase/migrations`             | 完整結構、RLS 與 RPC                     |
| `scripts/cleanup.ts`              | 超過 24 小時未完成的私有上傳清理         |
| `tests`                           | 內容、PostgreSQL 授權 / 流程與瀏覽器測試 |

部署、驗收、備份及交接請參考 [SETUP](docs/SETUP.md)、[架構](docs/ARCHITECTURE.md)、[維護手冊](docs/OPERATIONS.md)。

Windows 若遇到 next-swc.win32-x64-msvc.node 被占用，先停止此專案 dev / start 再執行 npm ci。最近驗證紀錄見 [VERIFICATION.md](docs/VERIFICATION.md)。

若 `npm run access:sync` 出現 `UV_HANDLE_CLOSING` / `src\win\async.c`，請先更新 Node.js 至 24.20.0 或更新的 24.x LTS 修補版，關閉並重開終端機，以 `node -v` 確認版本。Node 官方已在 [24.20.0 收錄 Windows assertion 修正](https://nodejs.org/en/blog/release/v24.20.0)。此指令已改用 `node --import tsx`，同步失敗會顯示原因並以代碼 1 正常結束，不再直接拋出未處理錯誤；完成版本更新後重新執行即可。詳細錯誤對應見 [SETUP](docs/SETUP.md#同步白名單失敗時)。
