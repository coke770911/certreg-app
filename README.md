# 證照報名系統 (certreg-app)

> 目前版本：`1.0.3`（每次 push 前以 `npm run version:bump` 遞增，規則見下方「版本號」）

將舊有 PHP 證照報名系統（`D:\project\lrs`，CodeIgniter 3）重構為 Node.js + Vue 3 架構。

## 技術架構

| 層級 | 技術 |
| --- | --- |
| 後端 | Node.js、Express 5 |
| ORM | Sequelize 6 + tedious（SQL Server） |
| 前端 | Vue 3、Vite、Tailwind CSS 4、Vue Router |
| 資料庫 | 正式：SQL Server 2014（上線中）／測試：SQL Server |

**單一通訊埠**：前端一律編譯為靜態檔案輸出至 `backend/public`，由後端 Express 同時提供網站與 API，只需開啟 `.env` 的 `PORT`，不另外啟動前端伺服器，也不需要 CORS 設定。

## 目錄結構

```
certreg-app/
├─ package.json            根目錄指令（安裝、編譯、啟動）
├─ ecosystem.config.js     PM2 常駐執行設定（正式機用）
├─ scripts/bump-version.js 版本號遞增（每次 push 前執行）
├─ scripts/deploy.ps1      部署到正式機並備份程式碼（在開發機執行）
├─ docs/                   管理者操作說明 (PDF，給承辦人員)
├─ frontend/               Vue 3 原始碼（只負責編譯）
│  ├─ vite.config.js       編譯輸出至 ../backend/public
│  └─ src/
│     ├─ views/            頁面（admin/ 為管理端）
│     ├─ router.js         前端路由（history 模式）
│     └─ api.js            API 呼叫（相對路徑 /api）
└─ backend/
   ├─ .env                 環境變數（不提交版控）
   ├─ .env.example         環境變數範本
   ├─ public/              前端編譯產物（自動產生，不提交版控）
   ├─ data/                系統日誌與權限設定（執行時產生，不提交版控）
   ├─ database/            測試資料庫結構、正式庫待執行的 SQL、資料庫描述文件 (DATABASE.md)
   ├─ docs/                舊系統資料表結構盤點結果 (不提交版控)
   ├─ scripts/             連線驗證、結構盤點、測試資料庫建置等工具腳本
   ├─ test/                自動化測試
   └─ src/
      ├─ server.js         啟動入口
      ├─ app.js            Express 主體（API、靜態檔、SPA fallback）
      ├─ config/database.js  資料庫設定與正式環境鎖定
      ├─ config/auth.js    登入驗證設定
      ├─ config/port.js    服務通訊埠 (以 .env 的 PORT 為準)
      ├─ config/storage.js 本機資料目錄（DATA_DIR）
      ├─ middleware/       登入狀態、登入失敗次數限制、安全標頭
      ├─ models/           Sequelize 模型（對應舊資料表）
      ├─ services/         商業邏輯與查詢
      └─ routes/           API 路由（掛載於 /api）
```

## 環境需求

- Node.js 18.17 以上（開發環境使用 Node.js 24）
- 可連線的 SQL Server（測試資料庫）

## 快速開始

1. 安裝套件：

   ```bash
   npm run setup
   ```

2. 複製 `backend/.env.example` 為 `backend/.env`，填入資料庫連線資訊與 `JWT_SECRET`。

3. 驗證資料庫連線：

   ```bash
   npm --prefix backend run db:check
   ```

4. 編譯前端並啟動：

   ```bash
   npm run deploy
   ```

   瀏覽 `http://localhost:<PORT>`。

## 常用指令（於專案根目錄執行）

