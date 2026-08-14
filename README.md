# Visiting Scholar Invitation Dashboard

一個部署於 GitHub Pages 的英文單頁看板。網站從公開 Google Sheets 分頁讀取最多四筆進行中邀約與成功／失敗封存紀錄；Google Form 及其題目也使用英文，僅開放指定帳號或群組填寫，Apps Script 負責權限、容量與資料同步。

## 系統結構

```text
指定教師 → 受限 Google Form → 私人回覆表／主表
                                  ↓ Apps Script
公開網站 ← 兩個公開 CSV 分頁 ← 獨立公開試算表
```

私人主表及填寫者電子信箱不會被網站讀取。公開試算表只包含看板需要顯示的欄位。

## 本機開發

需求：Node.js 22 或以上。

```bash
npm install
npm run dev
npm test
npm run build
```

預設為示範模式，會顯示兩筆進行中與兩筆封存資料。

## Google Workspace 一次性設定

### 1. 建立三個 Google 檔案

1. 建立英文 Google Form，名稱可設為 `Visiting Scholar Invitation Report`。
2. 建立私人試算表，作為表單回覆目的地與邀約主表。
3. 建立另一份公開試算表；不要把私人主表直接設為公開。

### 2. 設定 Google Form

開啟「收集電子郵件地址 → 已驗證」，不要啟用「限制為 1 次回覆」。將回覆者權限設為指定 Google 帳號或群組。

題目名稱與選項必須使用英文，且與下列文字完全相同：

- `Submission type`：單選，選項為 `Add an invitation`、`Report an outcome`，並依答案前往對應區段。
- 新增邀約區段：`Inviter name`、`Invitee name`、`Expected arrival date`、`Expected departure date`、`Flight origin`、`Flight destination`、`Cabin class`、`Estimated airfare (TWD)`、`Other estimated expenses (TWD)`。
- 結案區段：`Invitation ID`、`Invitation outcome`；結果選項只能是 `Successful` 或 `Unsuccessful`。

所有題目均設為必填；兩個金額題加入「數字 ≥ 0」驗證。將表單回覆連結到私人試算表。

### 3. 安裝 Apps Script

1. 從 Google Drive 建立獨立 Apps Script 專案。
2. 將 `apps-script/Code.gs` 與 `apps-script/appsscript.json` 的內容放入專案。
3. 在「專案設定 → 指令碼屬性」加入：
   - `FORM_ID`：Google Form 網址中的表單 ID。
   - `PRIVATE_SPREADSHEET_ID`：私人試算表 ID。
   - `PUBLIC_SPREADSHEET_ID`：公開試算表 ID。
   - `ADMIN_EMAIL`：接收異常與拒絕通知的管理者信箱。
4. 將 Apps Script 時區設為 `Asia/Taipei`。
5. 在編輯器手動執行一次 `setupProject()`，核准 Forms、Sheets 與寄信權限。

`setupProject()` 會建立主表、處理紀錄、公開分頁及表單提交觸發器。再次執行不會刪除既有邀約，但會重建唯一的 `onFormSubmit` 觸發器。

### 4. 發布公開資料分頁

公開試算表中會出現 `ACTIVE_PUBLIC` 與 `ARCHIVE_PUBLIC`。使用「檔案 → 共用 → 發布到網路」，分別將兩個分頁發布為 CSV。

發布網址通常可整理為：

```text
https://docs.google.com/spreadsheets/d/e/PUBLISHED_ID/pub?gid=SHEET_GID&single=true&output=csv
```

請確認以無痕視窗開啟兩個 CSV 網址時，只看得到公開欄位，且沒有 `inviter_email` 或 `source_response_id`。

### 5. 連結網站

編輯 `public/site-config.json`：

```json
{
  "organizationName": "Your Department Visiting Scholar Program",
  "activeCsvUrl": "ACTIVE_PUBLIC 的 CSV 網址",
  "archiveCsvUrl": "ARCHIVE_PUBLIC 的 CSV 網址",
  "googleFormUrl": "https://docs.google.com/forms/d/e/表單公開ID/viewform",
  "googleFormInvitationIdEntry": "邀約編號題目的 entry 數字",
  "demoMode": false
}
```

取得 `googleFormInvitationIdEntry`：在表單選單點「取得預先填入的連結」，於邀約編號填入測試值後產生網址；複製 `entry.123456789=測試值` 中的數字部分。

## GitHub Pages 部署

1. 建立公開 repository `visiting-scholar-dashboard`，將本專案推送到 `main`。
2. Repository 的 Settings → Pages → Source 選擇 **GitHub Actions**。
3. `Deploy GitHub Pages` workflow 會先執行測試與建置，再發布 `dist`。
4. 預設網址為 `https://你的帳號.github.io/visiting-scholar-dashboard/`。

若 GitHub 帳號不是 `xiaaaang1126`，請同步修改 `index.html` 的 `og:image` 與 `twitter:image` 網址。

## 驗收清單

- 連續新增四筆成功，第五筆收到未受理通知。
- 結案一筆後可再新增一筆。
- 非原邀請人、未知編號、重複結案均被拒絕。
- `expected_total_twd` 等於機票與其他支出合計。
- 公開 CSV 不含電子信箱或原始回覆 ID。
- 網站能顯示空資料、載入錯誤、四筆額滿與封存篩選狀態。
