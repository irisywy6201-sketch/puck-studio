# Puck Studio — 前端（web/）

**Next.js 16**（App Router、TypeScript）+ [Puck](https://puckeditor.com)（拖拉編輯器，MIT）+ **Ant Design 6**。
負責專案列表、拖拉編輯器、預覽，以及「匯出程式碼」的產生器。

整體介紹與功能請看[根目錄 README](../README.md)，後端請看 [api/README.md](../api/README.md)。

## 執行

在**根目錄**執行（npm workspaces，`node_modules` 在根目錄）：

```bash
npm install
npm run dev          # 同時啟動 web（5173）和 api（8000）
npm run typecheck    # tsc --noEmit
npm run build        # 正式版建置
```

需要 Node **22.18 以上**：`scripts/*.ts` 直接用 node 執行（內建的 TypeScript type stripping）。

`next.config.ts` 把 `/api/*` 和 `/mcp` 轉送到後端（`STUDIO_API_URL`，預設 `http://127.0.0.1:8000`），
所以瀏覽器、AI agent 都只需要連 5173。

> 這個 Next.js 版本跟大多數教學不同，修改前請先看 `AGENTS.md` 和 `node_modules/next/dist/docs/`。

## 路由

| 網址 | 畫面 | 檔案 |
|---|---|---|
| `/` | 專案列表、新增 / 匯入 / 匯出專案 | `src/views/ProjectsPage.tsx` |
| `/p/[pid]` | 專案頁：頁面列表、版型與選單、資料模型、變更紀錄、設計檢查、匯出程式碼 | `src/views/ProjectPage.tsx` |
| `/p/[pid]/[pageId]` | 唯讀預覽（可分享；`?focus=<元件id>` 會標示該元件） | `src/views/PreviewPage.tsx` |
| `/p/[pid]/[pageId]/edit` | 拖拉編輯器（`?select=<元件id>` 會選取該元件） | `src/views/EditorPage.tsx` |

`src/app/` 底下的 `page.tsx` 只負責把路由參數交給 `src/views/`。

## 程式結構

```
src/
  app/          Next.js 路由、layout、antd registry、globals.css
  views/        四個主要畫面
  components/   專案頁用的元件：版型與選單、資料模型、範本選擇、變更紀錄 / 設計檢查、匯出程式碼按鈕
  editor/       編輯器外框：工具列、快捷鍵、右鍵選單、左側元件庫、中文介面文字
  puck/         Puck config、每個元件的 antd render（renderers.tsx）、自訂欄位、圖示、縮圖、主題（theme.ts）
  shared/       前後端共用的定義：元件目錄（catalog.ts）、頁面範本、公司主題、資料模型、表格工具
  runtime/      預覽和「匯出程式碼」共用的元件：AppShell、DataTable、StatCard、BarChart、PageHeader
  codegen/      匯出程式碼：generate（專案 → 檔案）、emit / print（JSX 輸出）、zip、runtime.gen.ts
  lib/api.ts    REST API client 與型別（GET 遇到後端還沒啟動時會自動重試約 15 秒）
scripts/
  gen-spec.ts      catalog.ts、themes.ts、templates.ts → ../spec/catalog.json（後端和 MCP 讀這份）
  gen-runtime.ts   src/runtime/* → src/codegen/runtime.gen.ts（匯出程式碼時原樣放進專案）
  export-code.ts   命令列匯出：npm run export:code -- <專案id> [資料夾]
```

`npm run dev` / `npm run build` 會先自動執行 `gen:spec`（包含 gen-runtime）。
`spec/catalog.json` 和 `src/codegen/runtime.gen.ts` 是產生出來的檔案，不要手動改。

## 常見修改

**新增元件**

1. `src/shared/catalog.ts` 加一筆定義：欄位、預設值、給 AI 看的 `description`
2. `src/puck/renderers.tsx` 加同名的 render 函式，**只用 antd 元件組合**，不寫 `.ant-*` 的 CSS 覆寫
3. （選擇性）`src/puck/thumbs.tsx` 加左側元件庫的縮圖
4. 匯出程式碼要支援的話，在 `src/codegen/emit.ts` 加對應的輸出
5. 容器類元件用 `type: "slot"` 欄位，render 時用 `<Slot />`

**修改公司主題**：`src/shared/themes.ts`（清單）、`src/puck/theme.ts`（現代 / 經典 / 深色的 token）

**修改頁面範本**：`src/shared/templates.ts`

**修改介面文字**：`src/editor/dictionary.ts`（Puck 介面中文化）

改完 `src/shared/` 或 `src/runtime/` 後重新執行 `npm run gen:spec`（`dev` 會自動執行），後端才會讀到新的定義。

## 環境變數

| 變數 | 預設 | 說明 |
|---|---|---|
| `STUDIO_API_URL` | `http://127.0.0.1:8000` | `/api`、`/mcp` 轉送的目標 |