| 指令 | 說明 |
| --- | --- |
| `npm run setup` | 安裝前後端所有套件 |
| `npm run build` | 編譯前端至 `backend/public` |
| `npm start` | 啟動後端（網站 + API） |
| `npm run deploy` | 編譯前端後啟動後端 |
| `npm run version:bump` | 版本號遞增（每次 push 前執行；`-- --dry-run` 只預覽） |
| `npm run dev` | 開發模式：前端變更自動重新編譯、後端變更自動重啟，仍只使用單一 PORT |
| `npm --prefix backend test` | 執行後端測試（含正式環境鎖定測試） |
| `npm --prefix backend run db:check` | 唯讀驗證資料庫連線與帳號權限 |
| `npm --prefix backend run db:setup` | 建立測試資料庫結構與虛構資料（加 `-- --reset` 重建；正式環境拒絕執行） |
| `npm --prefix backend run db:inspect` | 以唯讀方式盤點舊正式資料庫（`LEGACY_DB_*`）的資料表結構 |
| `npm --prefix backend run db:migrate-test` | 將 `backend/database/pending-production-changes.sql` 套用到測試資料庫（以 `GO` 分段、可重複執行，含舊資料回填；正式環境拒絕執行）。`db:sync-legacy` 會自動套用，通常不需另外執行 |
| `npm --prefix backend run db:sync-legacy` | 把舊正式資料庫（`LEGACY_DB_*`，唯讀）的資料一次同步到**新正式資料庫與測試資料庫**。不加參數只預覽各表筆數；執行需加 `-- --yes --confirm=<新正式資料庫名稱>`；`--target=test` 或 `--target=production` 只處理其中一個（只同步測試庫時只需 `--yes`）；`TEST_DB_HOST` 留空（沒有測試資料庫）時，未指定 `--target` 只同步新正式資料庫。流程：結構檢查（測試庫自動套用 `pending-production-changes.sql`；新正式庫缺欄位時拒絕）→ 舊資料只讀一次 → 各目標單一交易清空後寫入、保留原編號、逐筆比對 → 回填新欄位（例如 `ap_le_id`）。不複製 v_UserData；舊正式庫沒有 `RegPrice` 時清空目標的價格資料，所有考試改以原價計算。**會以舊資料取代目標的全部資料，新正式庫只應在上線切換前執行**；同步後測試庫含真實個資，請勿外流 |

## 以 PM2 常駐執行（正式機）

設定檔為根目錄的 `ecosystem.config.js`，啟動的是 `backend/src/server.js`；所有設定（含 `APP_ENV`、`PORT`）一律讀取 `backend/.env`，PM2 設定裡不另外指定環境變數。

```bash
npm install -g pm2
npm run setup
npm run build
pm2 start ecosystem.config.js
pm2 save
```

- 更新程式後：在開發機執行 `npm run deploy:prod`（見下方「部署到正式機」）；要在正式機手動處理時，前端有改先 `npm run build`，再 `pm2 restart certreg-app`。
- 通訊埠被占用時程式會直接結束並寫入錯誤日誌，不會顯示「已啟動」。
- 查看輸出：`pm2 logs certreg-app`；PM2 的輸出檔在根目錄 `logs/`（不提交版控），系統日誌仍在 `backend/data/logs/`。
- **只能單一程序**（`exec_mode: fork`、`instances: 1`）：系統日誌與權限設定寫入本機檔案、登入失敗次數記在記憶體，開多個程序會互相衝突。
- 關閉時程式會先寫入「伺服器關閉」日誌再結束；Windows 上 PM2 以 `shutdown` 訊息通知（`shutdown_with_message`），最多等 10 秒。
- 啟動 10 秒內就結束（例如 `.env` 設定錯誤）視為失敗，連續 10 次即停止重試，請用 `pm2 logs` 查看原因。
- 開機自動啟動：Linux 用 `pm2 startup`；Windows 可搭配 `pm2-installer` 或工作排程器執行 `pm2 resurrect`。

## 部署到正式機

在已加入網域的開發機執行（需 PowerShell 7），以目前登入的網域帳號透過 WinRM 連線，不需輸入密碼：

```bash
npm run deploy:check   # 只檢查，不做任何變更
npm run deploy:prod    # 部署並備份
```

1. 檢查本機在 `main`、沒有未提交的變更，且與 GitHub 相同（要先 push 才能部署）。
2. 正式機更新到同一個提交、安裝套件、編譯前端、以 PM2 重新啟動（網站會短暫中斷）。不會更動正式機的 `backend/.env` 與 `backend/data/`；有新增設定項目時須先手動補上。
3. 確認占用通訊埠的是 PM2 管理的程序，且 `/api/health` 正常；上次殘留的舊程序會自動結束，通訊埠被其他程式占用時則停止並報錯。
4. 部署成功後，把該版本的程式碼壓縮到備份資料夾：`系統名稱yyyymmdd.zip`，同一天的第二份起加 `-1`、`-2`。只含版控內的檔案，不含 `.env` 與 `backend/data/`。

主機名稱、目錄與備份路徑由開發機 `backend/.env` 的 `DEPLOY_*` 設定。部署失敗時不會自動還原，錯誤訊息會列出更新前的版本。

## 版本號

版本格式為 `x.y.z`，**每次 push 到 GitHub 前**執行 `npm run version:bump` 遞增一次（`-- --dry-run` 只預覽）：

