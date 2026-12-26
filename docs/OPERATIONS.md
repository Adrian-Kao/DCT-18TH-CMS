# 維護與交接

## 日常流程

組員編輯、上傳與儲存 → 組長送審 → 管理員在「審核與發布」預覽固定版本 → 核准 → 發布。核准與發布為兩個按鈕；只核准不會自動改變官網。

退回需要意見，組員修改後重新送審會產生新版本。還原使用歷史 approved 版本的發布按鈕；不覆蓋正在編輯的草稿。下架移除正式 projection；公開圖片的舊網址及外部快取不保證立即消失。

## 編輯衝突

舊 revision 儲存會收到 409。編輯器保留本機內容並停止自動儲存。先「匯出我的草稿」，重新載入最新版，再選擇是否恢復本機副本並手動合併。恢復副本不會略過 revision 檢查。

本機副本保存在同一裝置的 localStorage；離開共用電腦前，應儲存並登出。私人資料不會因本機復原自動同步到別台電腦。

## 故障與重試

- 圖片上傳失敗：重新選擇檔案。上一個未完成 upload reservation 由清理工具處理，不會變成可選素材。
- 發布失敗：查看 publish_jobs 的 error。圖片處理完成前官網仍使用舊版；回到同一版本點「發布 / 重試」。
- processing 超過 10 分鐘：可重試；原 token 已失效，晚到的舊請求不能覆蓋新資料。
- cache_pending：重新發布同一版本，補做 CMS 管理頁 cache invalidation（不會通知獨立前端），不重建正式版本。
- Email／密碼登入失敗：檢查 Email Provider、帳號密碼、Email 確認狀態、白名單同步及第三份 migration；帳號需已有組別或管理員資格。
- 停用 / 撤銷資格：資料存取重新查 DB，舊 session 不能繼續讀寫。已發出的短效圖片 URL 可能有效到 15 分鐘到期。

Next.js API 會記錄未預期錯誤，但不記錄金鑰、Cookie 或完整作品內容。Supabase Auth / Storage 日誌及網站平台的伺服器日誌需自行設定保留期與通知。外部監控 / 告警供應商尚未配置。

## 清理未完成的私有上傳

```powershell
# 先列出超過 24 小時、未被使用的未完成檔案。
npm run cleanup

# 確認後執行。
npm run cleanup -- --apply
```

可在受信任的每日排程執行同一命令，環境中提供 server-only key。此排程尚未自動部署。工具不刪除 ready 素材、保留版本或公開圖片。直接操作 Storage 前務必查 `version_assets`、`published_works` 與進行中的 `publish_jobs`。

## 備份與還原

1. 依 Supabase 方案設定資料庫備份 / PITR，並定期匯出 schema 與資料。先使用當前 CLI 的 `db dump --help` 確認備份參數。
2. **資料庫備份不等於圖片備份。** 另行以受信任工具備份 private-assets / published-assets 的實際 object 與路徑，保存校驗清單。
3. 備份 Auth 使用者與應用資料的對應關係，勿只備份公開作品。
4. 在獨立還原專案先還原資料庫與 buckets，再按原路徑還原圖片。若 Supabase project URL 改變，需重新發布核准版本或以維運 migration 改寫 image_map 的公開主機名稱。
5. 以兩個測試組驗證登入、RLS、圖片、版本、發布與固定 slug，再切換網站連線。
6. 記錄最後一次成功的還原演練時間；目前尚未在使用者 Supabase 專案執行還原演練。

## 畢展後唯讀封存

在 SQL Editor 執行：

```sql
update public.site_settings set read_only = true where id = true;
```

並將網站 `CMS_READ_ONLY=true` 後重新部署環境變數。資料庫開關阻止直接 RPC 修改，網站開關提供較清楚的提示。官網與已授權私人頁仍可讀取，Email／密碼登入保持可用。解除封存需同時恢復兩個開關。

## 交接資料

- GitHub 與網站部署平台所有權、正式網域 / DNS、Supabase 專案所有權。
- Supabase Auth 帳號管理與密碼重設流程，以及 .env Email 白名單。
- 管理員帳號列表與恢復程序，替換 server keys 的步驟。
- migration、備份位置、圖片備份與實際還原紀錄。
- 排程、發布 job 錯誤紀錄、外部監控與保留政策。
- 原官網動畫 / 3D 資產的原始專案與授權。

金鑰透過部署平台 secrets 或本機 `.env` 管理，不寫入文件或 Git。
