# 本機驗證紀錄

2026-12-26，Windows / Node.js 24.19.0。自動化測試使用隔離環境與本機模擬服務；雲端連線檢查另列於下方。

| 檢查                                   | 結果                       |
| -------------------------------------- | -------------------------- |
| TypeScript 嚴格型別檢查                | 通過                       |
| Next.js 正式建置（Webpack）            | 通過                       |
| Prettier 格式檢查                      | 通過                       |
| 內容、圖片、PostgreSQL、授權與同步 CLI | 57 項通過                  |
| Chromium 瀏覽器操作                    | 4 項通過                   |
| npm production dependency audit        | 查詢時為 0 vulnerabilities |

資料庫測試實際載入三份 migration 至 PGlite，驗證 Email 白名單、已確認信箱、授權到期、空名單拒絕、同步 RPC 權限，以及匿名 / 跨組隔離、直接寫入拒絕、版本衝突、送審角色、快照不變、圖片引用刪除保護、核准前禁止發布、同時發布互斥、圖片不齊禁止切版、失敗保留舊版、重試、下架使舊工作失效、停用資格即時生效、唯讀封存。

公開 API 測試確認 summary / full / navigation、404 / 422 / 503、CORS、舊前端欄位、公開資料不含 Email 與審核意見；Swagger Parser 驗證 OpenAPI 3.1，並檢查規格檔與即時文件共用同一來源。

圖片測試實際產生 PNG / JPEG / TIFF 輸入，再以專案的處理函式驗證 WebP 輸出、縮放、不放大小圖、拒絕格式不符與超大 / 大小不符檔案。

瀏覽器測試使用 production build，驗證根網址直接進 Email／密碼登入、原官網路由已移除、Swagger 載入 OpenAPI 3.1、未連線公開 API 回傳 503、CORS、未登入後臺導向、跨站 mutation 拒絕、私有頁快取及索引 header、基本資料與 Puck 區塊編輯、自動儲存、本機復原、同元件預覽、手機側欄與無水平溢出。

尚未執行：真實 Supabase migration / advisors、真實 Supabase Email／密碼登入、帳號建立與 Auth cookie、真實 Storage signed upload、雲端發布 / CDN、部署平台逾時恢復及備份還原。請依 SETUP.md 的連線後驗收清單在測試專案執行。原官網由獨立前端專案維護，本次未修改。

GitHub Actions workflow 已加入專案檔案，會在未來推送或 PR 時執行上述程式檢查；此次未推送或觸發遠端 CI。

本次新增登入與帳號測試：Email 正規化與完整比對、錯誤密碼拒絕、未授權帳號清除 session、同源限制、Auth 限流、白名單同步失敗拒絕登入、建立帳號僅限管理員且密碼不進 RPC 或回應。SQL 測試確認注入片段存為普通文字，惡意 UUID / 操作名稱不能執行 SQL 或擴大存取範圍。

Windows 同步 CLI 修正後，另新增 11 項實際子程序測試：成功、清空白名單、缺少 RPC、401 / 403、斷線、15 秒逾時、設定錯誤與 API 錯誤。確認程序傳回 0 / 1，沒有 `UV_HANDLE_CLOSING` 或未處理例外，且不輸出金鑰、Email 清單或遠端錯誤內文。此次重跑全部 57 項測試及 TypeScript；Next 建置與 4 項瀏覽器結果沿用前次驗證，CLI 修改未涉及頁面程式。

使用現有 `.env` 實際執行 `npm run access:sync`：已能連到 Supabase，正常以代碼 1 結束並回報找不到 `cms_sync_email_allowlist`，沒有原生崩潰。同步尚未成功；未套用雲端 migration。現有專案沒有已連結的 CLI 資料庫設定或可用的資料庫管理連線，請依 [SETUP](SETUP.md#1-套用資料庫更新) 在 Supabase SQL Editor 套用尚未執行的 migration，再重新同步。