- `z` 每次 +1；`z` 超過 30 時歸零、`y` +1；`y` 超過 20 時歸零、`x` +1。例：`0.1.30` → `0.2.0`、`0.20.30` → `1.0.0`。
- 會同步更新根目錄、`backend`、`frontend` 的 `package.json` 與 `package-lock.json`，以及本文件開頭的「目前版本」。三份 `package.json` 版本不一致時會拒絕執行。
- 「系統資訊」頁顯示的版本即 `backend/package.json` 的版本；所有頁面的頁尾也會顯示版本號（編譯前端時由 `frontend/package.json` 帶入，遞增版本後需重新編譯，部署腳本會自動處理）。
- push 順序：遞增版本號 → 更新 README → 提交 → push。

## 環境變數

所有設定集中於單一檔案 `backend/.env`，以 `APP_ENV` 單一開關切換，詳細說明見檔案內註解。

| 變數 | 說明 |
| --- | --- |
| `APP_ENV` | `development` / `test` / `production`，未設定或不合法時拒絕啟動 |
| `PORT` | 網站與 API 共用的通訊埠（必填）。以 `.env` 為準，外部的 PORT 環境變數會被忽略並於啟動時提示 |
| `PROD_DB_*` | 新正式資料庫連線（僅 `production` 使用） |
| `LEGACY_DB_*` | 舊正式資料庫（舊 PHP 系統上線中的資料庫）連線，**唯讀**，網站不使用，只供 `db:sync-legacy`、`db:inspect` 查詢與同步；與測試或新正式資料庫相同時拒絕執行 |
| `TEST_DB_*` | 測試資料庫連線（`development` / `test` 使用） |
| `JWT_SECRET` / `JWT_EXPIRES_IN` | 登入憑證簽章金鑰與有效期限 |
| `DB_ENCRYPT` / `DB_TRUST_SERVER_CERTIFICATE` / `DB_LOGGING` | 資料庫連線進階選項 |
| `AUTH_PROVIDER` | `ad`（校內認證服務 REST API）/ `dev`（開發用，任意密碼）；留空時正式環境為 `ad`、其餘為 `dev`，正式環境禁止 `dev` |
| `AUTH_API_URL` / `AUTH_API_KEY` | 校內認證服務 REST API 網址（須 https）與 API 金鑰（以 `X-Auth-Key` Header 送出；機密，只放 `.env`）。`AUTH_PROVIDER=ad` 時必填 |
| `LOGIN_CAPTCHA` | 登入是否需要圖片驗證碼（預設 `true`）；只有 `development` / `test` 可設為 `false`，正式環境一律需要 |
| `TRUST_PROXY` | 部署於 IIS / Nginx 反向代理之後時設定（例如 `loopback`） |
| `DATA_DIR` | 系統日誌與權限設定的存放目錄，留空為 `backend/data` |
| `DEPLOY_*` | 遠端部署與程式碼備份設定，只有開發機執行 `npm run deploy:prod` 時使用 |
| `PAY_ACCOUNT_NAME` / `PAY_BANK_ACCOUNT` / `PAY_BANK_NAME` / `PAY_BANK_BRANCH` | 繳費單收款戶名、14 碼帳號、銀行與分行（不寫在程式碼中） |
| `PAY_BANK_CODE` | 收款銀行代碼 3 碼，TWQR 線上轉帳的轉入行（轉入帳號即 `PAY_BANK_ACCOUNT`）；留空則不提供 TWQR 線上轉帳 |

## 登入與報名

- **登入方式**：開發模式（`AUTH_PROVIDER=dev`）下，測試資料庫中的帳號可用任意密碼登入，虛構測試帳號：`d11000001`、`d11000002`、`d11000003`（學生）、`demo_staff`（職員）。正式環境一律呼叫校內認證服務 REST API 驗證帳號密碼（`POST AUTH_API_URL`，內容 `{ Account, Password }`；回應 `Code: OK` 為通過、`INVALID_CREDENTIALS` 為帳密錯誤，其他如金鑰錯誤、IP 不在白名單、超過速率限制則顯示「系統認證出現錯誤」，原因寫入主控台）。本系統主機須在認證服務的 IP 白名單內。
- **使用者資料同步**：每次登入都會將 `v_UserData`（校務系統檢視表）差異更新至 `UserData`：
  - `UserData` 沒有此帳號 → 新增；已有 → 只更新有差異的欄位
  - `v_UserData` 的值為 NULL／空白時不覆蓋既有資料；`us_phone`、`us_email` 不在檢視表中，保留原值
  - 超過 `UserData` 欄位長度的值會截斷並記錄警告
  - `v_UserData` 讀取失敗（例如 Linked Server 斷線）時沿用既有 `UserData`，不阻擋登入；兩邊都沒有資料才顯示「找不到您的資料」
  - 同一帳號同時登入以資料列鎖定依序處理，不會重複新增
