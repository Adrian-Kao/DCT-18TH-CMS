# 架構與資料生命週期

```mermaid
flowchart TD
  U[組員 / 組長 / 管理員] --> A[Supabase Email / Password Auth + .env 白名單]
  U --> E[Next.js CMS / Puck]
  E --> R[Next.js API / schema 驗證]
  R --> D[使用者身分 RPC / 組別授權 / 交易]
  D --> G[草稿 + 不可變版本 + 審核]
  R --> S[私有 Storage / 圖片解碼及壓縮]
  R --> P[管理員發布工作 / 租約及重試]
  P --> S
  P --> I[公開版本圖片]
  P --> T[原子切換 published_works]
  V[官網訪客] --> W[獨立官網 / 公開 API]
  W --> API[GET /api/v1/works 與 navigation]
  API --> T
  W --> I
```

## 身分與授權

Supabase Auth 驗證 Email 與密碼，Supabase Auth 管理 session。伺服器每次以 `auth.getUser()` 驗證登入者，讀取當下的 `profiles.active`、`platform_roles`、`group_members`，不從可被使用者修改的 metadata 判斷權限。`proxy.ts` 更新 SSR cookies，頁面與 API 仍各自驗證權限。

正常讀取使用使用者 client 並套用 RLS。所有應用表對 authenticated 都只有 SELECT grant；修改透過 `cms_command`。此 public function 是 security invoker，呼叫不公開 schema 的 security definer 交易函式。Definer 是為了原子工作流程與不可由客戶端直接寫表的邊界而使用，每條命令均重新檢查有效帳號、組別與角色，並固定 `search_path=''`。匿名角色沒有 EXECUTE，`private` 不加入 Data API exposed schemas。

只有必要的 Auth 帳號查詢、白名單同步、Storage 授權 / 處理以及公開資料原子切換使用 server-only secret。`cms_service` 只授權 service_role；圖片完成與發布切換會再次查詢操作者仍有效的組別 / 管理員資格。

## 作品資料

`works` 保存 group ownership 與固定 slug。一個組別可對應多件作品；第一版 UI 建組時建立一件。帳號僅可有一個有效組別（partial unique index），可有多筆歷史資格。

`work_drafts.document` 為 `{schema_version:1, meta, content:{root,content:[...]}}`。Zod 檢查白名單區塊與欄位。文字使用不接受原始 HTML 的 Markdown 呈現，不開放自訂腳本、HTML 或任意定位。

`work_drafts.revision` 為 optimistic concurrency token。儲存先鎖作品與草稿，只有 revision 相同才更新；衝突回傳 409，前端停止自動重試，不覆蓋伺服器或本機修改。

送審會鎖定草稿、檢查必填欄位 / 素材歸屬、建立 `work_versions` 快照、建立 `version_assets` 引用與 pending review。同一作品只能有一個 pending review。送審後草稿仍可修改，版本不變。審核只由 pending 轉為 approved / rejected / withdrawn；approved 不能再由組長撤回。

公開 projection 只有 slug、版本 ID、已核准 document、公開圖片 map 與發布時間。不包含使用者 Email、群組角色、審核意見及私有檔案位置。訪客對其他表沒有 SELECT 權限。

## 發布一致性

1. 管理員指定已核准版本，取得 work row lock。
2. 建立 processing job；partial unique index 保證一作品只能一個有效處理工作。租約為 10 分鐘；逾時的嘗試失效，重試產生新的 token。
3. 讀取該版本引用的 ready 圖片，複製已清理 metadata / 壓縮的 WebP 至版本固定路徑。重試的內容與路徑保持一致。
4. 全部準備完成後，service RPC 重查 job 狀態、token、作品 publish_epoch、管理員資格與版本審核狀態。單一資料庫交易切換公開 projection、作品狀態與 job 狀態。
5. job 變成 cache_pending；完成 cache invalidation 後變成 complete。快取步驟失敗可再次對同一版本執行發布以補做更新。
6. 下架移除 projection、遞增 publish_epoch 並使進行中的 job 失效。逾時或下架前的請求無法稍後把作品重新公開。

圖片與資料庫不在同一交易；在步驟 4 前任何失敗不修改舊公開版本。先前準備出的公開圖片可能成為未引用檔案，不能因為一次失敗就盲目刪除，以免影響並行重試。公開檔案清理由維運人工確認版本及 job 後執行。

公開 API 不快取資料，回應 no-store；發布後只重新驗證 CMS 管理頁快取。前端為另一個專案，需要自行讀取 API 並處理自己的快取，不會因 CMS 的 revalidatePath 自動更新。CDN、瀏覽器與搜尋引擎的外部副本另有自己的生命週期。

## 圖片一致性

每次上傳先在 DB 鎖組別、檢查張數與位元組額度、保留唯一 original 路徑。瀏覽器持限定該路徑的 Storage upload token 上傳（不允許覆寫）。應用不手動產生 Storage JWT，token 有效期由 Supabase Storage SDK 決定。

完成上傳後，Node.js 下載原檔檢查實際大小，以 sharp 解碼 JPEG / PNG / WebP，拒絕動畫、多頁、40 MP 以上及損壞檔案。旋轉並縮放到最長邊 2400、轉成 WebP，預設移除 EXIF。只有處理成功的 ready 素材可被草稿引用。

儲存 / 送審時對引用素材取得 shared locks；刪除時對素材取得 exclusive lock 並檢查草稿及版本引用，避免同時引用 / 刪除產生競態。保留版本不自動刪除，因此歷史版本圖片會一直受保護。

## Email 帳號邊界

伺服器只接受 .env 的完整 Email 清單，檢查 Supabase getUser 回傳的已確認 Email 與白名單完整相符。白名單同步到 private.email_allowlist；RLS 與 RPC 查驗同一限制，不能透過直接呼叫 Supabase 繞過。清單同步 RPC 只有 service_role 可執行，DB 授權租期 10 分鐘，活躍的 CMS 請求每分鐘續期。過期時私人操作拒絕；公開 projection 不受影響。角色與組別仍取自資料庫，並非看到 Email 就直接授予管理員。

## 接回既有官網

原 frontend 保留自己的首頁、3D、導覽及 WorkContent。CMS 只有管理頁與 /api/v1 公開資料。完整串接步驟與原 mockWorks 相容欄位見 [FRONTEND.md](FRONTEND.md)。只保留編輯器內的示意預覽元件，並不把它當成官網版型。

Swagger 獨立為根目錄的 api.html，透過內嵌資源與 OpenAPI 3.1 規格離線呈現，不從 CMS 載入文件。原 /api-docs 與 /api/openapi 路由及站內入口已移除；公開與管理 API 保留。

寫入請求 Schema 與 handler 共用 src/lib/api-contract.ts；公開 DTO、操作影響與欄位映射由 src/lib/public-contract.ts 定義。npm run api:export 同時產生 api.html 與 docs/openapi.json，測試驗證兩份文件的規格與程式一致。swagger-ui-dist 僅為開發依賴；內嵌時保留授權資訊。文件關閉 API 執行與外部驗證服務，不攜帶登入 Cookie，亦不載入環境變數。
