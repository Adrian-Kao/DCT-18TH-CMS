# Supabase / Email 密碼登入設定

目前登入方式為 **Email 白名單＋Supabase 密碼驗證**。不需要 Google Provider、Google Cloud OAuth 憑證或 Google callback。

## 需要準備的資料

| 資料                                       | 設定位置                                |
| ------------------------------------------ | --------------------------------------- |
| Supabase Project URL                       | `NEXT_PUBLIC_SUPABASE_URL`              |
| Publishable Key（相容 legacy anon key）    | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`  |
| Secret Key（相容 legacy service_role key） | 只填伺服器 `SUPABASE_SECRET_KEY`        |
| 可操作後臺的完整 Email 清單                | `CMS_ALLOWED_EMAILS`                    |
| 第一位管理員的 Email 與登入密碼            | 在 Supabase Auth 建立；密碼不填 `.env`  |
| CMS 網址                                   | `NEXT_PUBLIC_SITE_URL` 與 Auth Site URL |
| 官網網址 / 瀏覽器 Origin                   | `FRONTEND_SITE_URL`、`FRONTEND_ORIGINS` |

Secret Key 直接填本機 `.env`，不要放到官網前端或 Git。Email 可使用 Gmail 或其他信箱；輸入信箱字串不等於已驗證身分，仍須通過 Supabase 密碼驗證。

## 1. 套用資料庫更新

全新專案依序執行：

1. [初始 CMS 資料庫](../supabase/migrations/20261226055934_cms_initial.sql)
2. [原 Google 權限版本](../supabase/migrations/20261226065135_google_access_policy.sql)
3. [Email／密碼權限更新](../supabase/migrations/20261226072722_email_password_access.sql)

**如果前兩份已執行，只需要執行第三份，不要重跑初始建表 SQL。** 第二份保留作為 migration 歷史；第三份會移除 Google identity 要求、遷移白名單並保留帳號、組別及作品。更新時停止舊版 CMS，套用 SQL 後重新同步白名單，再啟動新版，避免舊程式續用舊 RPC。

資料表與 Storage buckets 由 migration 建立。`private` schema 不可加入 Data API exposed schemas。應用資料表啟用 RLS，修改透過使用者身分的受限 `cms_command`，伺服器必要操作經 `cms_service`。

使用 CLI 時，先查看 `npx supabase --help`、`npx supabase link --help` 與 `npx supabase db push --help` 再連接指定測試專案。尚未在你的雲端資料庫套用此次更新或執行 advisors。

## 2. 啟用 Email 登入

在連線到的同一個 Supabase 專案設定：

1. Authentication → Sign In / Providers（或 Providers）→ **Email**，啟用 Email 登入並儲存。
2. 關閉一般使用者自行註冊，帳號由管理員建立。這個開關與 Email Provider 是否啟用是不同設定。
3. 保留 Email 確認及變更信箱的驗證；由管理員建立的帳號可標記已確認。
4. Auth Site URL 與 CMS `.env` 的 `NEXT_PUBLIC_SITE_URL` 一致，例如 `http://localhost:3000`。