- **報名聯絡資料記憶**：報名表的行動電話、電子郵件預設帶出 `UserData` 的 `us_phone`、`us_email`；沒有資料時改帶最近一次報名填寫的值。送出報名或修改報名時，填寫的電話與 Email 會回存至 `UserData`（只更新有變動的欄位），下次報名自動帶出。
- **測試資料庫的 v_UserData**：可自行建立為連到校務系統的檢視表（VIEW）；`db:setup -- --reset` 偵測到檢視表時會保留不動，虛構帳號改直接寫入 `UserData`。
- **開發環境以真實帳號測試登入**：`backend/.env` 設定 `AUTH_PROVIDER=ad` 與 `AUTH_API_KEY` 後執行 `npm start`，以學校帳號密碼登入；失敗時伺服器主控台會顯示 `[auth]` 開頭的原因（不含密碼）。
- **代理登入**：帳號輸入「學號/管理員帳號」並輸入管理員自己的密碼，即可代替學生報名。管理員帳號須在「權限設定」具備「代理學生登入」權限（原 `.env` 的 `ADMIN_ACCOUNTS` 已停用，首次啟動時會自動匯入）；代理登入會寫入系統日誌。
- **登入憑證**：JWT 存於 `httpOnly`、`SameSite=Strict` Cookie，前端程式無法讀取；同一 IP + 帳號 15 分鐘內失敗 10 次即暫時封鎖。
- **登入圖片驗證碼**：登入頁需輸入圖中 4 位數字（`GET /api/auth/captcha` 取得編號與 SVG 圖片，數字以路徑繪製並加干擾線，圖片中沒有可直接讀取的文字）。
  - 答案只存在伺服器記憶體，每個驗證碼只能驗證一次（不論對錯都作廢），5 分鐘後過期；登入失敗或點圖片都會換一張。
  - 伺服器先檢查驗證碼，錯誤時不呼叫認證服務、不計入登入失敗次數；驗證碼錯誤時保留已輸入的密碼。
- **防帳號列舉**：帳號不存在、密碼錯誤、代理登入的帳號沒有代理權限、帳號格式不合法，一律回應「帳號或密碼輸入錯誤！」（HTTP 401），無法從回應判斷帳號是否存在或誰是管理員。
  - 代理登入的權限改在密碼驗證通過後才檢查（舊系統密碼驗證前就回應「請勿使用不合法方式登入系統」，可用來試出管理員帳號）。
  - 認證服務驗證通過但 `v_UserData`／`UserData` 都查無資料時仍顯示「找不到您的資料」（此時已確認密碼正確）；開發模式不驗證密碼，查無帳號同樣回應「帳號或密碼輸入錯誤」。
  - 實際原因只寫入伺服器主控台與系統日誌。
- **報名規則**（與舊系統相同）：報名截止前、未額滿、未重複報名才可報名；費用以報名當下的資料存入，考試名稱顯示考試目前的名稱；應繳金額為所選項目與收費方案的費用（見管理端「各項目費用與優惠方案」）。
- **相較舊系統的安全修正**：
  - 學號一律取自登入身分，無法替他人報名
  - 考試項目以證照項目編號（`le_id`）選擇，必須屬於該場考試；已刪除的考試不可報名
  - 報名紀錄寫入項目編號 `ap_le_id`（新增欄位），並同時寫入當下的項目名稱 `ap_le_name` 作為快照（去除舊資料的前後空白，例如「Photoshop 」），供舊紀錄、名單匯出與舊系統顯示
  - 截止／額滿／重複檢查與寫入在同一交易並鎖定考試列，同時送出也不會超額
  - 欄位格式驗證（英文姓名、身分證字號、電話、電子郵件、長度）
  - 報名紀錄的查看、修改、取消、繳費單皆限本人（舊系統取消報名可取消他人報名）
  - 修改與取消在伺服器端檢查報名截止時間（舊系統只隱藏按鈕）；修改時姓名、性別、身分證字號不可變更
- **報名紀錄**：截止前可修改（考試項目、英文姓名、系年班、電話、電子郵件、官網註冊、備註）與取消報名（標記取消，不刪除資料）；尚未繳費者可列印繳費單，或使用「TWQR線上轉帳」。改選不同費用的項目時：尚未繳費者應繳金額改為新項目或方案的費用；已繳費（含退費、免繳費）者不可改成不同金額的項目或方案。
- **TWQR線上轉帳**：依財金公司 TWQR 轉帳格式（`TWQRP://{銀行代碼}NTTransfer/158/02/V1?D1=金額×100&D5=銀行代碼&D6=16 碼帳號&D10=901`）產生 QR Code，金額為報名時所選項目的費用，由後端以 `qrcode` 套件產生 SVG。僅尚未繳費、費用大於 0 且已設定 `PAY_BANK_CODE` 時顯示。部分銀行 APP 不支援自動帶入金額，畫面同時顯示金額與帳號；轉帳不帶學號，入帳後仍由承辦人員核對、更新繳費狀態。
- **繳費單**：版面依舊系統 `V_depositSlip.php` 重現（寬度、框線、虛線、直書備註皆相同；不含舊版表格外框在右側留下的括號狀線條），繳款期限為報名截止日（民國年），金額自動轉中文大寫；直接以瀏覽器列印（A4 直式，左右邊界 8mm 不需縮放）。樣式 class 一律加 `slip-` 前綴，避免與 Tailwind 工具類別衝突。

