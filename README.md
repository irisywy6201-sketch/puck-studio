# Puck Studio

團隊共用的 UI prototype 工具：用拖拉的方式以 **Ant Design** 元件排版面，多個專案、多個頁面集中管理，
並提供 **MCP** 介面讓 AI agent（Claude Code、Claude Desktop 等）直接讀取和修改頁面。

- 前端：**Next.js 16**（App Router、TypeScript、`web/src/`）+ [Puck](https://puckeditor.com)（MIT）+ Ant Design 6
- 後端：**FastAPI**（Python 3.11、`api/`），以 JSON 檔存資料，每次儲存都保留版本；MCP 端點也在後端

開發文件：[前端 web/README.md](web/README.md)・[後端 api/README.md](api/README.md)

```
瀏覽器 ──┐
         ├──► Next.js（web/, :5173）──/api/*, /mcp──► FastAPI（api/, :8000）──► data/*.json
AI agent ┘
```

## 功能

| | |
|---|---|
| 專案 / 頁面 | 多專案、每個專案多個頁面，可新增、改名、刪除 |
| 元件 | 58 種 Ant Design 元件（版面、導覽、文字、表單、資料展示、回饋），左側以縮圖卡片顯示 |
| 拖拉編輯 | 左側元件庫（可搜尋）拖進畫布，右側調整屬性；可切換「符合畫布（100%）/ 桌機 / 平板 / 手機」 |
| 直接在畫布改字 | 選取元件後點文字即可直接修改（標題、按鈕、標籤等） |
| 表格 / 清單編輯 | 表格用試算表格子編輯（可從 Excel / Google 試算表貼上）；步驟、選項、清單等用逐列編輯器 |
| 表格設計 | 欄位型別（數字/金額靠右、狀態、連結、人員、進度條、雙行文字，預設自動偵測）、狀態語意色、排序 / 篩選、欄寬 / 截斷 / 固定欄、列操作（條件顯示、超過 3 個收成「更多」、刪除二次確認）、勾選後的批次操作列、點擊列前往詳情頁、分頁總筆數、空資料 / 載入中狀態 |
| 範本 / 複製 | 新增頁面可選範本（列表、表單、詳情、儀表板、登入）、**公司範本**或複製現有頁面 |
| 公司範本 | 頁面列表的 📖「存成公司範本」把任一頁存成全公司共用的範本，每個專案新增頁面時都能選。連到其他頁的連結會清掉；用到的資料模型會一起帶過去 |
| 資料模型 | 「資料模型」定義實體（例如客訴：欄位、型別、狀態顏色、必填、假資料）。表格、描述列表、表單綁定實體後，欄位和資料都來自同一份定義；表格點列前往詳情頁時帶 `?id=`，詳情頁顯示那一筆 |
| 規格註記 | 每個元件（和整頁）都有「規格註記」欄位，寫給工程師的驗證規則、權限、API 行為。編輯器和預覽以編號圖釘顯示，預覽右上「規格」列出全部；匯出程式碼時變成 `// TODO(規格)` 和 `SPEC.md` |
| 變更摘要 | 版本歷史每一版都能看「變更」：新增 / 刪除 / 移動了哪些元件、哪些屬性從什麼改成什麼（用編輯器上的欄位名稱）。「變更紀錄」列出整個專案今天 / 7 天 / 30 天內的變更，可複製成 Markdown 貼到群組 |
| 設計檢查 | 「設計檢查」依固定規則找出：連結失效、資料模型不存在、刪除沒有確認、表單沒標必填、狀態顏色不一致、列表缺少空狀態、按鈕沒有動作、沒用到的彈窗、到不了的孤兒頁面。每一項都可以直接跳到編輯器選取該元件，或在預覽中標示 |
| 匯出程式碼 | 「匯出程式碼」把整個專案轉成 **Next.js + Ant Design** 專案（zip），見下方〈匯出程式碼〉 |
| 自動儲存 | 修改後自動儲存，同一人 10 分鐘內的自動儲存合併為一筆歷史；「建立版本」留下有名稱的版本 |
| 快捷鍵 / 右鍵選單 | 複製 Ctrl+C、貼上 Ctrl+V、建立副本 Ctrl+D、上下移 Alt+↑↓、刪除 Delete、互動模式 Ctrl+I |
| 響應式 | 頁面依寬度自動調整：網格減欄、分欄堆疊、側邊選單在手機變成 ☰ 選單 |
| 版型與選單 | 整個專案共用側邊選單或頂部選單、主題色、圓角；選單項目連到頁面，預覽時可點擊切換 |
| 可點擊的流程 | 按鈕、連結、選單、頁首返回箭頭、表格列都可以設定「點擊後前往頁面」 |
| 彈窗 / 側邊抽屜 | 「彈窗 / 側邊抽屜」元件可放任意內容；按鈕或連結設定「點擊後開啟」即可在預覽時打開，按確定可顯示訊息或前往其他頁。編輯器中直接畫在頁面上方便編輯，互動模式點按鈕會跳到對應的彈窗 |
| 顏色 / 圖示 | 顏色欄位使用調色盤（Ant Design 色板 + 自訂色），圖示欄位可搜尋約 100 個 antd 圖示 |
| 預覽 | `/p/<專案>/<頁面>` 唯讀網址可以直接分享，別人（或 AI）儲存後約 3 秒自動更新 |
| 版本歷史 | 每次發布都存一版，記錄誰改的和修改說明，可以查看舊版或一鍵還原 |
| 衝突保護 | 你編輯期間如果別人或 AI 先存了，會跳出通知；發布時不會默默蓋掉別人的修改 |
| 匯出 / 匯入 | 首頁專案卡片的 ⬇ 把整個專案（設定、選單、所有頁面的最新版）存成一個 `.puck.json`；「匯入專案」用這個檔建立**新專案**，頁面之間的連結會自動對上新頁面 |
| 公司主題 | 固定 5 組主題（標準藍、企業深藍、製造青綠、經典 Ant Design、戰情室深色），新增專案時選、之後可在「版型與選單」換；主題決定視覺風格、主題色、圓角、選單底色。手動改了其中任一項就變成「自訂」 |
| 視覺風格 | 現代 / 經典 / 深色。外觀全部寫在一份 antd `ConfigProvider` 設定（`web/src/puck/theme.ts`），沒有覆寫 `.ant-*` 的 CSS，工程師的專案用同一份設定就會長得一樣 |
| AI agent | `/mcp` 端點（Streamable HTTP），23 個工具 |

## 本地執行

需要 **Node 22.18 以上**（直接執行 `.ts` 腳本）和 **[uv](https://docs.astral.sh/uv/)**（會自動下載 Python 3.11）。

```bash
git clone https://github.com/irisywy6201-sketch/puck-studio.git
cd puck-studio
npm install
cd api && uv sync && cd ..
npm run dev
```

打開 http://localhost:5173 。第一次啟動會自動建立一個「範例專案」。

- `npm run dev` 同時啟動兩個服務：
  - **web**：Next.js，port 5173，把 `/api/*`、`/mcp` 轉送給後端
  - **api**：FastAPI，port 8000，修改 `api/app/` 會自動重啟（`api/dev.py`）
- 瀏覽器和 AI agent 都只需要知道 5173 這個網址
- 後端 API 文件：http://localhost:5173/api/docs
- 資料存在 `data/`（已加入 .gitignore）。備份：用「匯出專案」，或把 `STUDIO_DATA_DIR` 指到會同步的資料夾

| 指令 | 用途 |
|---|---|
| `npm run dev` | 開發（web + api） |
| `npm run typecheck` | 前端 TypeScript 檢查 |
| `npm run build` | 前端正式版建置 |
| `npm run gen:spec` | 重新產生 `spec/catalog.json` 和 `web/src/codegen/runtime.gen.ts`（`dev` / `build` 會自動執行） |
| `npm run export:code -- <專案id> [資料夾]` | 把專案匯出成 Next.js 專案（跟網頁上的「匯出程式碼」相同） |
| `cd api && uv run pytest` | 後端測試（REST、資料升級、匯出匯入、資料模型、變更摘要、公司範本、設計檢查、MCP） |

### 範例

服務啟動後可以執行，建出完整的示範 prototype：

| 指令 | 內容 |
|---|---|
| `node examples/wafer-scm.mjs` | 晶圓供應鏈 SCM（11 頁，D2S / O2C / O2D），透過 REST API 建立 |
| `node examples/quality-8d.mjs` | 品質客訴 8D / RMA（4 頁），**只用 MCP 工具**建立，可當作 AI agent 的操作範例 |

同名專案已存在時會停止；加 `--force` 重建。

### 資料格式版本

`api/app/store.py` 的 `SCHEMA_VERSION` 是頁面資料的格式版本。元件改名或拿掉選項時，在 `migrate_item()` 加上轉換並把版本加 1：
舊頁面第一次被讀取時會自動升級，舊的匯出檔匯入時也會升級；比伺服器新的匯出檔會被拒絕。

## 讓 AI agent 連進來

Claude Code：

```bash
claude mcp add --transport http puck-studio http://localhost:5173/mcp
```

或在專案的 `.mcp.json`：

```json
{ "mcpServers": { "puck-studio": { "type": "http", "url": "http://localhost:5173/mcp" } } }
```

只支援 stdio 的 client 可以透過 [`mcp-remote`](https://www.npmjs.com/package/mcp-remote) 轉接：
`"command": "npx", "args": ["mcp-remote", "http://localhost:5173/mcp"]`。

### 提供的工具

| 工具 | 用途 |
|---|---|
| `list_components` | 可用的元件、屬性、預設值和 JSON 格式說明（agent 應該先呼叫這個） |
| `list_projects` / `create_project` | 專案（`create_project` 可指定 `themePreset`） |
| `get_project` / `update_project_shell` | 讀取 / 修改專案共用的版型、公司主題（`themePreset`）和選單（選單項目 → 頁面） |
| `list_pages` / `create_page` / `get_page` | 頁面；`get_page` 會附上元件樹大綱和每個元件的 id |
| `insert_component` / `update_component` / `remove_component` | 小幅修改：新增、改屬性、刪除單一元件 |
| `update_page` | 整頁替換（必須帶 `baseVersion`，版本過舊會回 409） |
| `list_versions` / `restore_version` | 版本歷史與還原 |
| `export_project` / `import_project` | 整個專案匯出成一個 JSON 物件 / 從匯出的物件建立新專案 |
| `set_entity` / `delete_entity` | 資料模型：新增或取代（依 key）一個實體、刪除實體 |
| `review_project` | 設計檢查（agent 改完頁面後應該先跑一次並修正） |
| `diff_versions` / `project_changelog` | 頁面兩個版本之間的變更 / 整個專案某時間之後的變更（Markdown） |
| `list_templates` / `save_page_as_template` | 公司範本；`create_page` 的 `template` 也可以填公司範本 id |

### 用 agent 做一個 prototype

1. 先 `npm run dev`（MCP 由 Studio 提供，server 沒開 agent 就連不到）
2. 在這個 repo 資料夾開 Claude Code（已附 `.mcp.json`，第一次會詢問是否啟用 `puck-studio`，選允許）
3. 用一般的話描述需求，越具體越好：

> 用 puck-studio 建一個「供應商管理」專案，主題用公司藍。
> 資料模型：供應商（名稱、統編、聯絡人、電話、狀態：合作中/暫停/黑名單、評分）。
> 頁面：供應商列表（可搜尋、依狀態篩選，點一列進詳情）、供應商詳情、新增供應商表單（名稱和統編必填）。
> 每個元件都寫規格註記。做完跑一次設計檢查，有問題就修掉。

4. 打開 http://localhost:5173 看結果，再繼續叫它改，例如：

> 在「範例專案」的註冊流程頁面，把表單改成兩欄，並在最下面加一個「已有帳號？登入」的文字連結
>
> 跟昨天比改了什麼？（會用 `project_changelog` 回答）

agent 修改後，打開預覽網址就能看到；在版本歷史裡，AI 的修改會標上紫色的 🤖 標籤。
人和 agent 不要同時編輯同一頁：有衝突保護，但後存的一方會被擋下來要求重試。

## 環境變數

| 變數 | 用在 | 說明 |
|---|---|---|
| `STUDIO_DATA_DIR` | api | 資料存放位置，預設 `<repo>/data` |
| `STUDIO_PUBLIC_URL` | api | 對外網址，用在交給 AI 的預覽 / 編輯連結，預設 `http://localhost:5173` |
| `STUDIO_API_PORT` | api | 開發時後端的 port，預設 8000 |
| `STUDIO_API_URL` | web | Next.js 轉送 `/api`、`/mcp` 的目標，預設 `http://127.0.0.1:8000` |

> ⚠️ **目前沒有登入機制**。「你的名字」只是用來記錄在版本歷史，不是身分驗證。
> 給團隊用時請放在公司內網 / VPN 後面，或在前面加一層驗證，否則任何知道網址的人都能修改和刪除專案。
> 正式部署方式（容器、反向代理）尚未決定。

## 匯出程式碼

專案頁面的「匯出程式碼」（或 `npm run export:code -- <專案id> [資料夾]`）把整個專案轉成一個可以直接執行的
**Next.js 16 + Ant Design 6 + TypeScript** 專案。轉換是**固定規則**（不經過 AI），同一個 prototype 每次產生的程式碼都一樣。

```bash
# 解壓後
npm install
npm run dev
```

產生的內容：

| 路徑 | 內容 |
|---|---|
| `src/views/<頁面>Page.tsx` | 每頁一個元件，只用 antd 元件組成，交給工程師自由修改 |
| `src/app/(app)/<網址>/page.tsx` | 路由；網址取自頁面設定的「網址路徑」，沒填則用英文頁名，再沒有就是 `page-n` |
| `src/data/*.gen.ts` | 表格欄位、假資料、資料模型的 TypeScript interface 和 mock 資料 |
| `src/config/app.gen.tsx` | 選單、App 名稱 |
| `src/theme.ts` | 跟 Studio 同一份 antd `ConfigProvider` 主題設定 |
| `src/components/studio/` | 表格、統計卡、圖表、頁首、側邊選單等共用元件（跟 Studio 預覽用的是同一份原始碼） |
| `SPEC.md` | 所有規格註記，依頁面整理；程式碼中也以 `// TODO(規格 #n)` 標在對應的位置 |

**單向匯出**：`*.gen.ts` 是「每次重新匯出都會被覆蓋」的檔案，不要手動修改；其他檔案只是起點，匯出後由工程師維護，
Studio 不會讀回程式碼。prototype 改了之後重新匯出，比對 `*.gen.ts` 和頁面檔的差異再手動合併即可。

## 修改公司主題

主題清單在 `web/src/shared/themes.ts`（id、名稱、說明、風格、主題色、圓角、選單底色），改完執行 `npm run gen:spec`（`dev` 會自動執行），後端和 MCP 就會使用新清單。已經套用某主題的專案不會被自動改掉：它們保留原本的值，若跟新定義不同就會顯示為「自訂」，重新選一次主題即可套用。

風格本身（現代 / 經典 / 深色的 token 與元件設定）在 `web/src/puck/theme.ts`。

## 新增元件

1. 在 `web/src/shared/catalog.ts` 加一筆定義：欄位、預設值，以及給 AI 看的 `description`
   （欄位型別除了 Puck 內建的，另有 `color`、`icon`、`page`、`list`、`table`、`columns`、`overlay`）
2. 在 `web/src/puck/renderers.tsx` 加上同名的 render 函式。**只用 antd 元件組合**，不要寫 `.ant-*` 的 CSS 覆寫
   （外觀調整請放進 `web/src/puck/theme.ts` 的 token / 元件設定），工程師才能照著寫出一樣的畫面
3. （選擇性）在 `web/src/puck/thumbs.tsx` 加左側元件庫的縮圖
4. 要放其他元件的容器，使用 `type: "slot"` 欄位，render 時以 `<Slot />` 呈現

元件目錄只寫一份（TypeScript）。`npm run gen:spec` 把它輸出成 `spec/catalog.json`，後端的資料驗證、頁面範本和
MCP 的 `list_components` 都讀這個檔，前端、後端、AI 三邊永遠一致。

## 專案結構

```
web/                         Next.js 前端
  src/app/                   路由：/、/p/[pid]、/p/[pid]/[pageId]、…/edit
  src/views/                 專案列表、專案頁、編輯器、預覽
  src/puck/                  Puck config、antd renderers、主題（theme.ts）
  src/shared/                元件目錄、範本、圖示、表格工具（前後端共用的定義）
  src/runtime/               匯出程式碼也會用到的共用元件（表格、統計卡、圖表、版型…）
  src/codegen/               匯出程式碼：產生器、zip、runtime.gen.ts（自動產生）
  src/lib/api.ts             REST API client 與型別
  scripts/gen-spec.ts        產生 spec/catalog.json
  scripts/gen-runtime.ts     產生 src/codegen/runtime.gen.ts
  scripts/export-code.ts     命令列匯出程式碼
spec/catalog.json            元件目錄（自動產生，後端讀取）
api/                         FastAPI 後端
  app/main.py                REST API + /mcp
  app/store.py               檔案儲存、資料驗證與升級、版本與衝突檢查、匯出匯入
  app/diff.py                版本變更摘要、專案變更紀錄
  app/review.py              設計檢查規則
  app/templates.py           公司範本（data/templates/）
  app/mcp_tools.py           MCP 工具定義
  app/seed.py                第一次啟動時匯入 app/fixtures/demo.puck.json
  tests/                     pytest
examples/                    用 REST / MCP 建立示範專案的腳本
```

## 已知限制 / 下一步

- **登入與權限**：可以接公司 SSO（OIDC），並把使用者身分帶進 `author`
- **儲存**：JSON 檔適合單一伺服器；人數多或要多台伺服器時，把 `api/app/store.py` 換成資料庫，並保持同樣的函式介面
- **即時協作**：目前是輪詢加衝突保護，不是 Google Docs 那種多人同時編輯
- **公司範本沒有權限控管**：任何人都能新增和刪除公司範本（跟專案一樣，見上方〈沒有登入機制〉）
- **匯出程式碼是單向的**：程式碼改了不會回到 prototype
