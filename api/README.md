# Puck Studio — 後端（api/）

FastAPI（Python 3.11）。負責：

- 專案、頁面、版本歷史的儲存（JSON 檔，預設存在 `api/data/`）
- 頁面資料驗證與格式升級
- 版本衝突保護、匯出匯入
- 變更摘要、設計檢查、公司範本
- 給 AI agent 用的 **MCP 端點**（`/mcp`，Streamable HTTP）

整體介紹與功能請看[根目錄 README](../README.md)，前端請看 [web/README.md](../web/README.md)。
這個資料夾是獨立的專案，不需要 `web/` 就能建置和執行。

## 啟動

需要 [uv](https://docs.astral.sh/uv/)（會自動下載 Python 3.11）。以下指令都在 `api/` 資料夾執行。

```bash
uv sync                                                  # 安裝套件
uv run uvicorn app.main:app --reload --port 8000         # 開發：http://127.0.0.1:8000，改 app/ 底下的程式會自動重啟
uv run pytest                                            # 測試
```

正式執行：

```bash
uv sync --no-dev
uv run --no-dev uvicorn app.main:app --host 0.0.0.0 --port 8000
```

- 第一次啟動時資料夾是空的，會自動建立一個「範例專案」
- API 文件（Swagger）：http://127.0.0.1:8000/api/docs
- 前端（`web/`）把 `/api/*` 和 `/mcp` 轉送到這裡，所以瀏覽器和 AI agent 平常只連前端的網址；
  前後端要分別啟動，各開一個終端機
- 元件目錄 `spec/catalog.json` 改了之後（前端執行 `npm run gen:spec` 會更新它），要重啟後端才會讀到新內容

### 部署注意

- `data/` 要掛 persistent volume（或用 `STUDIO_DATA_DIR` 指到掛載的位置），否則 Pod 重建資料就不見了
- 目前資料存在檔案裡，**只能跑 1 個 replica**；要多個 replica 得先把 `app/store.py` 換成資料庫
- `STUDIO_PUBLIC_URL` 設成使用者實際連的前端網址（AI agent 拿到的預覽連結會用它）
- 健康檢查可以用 `GET /api/projects`

## 程式結構

| 檔案 | 職責 |
|---|---|
| `app/main.py` | FastAPI app：REST 路由、`/mcp` 掛載、錯誤格式（`{ "error": "..." }`） |
| `app/store.py` | 檔案儲存、資料驗證、`SCHEMA_VERSION` 與 `migrate_item()` 格式升級、版本與衝突檢查（`baseVersion`）、自動儲存合併、匯出匯入 |
| `app/spec.py` | 讀取 `spec/catalog.json`（元件目錄，由前端 `npm run gen:spec` 產生並 commit 在這裡） |
| `app/diff.py` | 兩個版本之間的變更（依元件 `props.id` 比對）、專案變更紀錄、Markdown 輸出 |
| `app/review.py` | 設計檢查規則（連結失效、刪除沒確認、孤兒頁面…） |
| `app/templates.py` | 公司範本（`data/templates/`），存成範本時會清掉頁面連結並帶上資料模型 |
| `app/mcp_tools.py` | MCP 工具定義（23 個）和給 agent 的說明 `INSTRUCTIONS` |
| `app/seed.py` | 第一次啟動時匯入 `app/fixtures/demo.puck.json` 當範例專案 |
| `spec/catalog.json` | 元件目錄（自動產生，不要手動改） |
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
api/data/                          （STUDIO_DATA_DIR，已 gitignore）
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
| `STUDIO_DATA_DIR` | `api/data` | 資料存放位置 |
| `STUDIO_PUBLIC_URL` | `http://localhost:5173` | 對外網址，用在回傳給 AI 的預覽 / 編輯連結 |
| `STUDIO_SPEC_FILE` | `api/spec/catalog.json` | 元件目錄的位置 |

Port 由 uvicorn 的 `--port` 決定。

> ⚠️ 沒有登入機制，任何能連到這個服務的人都能修改和刪除資料。請放在內網 / VPN 後面。