## 管理端

承辦人員的操作步驟（附畫面截圖）見 [管理者操作說明](docs/證照報名系統_管理者操作說明.pdf)；具備「考試管理」或「系統管理」權限者，也可在管理頁面的頁尾下載（`GET /api/admin/manual`，伺服器端會檢查權限）。更新手冊時以相同檔名覆蓋即可。截圖內的考試、姓名、帳號與金額皆為虛構資料。

- **進入方式**：具備管理權限的帳號登入後，頁首會出現「管理」（`/admin`）。權限由「權限設定」頁維護（見下節），每次呼叫管理 API 都會重新檢查，權限移除後立即失效。代理學生登入時不具管理權限。
- **考試**：新增時選擇證照分類與項目（可多選）；建立後考試項目不可修改（與舊系統相同），名稱、其餘欄位與上下架可在考試結束前修改。修改名稱後，已報名者的報名紀錄、繳費單與 TWQR 轉帳頁也會顯示新名稱（顯示時取 `Registration.rg_name`；`Apply.ap_rg_name` 仍存入報名當時的名稱，只在考試資料不存在時使用）；原名稱會記在系統日誌。費用可輸入千分位（如 `1,500`）。考試起訖與報名截止時間以 24 小時制選單輸入，限 07:00～21:00（伺服器端也會檢查）；舊考試原有的時間超出範圍時會保留，不影響修改其他欄位。要調整範圍時，`DateTimeInput.vue` 的 `MIN_TIME`／`MAX_TIME` 與 `admin-exam-service.js` 的 `EXAM_TIME_RANGE` 要一起改。
  - **各項目費用與優惠方案**：價格存於新資料表 `RegPrice`（正式資料庫已建立，見下方），每列為「考試 × 項目 × 方案」。
    - 原價：每個項目可另設原價；留空或與考試費用相同時不存，沿用考試費用 `rg_money`。
    - 優惠方案：同一個項目可有多個優惠方案（名稱 + 費用，例如「本校生優惠 1,800」），名稱不可為「原價」、同項目內不可重複。
    - 沒有 `RegPrice` 資料的考試（包含由舊正式資料庫同步過來的舊考試）一律以原價（考試費用）計算，沒有優惠方案。
    - 學生報名時選擇項目後，若該項目有優惠方案會出現「收費方案」讓學生自選；應繳金額存入 `Apply.ap_rg_money`，方案名稱存入 `Apply.ap_discount`（原價為 NULL）。承辦人員在繳費處理名單與匯出的「收費方案」欄核對資格。
    - 之後調整價格或移除方案不影響已報名者；學生沒有改選時保留原本的金額與方案。
    - 考試列表在各項目原價不同時顯示費用範圍。
    - API：`POST /api/admin/exams`、`PUT /api/admin/exams/:id` 的 `prices`（`{ 項目編號: { base: 原價或空白, discounts: [{ name, price }] } }`）。
- **證照分類與項目**（分類：新增、修改、隱藏、排序；項目：新增、修改、隱藏）：分類清單由資料庫 `LicenseGroup` 讀取，「其他」固定排在最後。舊系統的分類寫死在畫面上，只能新增項目。
  - 分類：名稱不可重複；可上移／下移調整順序（重新編號 `lg_order`）；分類**不可刪除**，不再使用時改為「隱藏」（`lg_is_hidden`），以免舊考試與報名紀錄無法對照分類；隱藏的分類不出現在新增考試、新增或移動證照項目的選單，可隨時取消隱藏，分類內的項目仍可改名。
  - 項目：可修改名稱或移到其他分類，同分類不可重複名稱。項目**不可刪除，只能隱藏**（沿用舊欄位 `le_is_del` 作為隱藏標記，舊系統同樣不顯示，正式庫不需補欄位）：隱藏後不能用於新增考試，已建立的考試與報名紀錄不受影響；隱藏中的項目需先取消隱藏才能修改，同分類已有同名項目時不可取消隱藏。
  - 用在尚未結束考試（含下架）的項目，不能改名也不能刪除，避免影響正在報名的考生；移到其他分類不受限制。
  - 所有異動都會寫入系統日誌。
