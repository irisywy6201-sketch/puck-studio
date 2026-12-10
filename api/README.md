# Puck Studio — 後端（api/）

FastAPI（Python 3.11）。負責：

- 專案、頁面、版本歷史的儲存（JSON 檔，存在 `data/`）
- 頁面資料驗證與格式升級
- 版本衝突保護、匯出匯入
- 變更摘要、設計檢查、公司範本
- 給 AI agent 用的 **MCP 端點**（`/mcp`，Streamable HTTP）

整體介紹與功能請看[根目錄 README](../README.md)。

## 執行

需要 [uv](https://docs.astral.sh/uv/)（會自動下載 Python 3.11）。

```bash
cd api
uv sync                  # 安裝套件（含 pytest、httpx）
uv run python dev.py     # 開發伺服器：http://127.0.0.1:8000，修改 app/ 或 spec/ 會自動重啟
uv run pytest            # 測試
```

平常只要在根目錄執行 `npm run dev`，它會同時啟動前端和後端。

> 為什麼不用 `uvicorn --reload`：在 Windows 上它的 reloader 會對整個 console 送 Ctrl+C，
> 連同一個終端機裡的 Next.js 也一起關掉。`dev.py` 改用 watchfiles，只重啟 API。

正式執行（沒有自動重啟）：

```bash
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000
```

前端透過 Next.js 把 `/api/*` 和 `/mcp` 轉送到這裡，所以瀏覽器和 AI agent 都只連 5173。
API 文件（Swagger）：http://localhost:5173/api/docs

## 程式結構

| 檔案 | 職責 |
|---|---|
| `app/main.py` | FastAPI app：REST 路由、`/mcp` 掛載、錯誤格式（`{ "error": "..." }`） |
| `app/store.py` | 檔案儲存、資料驗證、`SCHEMA_VERSION` 與 `migrate_item()` 格式升級、版本與衝突檢查（`baseVersion`）、自動儲存合併、匯出匯入 |
| `app/spec.py` | 讀取 `../spec/catalog.json`（元件目錄，由前端 `npm run gen:spec` 產生） |
| `app/diff.py` | 兩個版本之間的變更（依元件 `props.id` 比對）、專案變更紀錄、Markdown 輸出 |
| `app/review.py` | 設計檢查規則（連結失效、刪除沒確認、孤兒頁面…） |
| `app/templates.py` | 公司範本（`data/templates/`），存成範本時會清掉頁面連結並帶上資料模型 |
| `app/mcp_tools.py` | MCP 工具定義（23 個）和給 agent 的說明 `INSTRUCTIONS` |
| `app/seed.py` | 第一次啟動時匯入 `app/fixtures/demo.puck.json` 當範例專案 |
| `dev.py` | 開發伺服器（watchfiles 自動重啟） |
| `tests/test_api.py` | REST、資料升級、匯出匯入、資料模型、變更摘要、公司範本、設計檢查、MCP |

## REST API

所有路徑都在 `/api` 底下。

| 方法 | 路徑 | 說明 |
|---|---|---|
| GET / POST | `/projects` | 專案列表 / 新增專案 |
| POST | `/projects/import` | 從匯出檔建立新專案 |
| GET / PATCH / DELETE | `/projects/{pid}` | 讀取 / 修改（名稱、版型、選單、資料模型）/ 刪除 |
| GET | `/projects/{pid}/export` | 匯出整個專案 |
| GET / POST | `/projects/{pid}/pages` | 頁面列表 / 新增頁面（可指定 `template`、`copyFrom`） |
| GET / PUT / DELETE | `/projects/{pid}/pages/{pageId}` | 讀取（`?meta=1` 只回 metadata）/ 儲存（帶 `baseVersion`，過舊回 409）/ 刪除 |
| GET | `/projects/{pid}/pages/{pageId}/versions` | 版本列表 |
| GET | `/projects/{pid}/pages/{pageId}/versions/{v}` | 讀取舊版 |
| POST | `/projects/{pid}/pages/{pageId}/versions/{v}/restore` | 還原舊版（存成新的一版） |
| GET | `/projects/{pid}/pages/{pageId}/diff?from&to` | 兩版之間的變更 |
| GET | `/projects/{pid}/changelog?since` | 專案在某時間之後的變更 |
| GET | `/projects/{pid}/review` | 設計檢查 |
| POST | `/projects/{pid}/pages/{pageId}/template` | 把頁面存成公司範本 |
| GET | `/templates`、`/templates/{tid}` | 公司範本 |
| DELETE | `/templates/{tid}` | 刪除公司範本 |

## 資料存放

```
data/                              （STUDIO_DATA_DIR，已 gitignore）
  projects/<pid>/project.json      專案設定、版型、選單、資料模型
  projects/<pid>/pages/<pageId>.json   每頁的最新版
  projects/<pid>/history/<pageId>/<n>.json   每頁的歷史版本
  templates/                       公司範本
```

一個 JSON 檔一筆資料，適合單台伺服器。要換成資料庫時，保留 `store.py` 的函式介面、換掉內部實作即可，
`main.py` 和 `mcp_tools.py` 都不用改。

## 修改資料格式

元件改名或拿掉某個選項時：

1. 在 `store.py` 的 `migrate_item()` 加上轉換
2. 把 `SCHEMA_VERSION` 加 1

舊頁面第一次被讀取時會自動升級，舊的匯出檔匯入時也會升級；比伺服器新的匯出檔會被拒絕。

## 新增 MCP 工具

在 `app/mcp_tools.py` 用 `@mcp.tool(description=..., annotations=READ)` 加一個函式（只讀的工具標 `READ`），
`description` 就是 agent 看到的說明；重要的使用順序寫進檔案上方的 `INSTRUCTIONS`。
寫入類的工具請沿用 `store.py` 的函式，作者記為 agent 名稱，版本歷史才會顯示 🤖 標籤。
加完在 `tests/test_api.py` 補一個 MCP 呼叫的測試。

## 環境變數

| 變數 | 預設 | 說明 |
|---|---|---|
| `STUDIO_DATA_DIR` | `<repo>/data` | 資料存放位置 |
| `STUDIO_PUBLIC_URL` | `http://localhost:5173` | 對外網址，用在回傳給 AI 的預覽 / 編輯連結 |
| `STUDIO_API_PORT` | `8000` | `dev.py` 使用的 port |

> ⚠️ 沒有登入機制，任何能連到這個服務的人都能修改和刪除資料。請放在內網 / VPN 後面。
