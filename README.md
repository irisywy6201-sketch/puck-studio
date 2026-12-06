# Puck Studio

團隊共用的 UI prototype 工具：用拖拉的方式以 **Ant Design** 元件排版面，多個專案、多個頁面集中管理，
並提供 **MCP** 介面讓 AI agent（Claude Code、Claude Desktop 等）直接讀取和修改頁面。

- 編輯器：[Puck](https://puckeditor.com)（MIT）
- 元件：Ant Design 6
- 後端：Node + Express，以 JSON 檔存資料，每次儲存都保留版本

## 功能

| | |
|---|---|
| 專案 / 頁面 | 多專案、每個專案多個頁面，可新增、改名、刪除 |
| 元件 | 58 種 Ant Design 元件（版面、導覽、文字、表單、資料展示、回饋），左側以縮圖卡片顯示 |
| 拖拉編輯 | 左側元件庫（可搜尋）拖進畫布，右側調整屬性；可切換「符合畫布（100%）/ 桌機 / 平板 / 手機」 |
| 直接在畫布改字 | 選取元件後點文字即可直接修改（標題、按鈕、標籤等） |
| 表格 / 清單編輯 | 表格用試算表格子編輯（可從 Excel / Google 試算表貼上）；步驟、選項、清單等用逐列編輯器 |
| 表格設計 | 欄位型別（數字/金額靠右、狀態、連結、人員、進度條、雙行文字，預設自動偵測）、狀態語意色、排序 / 篩選、欄寬 / 截斷 / 固定欄、列操作（條件顯示、超過 3 個收成「更多」、刪除二次確認）、勾選後的批次操作列、點擊列前往詳情頁、分頁總筆數、空資料 / 載入中狀態 |
| 範本 / 複製 | 新增頁面可選範本（列表、表單、詳情、儀表板、登入）或複製現有頁面 |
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
| AI agent | `/mcp` 端點（Streamable HTTP），也提供 stdio 版本 |

## 本地執行

需要 Node 22.12 以上版本。

```bash
npm install
npm run dev
```

打開 http://localhost:5173 。第一次啟動會自動建立一個「範例專案」。

- API 跑在 3001，Vite 開發伺服器把 `/api`、`/mcp` 轉送過去
- 資料存在 `data/`（已加入 .gitignore）

## 讓 AI agent 連進來

Claude Code：

```bash
claude mcp add --transport http puck-studio http://localhost:5173/mcp
```

部署之後改成團隊共用的網址，例如 `https://studio.example.com/mcp`。

只支援 stdio 的 client（例如某些桌面 app）可以這樣設定：

```json
{
  "mcpServers": {
    "puck-studio": {
      "command": "node",
      "args": ["<path>/puck-studio/mcp/stdio.js"],
      "env": { "STUDIO_URL": "http://localhost:3001", "STUDIO_PUBLIC_URL": "http://localhost:5173" }
    }
  }
}
```

### 提供的工具

| 工具 | 用途 |
|---|---|
| `list_components` | 可用的元件、屬性、預設值和 JSON 格式說明（agent 應該先呼叫這個） |
| `list_projects` / `create_project` | 專案 |
| `get_project` / `update_project_shell` | 讀取 / 修改專案共用的版型、主題色和選單（選單項目 → 頁面） |
| `list_pages` / `create_page` / `get_page` | 頁面；`get_page` 會附上元件樹大綱和每個元件的 id |
| `insert_component` / `update_component` / `remove_component` | 小幅修改：新增、改屬性、刪除單一元件 |
| `update_page` | 整頁替換（必須帶 `baseVersion`，版本過舊會回 409） |
| `list_versions` / `restore_version` | 版本歷史與還原 |

可以直接跟 agent 這樣說：

> 在「範例專案」的註冊流程頁面，把表單改成兩欄，並在最下面加一個「已有帳號？登入」的文字連結

agent 修改後，打開預覽網址就能看到；在版本歷史裡，AI 的修改會標上紫色的 🤖 標籤。

## 部署給團隊用

任何能跑 Node 的主機都可以，例如 Render、Fly.io、公司內部 VM：

```bash
npm ci
npm run build
npm start          # 在 PORT（預設 3001）同時提供網頁、API 和 /mcp
```

| 環境變數 | 說明 |
|---|---|
| `PORT` | 服務埠（雲端平台通常會自動設定） |
| `STUDIO_PUBLIC_URL` | 對外網址，用在交給 AI 的預覽 / 編輯連結，例如 `https://studio.example.com` |
| `STUDIO_DATA_DIR` | 資料存放位置；雲端部署請指到**持久化磁碟**，否則重新部署後資料會消失 |

> ⚠️ **目前沒有登入機制**。「你的名字」只是用來記錄在版本歷史，不是身分驗證。
> 部署前請放在公司內網 / VPN 後面，或在前面加一層驗證（例如 Cloudflare Access、反向代理的 basic auth），
> 否則任何知道網址的人都能修改和刪除專案。

## 新增元件

1. 在 `shared/catalog.js` 加一筆定義：欄位、預設值，以及給 AI 看的 `description`
   （欄位型別除了 Puck 內建的，另有 `color`、`icon`、`page` 三種）
2. 在 `src/puck/renderers.jsx` 加上同名的 render 函式
3. （選擇性）在 `src/puck/thumbs.jsx` 加左側元件庫的縮圖
4. 要放其他元件的容器，使用 `type: "slot"` 欄位，render 時以 `<Slot />` 呈現

伺服器的驗證和 MCP 的 `list_components` 都直接讀 `shared/catalog.js`，前端、後端、AI 三邊永遠一致。

## 專案結構

```
shared/catalog.js      元件目錄（前端、後端、MCP 共用）
src/puck/              Puck config 與 antd renderers
src/pages/             專案列表、專案頁、編輯器、預覽
server/index.js        REST API + /mcp + 正式環境靜態檔
server/store.js        檔案儲存、資料驗證、版本與衝突檢查
mcp/tools.js           MCP 工具定義（HTTP 和 stdio 共用）
mcp/stdio.js           stdio 入口
```

## 已知限制 / 下一步

- **登入與權限**：可以接公司 SSO（OIDC），並把使用者身分帶進 `author`
- **儲存**：JSON 檔適合單一伺服器；人數多或要多台伺服器時，把 `server/store.js` 換成 Postgres，並保持同樣的函式介面
- **即時協作**：目前是輪詢加衝突保護，不是 Google Docs 那種多人同時編輯
- **打包大小**：前端 bundle 約 2 MB（antd + Puck），內部工具可以接受；需要時可以把編輯器改成 lazy load