- **繳費處理**：勾選考生後批次設定繳費狀態；「取消報名」會標記取消並將繳費狀態設回未繳費。批次中任一筆不屬於該場考試或已取消，整批不更新。
- **成績處理**：成績最多 10 個字（資料庫欄位 `nvarchar(10)`），可勾選是否合格；頁面可直接列印。
- **名單匯出**：欄位與舊系統相同（日期、場次、考試項目、系別班級、姓名、英文姓名、學號、身分證字號、出生年月日、性別、行動電話、電子郵件、官網註冊、是否繳費、意見、成績、是否合格），出生年月日取自 `UserData`。匯出檔含身分證字號等個資，請妥善保管、勿提交版控。
- **代印繳費單**：管理端可為任何有效報名列印繳費單，不限繳費狀態。

## 系統資訊與權限設定

需要「系統管理」權限，頁面位於 `/admin/system` 與 `/admin/permissions`。正式資料庫禁止建表，因此日誌與權限設定**不存資料庫**，而是存放在伺服器本機的 `DATA_DIR`（預設 `backend/data`）。請定期備份這個目錄。

- **權限**：共三種，可以分別勾選。
  | 權限 | 可使用的功能 |
  | --- | --- |
  | 考試管理 | 考試、證照項目、繳費、成績處理、名單匯出、代印繳費單 |
  | 代理學生登入 | 以「學號/本人帳號」及本人密碼代替學生登入報名 |
  | 系統管理 | 系統資訊、系統日誌、權限設定 |
- **初始狀態**：還沒有指定任何「系統管理」帳號時，沿用舊系統規則：所有 `us_logid = 'STAFF'` 的教職員都有考試管理與系統管理權限，方便第一位承辦人員進入設定。儲存設定時必須保留自己的系統管理權限，以免把自己鎖在外面。儲存後就只看 `permissions.json` 的設定。
- **設定檔損毀**：`permissions.json` 無法解析時，所有管理權限都會暫停，不會退回初始狀態。
- **系統資訊**：顯示運行模式、資料庫連線、運行時間與近 7 天各類紀錄數。
- **系統日誌**：以 JSON Lines 依日期存於 `DATA_DIR/logs/YYYY-MM-DD.jsonl`，保留 365 天，可依日期、類別、層級與關鍵字查詢。
  | 類別 | 記錄內容 |
  | --- | --- |
  | 登入 | 登入、代理登入、登入失敗（原因）、封鎖、登出 |
  | 報名 | 學生報名、修改報名、取消報名 |
  | 管理 | 新增／修改考試、繳費處理（含報名編號）、成績處理、匯出名單、證照分類的新增／修改／隱藏／排序、證照項目的新增／修改／刪除 |
  | 系統 | 權限設定變更（逐項異動）、伺服器啟動／關閉 |
  | 錯誤 | 伺服器 500 錯誤與未攔截的例外，含堆疊（只有系統管理員看得到） |

  日誌不記錄密碼、身分證字號等個資，只記錄帳號、來源 IP、對象與操作摘要。

## 網站安全標頭

由 `backend/src/middleware/security-headers.js` 統一加在所有回應（頁面、靜態檔、API、錯誤回應），不需在 Nginx 重複設定：

| 項目 | 標頭 | 設定 |
| --- | --- | --- |
| HSTS | `Strict-Transport-Security` | `max-age=31536000`（一年內只用 HTTPS；不含子網域） |
| CSP | `Content-Security-Policy` | 只允許載入本站內容；圖片另允許 `data:`（登入驗證碼） |
| 防內嵌 | `X-Frame-Options`、CSP `frame-ancestors` | `DENY`／`'none'`，任何網站都不能以 iframe 嵌入 |
| 防類型誤判 | `X-Content-Type-Options` | `nosniff` |
| 來源政策 | `Referrer-Policy` | `same-origin`，連到外部網站時不送出本站網址 |

- 日後前端若要引用外部網址（CDN、分析工具、外部圖片等）或行內 script／style，須先在 `CSP_DIRECTIVES` 放行，否則會被瀏覽器擋下。
- Nginx 自行產生的回應（80 埠轉址、後端停止時的 502 頁面）不經過本系統，不會帶有這些標頭。

## 資料庫安全規則（重要）