Google Provider 可以保持關閉。程式已不呼叫 Google OAuth，舊 `/auth/callback` 會導回密碼登入。登入實作使用 [Supabase signInWithPassword](https://supabase.com/docs/reference/javascript/auth-signinwithpassword)，密碼儲存與驗證由 Supabase Auth 處理。

## 3. 第一位管理員

1. 填寫 `.env`，把管理員 Email 加入 `CMS_ALLOWED_EMAILS`。
2. 在 Supabase Dashboard → Authentication → Users → Add user / Create user，建立該 Email 與密碼，確認 Email 狀態。建議密碼至少 12 個字元。
3. 將 [bootstrap-admin.sql](bootstrap-admin.sql) 的 Email 換成上述帳號，在 SQL Editor 執行。
4. 執行 `npm run access:sync`，再執行 `npm run dev`。
5. 開啟 `/admin/login`，以 Email 與密碼登入。

若已有 Google 建立的 Auth 帳號，保留原 user ID 與組別，替該帳號設定密碼即可；不要刪除重建。可以由受信任管理端使用 Supabase Auth 管理功能設定，或設定寄信服務後走 Supabase 密碼重設流程。本 CMS 目前沒有自助寄送重設密碼信的介面。

### 同步白名單失敗時

`npm run access:sync` 成功才會顯示已同步數量，失敗會傳回結束代碼 1；不會輸出金鑰或 Email 清單。單次連線最多等待 15 秒。

| 訊息                                    | 處理方式                                                                                                                                                                    |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 找不到 `cms_sync_email_allowlist`       | 依第 1 節套用尚未執行的 migration，包含 `20261226072722_email_password_access.sql`。                                                                                        |
| Supabase 拒絕存取                       | 確認 URL 與 Secret / service_role key 來自同一個專案，不能使用 Publishable / anon key；檢查 migration 是否完成。                                                            |
| 無法連線 / 連線逾時                     | 確認 Project URL、DNS、網路、防火牆及 Supabase 專案是否暫停。                                                                                                               |
| `UV_HANDLE_CLOSING` / `src\win\async.c` | 這是 Node 的原生層錯誤。Windows 使用 Node 24 時，升級至 [24.20.0 或更新的 24.x LTS 修補版](https://nodejs.org/en/blog/release/v24.20.0)，重開終端機確認 `node -v`，再重試。 |

CLI 採用 `node --import tsx`，錯誤以 `process.exitCode` 回報並等待程序正常結束，避免未處理例外或強制結束蓋住真正的同步錯誤。更新 Node 只能處理執行環境問題；缺少 migration 或金鑰設定仍須按訊息修正。

## 4. 建立與指派組員

1. 在 `.env` 加入成員 Email，重啟 / 部署所有 CMS 執行個體，執行 `npm run access:sync`。
2. 管理員登入後於「帳號與組別」建立組別與作品。
3. 選「建立新帳號與密碼」，填 Email、初始密碼、顯示名稱、組別與角色。CMS 建立帳號的密碼至少 12、最多 128 字元，且須符合 Supabase 額外密碼政策。
4. 若帳號已存在，選「指派既有帳號」。不需要讓成員先登入。

管理員建立帳號使用受限的伺服器管理操作，不把密碼寫到作品資料表、稽核日誌、`.env` 或 API 回應。建立成功但組別指派失敗時，畫面會提示改用「指派既有帳號」，此時帳號尚無作品操作權限。帳號密碼與驗證細節見 [Supabase Password-based Auth](https://supabase.com/docs/guides/auth/passwords)。

## 5. 白名單與 SQL injection 防護

`CMS_ALLOWED_EMAILS` 使用完整 Email，逗號分隔；先 trim、轉小寫，再完整比對。空名單拒絕全部帳號，不接受萬用字元或部分字串比對。相容舊的 `CMS_ALLOWED_GOOGLE_EMAILS` 設定，但新名稱優先，建議改用新名稱。

授權同時要求 Supabase 已驗證登入者、已確認 Email、白名單、帳號啟用及組別 / 管理員資格。RLS 使用 Auth 的 user ID 與資料庫 Email，不信任前端傳入的角色或可編輯 metadata。

SQL 防護以參數化資料操作為主：

- API 使用 Supabase `.eq()`、`.rpc()` 傳遞值；不把輸入拼接成 SQL。
- PostgreSQL 命令採固定 `CASE` 分支、型別參數與 JSONB 值，沒有執行使用者 SQL 的路徑。
- Email、UUID、slug、action、角色與內容由 Zod 檢查格式及長度。
- 使用者不能直接改寫權限、版本或正式內容；資料庫再次檢查角色與組別。
- SQL 片段、單引號及一般文字以資料處理；防護不依賴刪除字元或封鎖 SQL 關鍵字。

白名單由 server-only RPC 同步至私人資料表。資料庫資格租期 10 分鐘，活躍 CMS 請求每分鐘續期；過期時拒絕私人存取，公開 API 不受影響。移出名單不會自動下架作品；先前已核發的短效圖片網址及上傳 token 仍可能有效至到期。

## 6. 前端與正式部署

CMS 部署於支援 Next.js Node 伺服器的環境。設定 `.env.example` 中的變數，`CMS_ENABLE_DEMO=false`。網站使用 HTTPS；公開 API 供獨立官網取用，前端不持有伺服器金鑰。

`FRONTEND_ORIGINS` 是精確 Origin 清單，如 `https://exhibition.example,http://localhost:3001`，不可含子路徑。只有公開讀取 API 支援跨來源，登入與管理寫入要求同源 Origin。

Swagger 是獨立的 [api.html](../api.html)，可用瀏覽器離線開啟，不隨 CMS 路由提供。完整前端資料欄位及快取方式見 [FRONTEND.md](FRONTEND.md)。帳號、登入方式的修改不影響公開作品 API。

## 連線後驗收

- 正確 Email／密碼可以登入；錯誤密碼、非白名單、停用或未指派帳號拒絕。
- 管理員建立帳號、指派組別，成員讀寫只限本組。
- 真實圖片上傳、私人預覽、草稿衝突、送審、發布、下架與重試。
- 前端只取得已發布資料，並正確處理 404 / 503。
- Supabase advisors、雲端逾時、資料庫與圖片備份還原演練。

本機自動測試使用模擬 Auth 與真實 PostgreSQL 相容的 PGlite；無法代替實際雲端 Auth、Storage 與部署驗收。