1. **正式資料庫結構絕不更動**：`APP_ENV=production` 時，系統在 SQL 送出前攔截所有 `sync()`、`drop()`、`CREATE` / `ALTER` / `DROP` / `TRUNCATE` / `sp_rename`，並拋出 `ProductionGuardError`。
2. **僅測試資料庫允許建表**：建表一律透過 `safeSync()`，正式環境會直接拒絕。
3. **防止誤連**：若 `TEST_DB_*` 與 `PROD_DB_*` 指向同一個資料庫，系統拒絕啟動；網站使用的資料庫與 `LEGACY_DB_*` 相同時也拒絕啟動。
4. **舊正式資料庫不可修改**：`LEGACY_DB_*` 一律以唯讀鎖定連線（`createLegacySequelize()`），只允許 `SELECT` / `WITH` 查詢，`INSERT` / `UPDATE` / `DELETE` / `MERGE` / `SELECT … INTO` / `EXEC` / `SET` / DDL 與交易都在送出前拋出 `ReadOnlyGuardError`；只能查詢並同步到新正式或測試資料庫。建議使用僅具 `db_datareader` 權限的帳號。
5. **帳號權限**：程式層鎖定只能約束本應用程式，正式環境建議改用僅具 `db_datareader`（必要時加 `db_datawriter`）權限的帳號，避免使用 `sa` 或 `db_owner`。
6. **時區**：舊資料表的 `datetime` 欄位為台灣當地時間，系統統一以 `Asia/Taipei` 讀寫。

## 舊系統功能對照

| 功能 | 舊系統位置 | 重構狀態 |
| --- | --- | --- |
| 證照考試列表（開放報名中）、考試詳細資訊 | `Registration/index`、`Apply/applyData` 考試資訊區塊 | ✅ 完成（`GET /api/exams`、`GET /api/exams/:id`） |
| 登入（校內認證服務 REST API）／登出、管理員代理登入 | `User/login`、`User/logout` | ✅ 完成（`/api/auth/login`、`logout`、`me`；新增圖片驗證碼 `captcha` 與防帳號列舉） |
| 線上報名 | `Apply/applyData`、`Apply/addProcess` | ✅ 完成（`GET /api/applications/form/:examId`、`POST /api/applications`） |
| 報名紀錄、修改、取消報名 | `Apply/historyList`、`detailed`、`editProcess`、`cancel` | ✅ 完成（`GET /api/applications/mine`、`GET/PUT /api/applications/:id`、`POST /api/applications/:id/cancel`） |
| 列印繳費單 | `Apply/PrintPay` | ✅ 完成（`GET /api/applications/:id/slip`，頁面 `/my/applications/:id/slip`） |
| TWQR線上轉帳（新增） | — | ✅ 完成（`GET /api/applications/:id/twqr`，頁面 `/my/applications/:id/twqr`） |
| 考試項目個別價格與優惠方案（新增） | —（舊系統一場考試單一費用） | ✅ 完成（考試表單 `prices` 欄位、報名 `discount` 欄位；資料表 `RegPrice`） |
| 管理：考試列表、考試場次新增／編輯（上下架） | `Manage/index`、`addTheme`、`ThemeProcess`、`detailed` | ✅ 完成（`GET/POST /api/admin/exams`、`GET/PUT /api/admin/exams/:id`，頁面 `/admin`） |
| 管理：證照項目維護 | `Manage/addItem`、`addItemProcess`、`selItem` | ✅ 完成（`GET /api/admin/license-groups`、`POST /api/admin/licenses`） |
| 管理：證照分類修改、隱藏、排序與項目修改、隱藏（新增） | —（舊系統寫死在畫面上） | ✅ 完成（`POST /api/admin/license-groups`、`PUT /api/admin/license-groups/:id`、`PUT /api/admin/license-groups/:id/hidden`、`POST /api/admin/license-groups/:id/move`、`PUT /api/admin/licenses/:id`、`PUT /api/admin/licenses/:id/hidden`） |
| 管理：繳費處理（已繳費／未繳費／免繳費／退費／取消報名） | `Manage/checkPay`、`payProcess` | ✅ 完成（`GET /api/admin/exams/:id/applicants`、`POST /api/admin/exams/:id/payments`） |
| 管理：成績處理 | `Manage/inpScore`、`scoreProcess` | ✅ 完成（`PUT /api/admin/exams/:id/scores`） |
| 管理：成績處理列印、匯出 Excel | （新功能） | ✅ 完成（「列印 (A4)」以 A4 直式列印畫面上目前的成績，每頁重複表頭，只印考試項目、學號、姓名、英文姓名、成績、合格；「匯出 Excel」`GET /api/admin/exams/:id/scores/export` 匯出已儲存的成績，欄位與畫面相同（含系所班、身分證字號、聯絡電話、繳費情況）；匯出動作寫入系統日誌） |
| 管理：報名名單匯出 Excel | `Manage/exportList` | ✅ 完成（`GET /api/admin/exams/:id/export`，改為 .xlsx） |
| 管理：繳費處理匯出 Excel、列印 | （新功能） | ✅ 完成（繳費處理頁「列印 (A4)」以 A4 直式列印名單，每頁重複表頭；「匯出 Excel」`GET /api/admin/exams/:id/payments/export`；欄位：學號、姓名、英文姓名、身分證、考試項目、繳費金額、繳費情況；匯出動作寫入系統日誌） |
| 管理：代印繳費單 | `Apply/ManagePrintPay` | ✅ 完成（`GET /api/admin/applications/:id/slip`） |
| 系統資訊、系統日誌（新增） | — | ✅ 完成（`GET /api/system/status`、`GET /api/system/logs`，頁面 `/admin/system`） |
| 管理端權限設定（新增，取代 `ADMIN_ACCOUNTS`） | — | ✅ 完成（`GET/PUT /api/system/permissions`，頁面 `/admin/permissions`） |

## 舊資料表

各資料表的欄位說明、關聯與代碼值，見 [資料庫描述文件](backend/database/DATABASE.md)。

| 資料表 | 用途 |
| --- | --- |
| `Registration` | 考試場次（名稱、考試時間、報名截止、費用、人數上限） |
| `License` | 證照項目 |
| `LicenseGroup` | 證照分類（新增欄位 `lg_is_hidden`，正式資料庫待補，見下方） |
| `LinkRgLe` | 考試場次與證照項目的關聯 |
| `RegPrice` | 考試項目價格：原價與優惠方案（新增資料表，正式資料庫待建） |
| `Apply` | 報名紀錄（繳費、成績、合格狀態；新增欄位 `ap_le_id`，正式資料庫待補） |
| `UserData` | 使用者資料（首次登入時由 `v_UserData` 複製） |
| `v_UserData`（檢視） | 透過 Linked Server 讀取校務系統的師生資料 |

### ⚠ 正式資料庫待補的欄位

新功能需要的欄位已加在測試資料庫，正式資料庫要由資料庫管理者**手動執行** `backend/database/pending-production-changes.sql`（程式禁止對正式庫執行 DDL）。執行前請先備份；SQL 可重複執行。

| 資料表.欄位 | 型別 | 用途 | 正式庫 |
| --- | --- | --- | --- |
| `LicenseGroup.lg_is_hidden` | `BIT NOT NULL DEFAULT 0` | 證照分類隱藏（取代刪除） | ✅ 新正式庫 CertregApp 已補上（2026-11-23 確認） |
| `Apply.ap_le_id` | `INT NULL` | 報名紀錄的證照項目編號（`License.le_id`）；SQL 會回填舊紀錄：同一場考試中名稱唯一相符者才填入，對應不到的維持 NULL | ✅ 新正式庫 CertregApp 已補上（2026-11-23 確認） |
| `RegPrice`（資料表） | 見 SQL | 考試項目價格（原價與優惠方案）；沒有資料時以考試費用為原價 | ✅ 新正式庫 CertregApp 已補上（2026-11-23） |
| `Apply.ap_discount` | `NVARCHAR(50) NULL` | 報名選擇的優惠方案名稱；NULL 表示原價 | ✅ 新正式庫 CertregApp 已補上（2026-11-23） |

尚未補上時，伺服器啟動會顯示「資料庫缺少欄位」警告並寫入系統日誌，「系統資訊」頁也會顯示紅色提醒；此時證照分類（新增考試、證照項目頁）與所有報名相關功能（報名、我的報名、繳費、成績、匯出）都會出錯，**上線前必須先補上**。

正式庫原始結構的盤點結果見 `backend/docs/legacy-schema.json`（以 `node backend/scripts/inspect-legacy-schema.js` 唯讀產生）。此檔含內網主機資訊，已列入 `.gitignore`，僅保存在本機。

## 機密資訊與版本控制

以下檔案已列入 `.gitignore`，**不會**上傳至 GitHub：

| 檔案 | 原因 |
| --- | --- |
| `backend/.env`、`.env.*` | 資料庫主機、帳號、密碼、JWT 金鑰（僅保留 `.env.example` 佔位範本） |
| `backend/docs/legacy-schema.json` | 含內網 Linked Server IP、資料庫名稱與資料筆數 |
| `backend/public/` | 前端編譯產物 |
| `backend/data/` | 系統日誌與權限設定（含帳號、來源 IP 與操作紀錄） |
| `*.xls`、`*.xlsx`、`*.csv`、`exports/` | 匯出的報名資料可能含學生個人資料 |
| `*.pem`、`*.key`、`*.pfx` 等 | 憑證與私鑰 |

提交前可執行 `git status --ignored` 確認上述檔案出現在 Ignored 清單中。**請勿在 `.env.example`、程式碼或 README 中填入真實主機、帳號或密碼。**
