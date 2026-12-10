// Example scenario: 晶圓廠品質部門的「客訴與 8D / RMA 處理系統」.
//
// Unlike examples/wafer-scm.mjs (REST API), this script builds the prototype ONLY through MCP tool
// calls — exactly what an AI agent connected to /mcp does. Read it as a reference for agent workflows:
//   create_project → create_page (blank, to get page ids for links) → update_project_shell → update_page
//
//   node examples/quality-8d.mjs [studio-url] [--force]
//
// The studio must be running (npm run dev). If a project with the same name exists the script stops;
// --force deletes that project first and rebuilds it (its pages and history are lost).
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const args = process.argv.slice(2);
const BASE = (args.find((a) => !a.startsWith("--")) || "http://localhost:5173").replace(/\/$/, "");
const FORCE = args.includes("--force");
const PROJECT_NAME = "品質客訴 8D 系統";

const client = new Client({ name: "quality-8d-example", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`)));
const AUTHOR = "Claude（MCP 情境）";
async function call(name, args) {
  const res = await client.callTool({ name, arguments: args });
  const text = (res.content || []).map((c) => c.text).join("\n");
  console.log(`→ ${name}${res.isError ? " ✗" : " ✓"}  ${text.slice(0, 120).replace(/\s+/g, " ")}`);
  if (res.isError) throw new Error(text);
  try { return JSON.parse(text); } catch { return text; }
}

// Same name already there? (MCP has no delete tool on purpose, so --force uses the REST API.)
const existing = (await call("list_projects", {})).find((p) => p.name === PROJECT_NAME);
if (existing) {
  if (!FORCE) {
    console.error(`「${PROJECT_NAME}」已存在（${existing.id}）。加上 --force 會刪除後重建。`);
    process.exit(1);
  }
  await fetch(`${BASE}/api/projects/${existing.id}`, { method: "DELETE" });
  console.log(`已刪除舊的「${PROJECT_NAME}」${existing.id}`);
}

// helpers
const c = (type, props = {}) => ({ type, props });
const btn = (text, extra = {}) => c("Button", { text, ...extra });
const stat = (title, value, extra = {}) => c("Statistic", { title, value, ...extra });
const card = (title, content, extra = {}) => c("Card", { title, content, ...extra });

// 1. project + empty pages (so cross-page links can use real ids)
const project = await call("create_project", { name: PROJECT_NAME, description: "情境：客戶回報晶圓良率異常 → 品保開立客訴 → 8D 分析 → RMA 退貨／補片。全程由 AI 透過 MCP 建立。", author: AUTHOR });
const pid = project.id;
const page = async (name, menuIcon, addToMenu = true) => (await call("create_page", { projectId: pid, name, template: "blank", addToMenu, menuIcon, author: AUTHOR })).id;
const P = {
  dash: await page("品質總覽", "DashboardOutlined"),
  list: await page("客訴案件", "CustomerServiceOutlined"),
  detail: await page("案件詳情（8D）", "AuditOutlined", false),
  rma: await page("RMA 退貨", "InboxOutlined"),
};

// 2. shell
await call("update_project_shell", {
  projectId: pid,
  shell: { layout: "side", style: "modern", appName: "Foundry QA", logoIcon: "SafetyOutlined", primaryColor: "#13a8a8", borderRadius: 8, siderTheme: "dark" },
});

const STATUS = { 新開立: "warning", "D3 圍堵中": "processing", "D4 根因分析": "processing", "D5 對策驗證": "purple", 待客戶確認: "cyan", 已結案: "success", 逾期: "error" };

// 3. 品質總覽
const dash = {
  root: { props: { title: "品質總覽" } },
  content: [
    c("PageHeader", { breadcrumb: "品質 / 總覽", title: "品質總覽", subtitle: "客訴、8D 與 RMA 的即時狀態 · 2026-W49", actions: [btn("開立客訴", { color: "primary", variant: "solid", icon: "PlusOutlined", linkTo: P.list })] }),
    c("Alert", { type: "error", title: "2 件 8D 已超過客戶要求的 D3 圍堵時限（24 小時）", description: "CMP-2412-031（Lumina AI）、CMP-2412-027（Nova Semi）尚未提交圍堵措施，請負責工程師今日內回覆。" }),
    c("Grid", { columns: 4, items: [
      stat("開啟中客訴", "14", { suffix: "件", icon: "CustomerServiceOutlined", trend: "up", trendGood: "down", trendText: "+3 件 vs 上週" }),
      stat("8D 平均結案天數", "18.5", { suffix: "天", icon: "ClockCircleOutlined", trend: "down", trendGood: "down", trendText: "-2.1 天 vs 上月" }),
      stat("逾期 8D", "2", { suffix: "件", icon: "WarningOutlined", color: "#cf1322" }),
      stat("本月 RMA 片數", "325", { suffix: "片", icon: "InboxOutlined", trend: "down", trendGood: "down", trendText: "-12% vs 上月" }),
    ] }),
    c("Columns", { ratio: "2:1", col1: [
      card("待處理高風險案件", [c("Table", {
        csv: "客訴單號,客戶,缺陷類型,影響片數,階段,負責人,客戶要求日\nCMP-2412-031,Lumina AI,金屬殘留 Particle,1250,逾期,王志明|製程整合,2026-12-05\nCMP-2412-027,Nova Semi,WAT Vt 偏移,600,D3 圍堵中,陳怡君|品保,2026-12-08\nCMP-2411-019,Orion Auto,晶背刮傷,75,D4 根因分析,林建宏|CMP,2026-12-12\nCMP-2411-012,Helix Mobile,CP 良率掉 6%,450,D5 對策驗證,張雅婷|良率,2026-12-20",
        columns: [{ title: "階段", type: "status", status: STATUS }, { title: "負責人", type: "user" }],
        rowLink: P.detail, actions: "", size: "small",
      })], { icon: "FireOutlined", extra: "全部案件" }),
    ], col2: [
      card("近 90 天客訴（依缺陷類型）", [c("MiniBarChart", { title: "", data: "Particle,9\nWAT 偏移,6\n刮傷,4\n良率異常,7\n包裝/標籤,3", height: 200 })], { icon: "BarChartOutlined" }),
    ] }),
  ],
};
await call("update_page", { baseVersion: 1, projectId: pid, pageId: P.dash, data: dash, summary: "建立品質總覽", author: AUTHOR });

// 4. 客訴案件 + 新增客訴抽屜
const list = {
  root: { props: { title: "客訴案件" } },
  content: [
    c("PageHeader", { breadcrumb: "品質 / 客訴案件", title: "客訴案件", subtitle: "從客戶回報到 8D 結案的所有案件", actions: [
      btn("匯出", { icon: "DownloadOutlined" }),
      btn("開立客訴", { color: "primary", variant: "solid", icon: "PlusOutlined", opens: "ov-new-complaint" }),
    ] }),
    c("Table", {
      title: "案件清單", search: true, searchPlaceholder: "搜尋單號、客戶、Lot ID",
      csv: "客訴單號,客戶,產品／製程,Lot ID,缺陷類型,影響片數,嚴重度,階段,負責人,開立日\n" + [
        "CMP-2412-031,Lumina AI,LX-9 / N3,N3A2408.1,金屬殘留 Particle,1250,Critical,逾期,王志明|製程整合,2026-12-04",
        "CMP-2412-027,Nova Semi,NV-200 / N5,N5B1177.3,WAT Vt 偏移,600,Major,D3 圍堵中,陳怡君|品保,2026-12-03",
        "CMP-2411-019,Orion Auto,OA-77 / N16,N16C0921.2,晶背刮傷,75,Major,D4 根因分析,林建宏|CMP,2026-11-28",
        "CMP-2411-012,Helix Mobile,HM-3 / N4,N4A3310.5,CP 良率掉 6%,450,Critical,D5 對策驗證,張雅婷|良率,2026-11-20",
        "CMP-2411-008,Vertex IoT,VT-1 / N28,N28D0442.1,包裝標籤錯誤,25,Minor,待客戶確認,周子豪|出貨,2026-11-15",
        "CMP-2410-044,Lumina AI,LX-8 / N3,N3A2290.4,Particle,300,Major,已結案,王志明|製程整合,2026-10-30",
        "CMP-2410-031,Orion Auto,OA-75 / N16,N16C0870.1,WAT Idsat 偏低,150,Minor,已結案,陳怡君|品保,2026-10-18",
      ].join("\n"),
      columns: [
        { title: "客訴單號", fixed: "left" },
        { title: "客戶", filter: "select", toolbar: true },
        { title: "嚴重度", type: "status", filter: "select", status: { Critical: "error", Major: "warning", Minor: "default" } },
        { title: "階段", type: "status", filter: "select", toolbar: true, status: STATUS },
        { title: "缺陷類型", filter: "search" },
        { title: "影響片數", sortable: true },
        { title: "負責人", type: "user" },
        { title: "開立日", sortable: true },
      ],
      rowLink: P.detail, actions: "檢視,指派,結案|待客戶確認", selectable: true, batchActions: "批次指派,匯出 8D 報告",
      pagination: true, total: 37, pageSize: 10,
    }),
    c("Overlay", { id: "ov-new-complaint", title: "開立客訴", kind: "drawer", width: 560, okText: "開立並啟動 8D", okMessage: "已開立 CMP-2412-032，已通知 D1 團隊", okLinkTo: P.detail, content: [
      c("Form", { layout: "vertical", columns: 2, fields: [
        c("Select", { label: "客戶", options: "Lumina AI\nNova Semi\nOrion Auto\nHelix Mobile\nVertex IoT", required: true }),
        c("Input", { label: "客戶參考單號", placeholder: "例如 LUM-QN-8812" }),
        c("Input", { label: "Lot ID", placeholder: "N3A2408.1", required: true }),
        c("InputNumber", { label: "影響片數", suffix: "片" }),
        c("Select", { label: "缺陷類型", options: "Particle\nWAT 偏移\n刮傷\n良率異常\n包裝/標籤\n其他", required: true }),
        c("Radio", { label: "嚴重度", options: "Critical\nMajor\nMinor", value: "Major", optionType: "button" }),
      ] }),
      c("TextArea", { label: "客戶描述", rows: 4, placeholder: "貼上客戶來信重點：現象、量測數據、發現站點" }),
      c("Upload", { label: "附件（Wafer map、SEM 照片、客戶報告）", mode: "dragger", text: "拖曳檔案到這裡上傳" }),
    ] }),
  ],
};
await call("update_page", { baseVersion: 1, projectId: pid, pageId: P.list, data: list, summary: "建立客訴清單與開立抽屜", author: AUTHOR });

// 5. 案件詳情（8D）
const detail = {
  root: { props: { title: "CMP-2412-027 · 8D" } },
  content: [
    c("PageHeader", { breadcrumb: "品質 / 客訴案件 / CMP-2412-027", title: "CMP-2412-027 · WAT Vt 偏移", subtitle: "Nova Semi · NV-200 / N5 · 600 片", backTo: P.list, actions: [
      btn("指派負責人", { icon: "TeamOutlined", opens: "ov-assign" }),
      btn("建立 RMA", { icon: "InboxOutlined", linkTo: P.rma }),
      btn("提交 8D 報告", { color: "primary", variant: "solid", icon: "SendOutlined", opens: "ov-submit" }),
    ] }),
    card("", [c("Steps", { items: "D1 團隊\nD2 描述\nD3 圍堵\nD4 根因\nD5 對策\nD6 驗證\nD7 預防\nD8 結案", current: 3, size: "small" })]),
    c("Columns", { ratio: "2:1", col1: [
      card("8D 內容", [c("Tabs", { tabs: "D2 問題描述\nD3 圍堵措施\nD4 根因分析", activeTab: 2,
        tab1: [c("Descriptions", { column: 2, bordered: false, items: "客戶:Nova Semi\n客戶單號:NV-QN-2291\n產品:NV-200 / N5\nLot:N5B1177.3（25 片 × 24 lots）\n現象:WAT Vt 平均高 38mV（規格 ±30mV）\n發現站點:客戶 CP 前 incoming WAT\n首次發現:2026-12-02\n嚴重度:Major" })],
        tab2: [
          c("Alert", { type: "warning", title: "圍堵時限：2026-12-04 10:00（剩 6 小時）", description: "客戶要求 24 小時內提出圍堵與在途庫存篩檢結果。" }),
          c("Table", { csv: "圍堵範圍,數量,處置,狀態\n在製品（同機台 Implant-07）,1840,Hold 待複測,D3 圍堵中\n成品倉庫存,600,全數 WAT 重測,已結案\n已出貨未上線（客戶端）,1200,通知客戶隔離,待客戶確認",
            columns: [{ title: "狀態", type: "status", status: STATUS }], actions: "", size: "small" }),
        ],
        tab3: [c("Text", { type: "secondary", text: "初步方向：Implant-07 於 11/24 PM 後劑量校正偏差。魚骨圖與 5 Why 待 D4 填寫。" })],
      })], { icon: "FileTextOutlined" }),
    ], col2: [
      card("案件資訊", [c("Descriptions", { column: 1, bordered: false, items: "負責人:陳怡君（品保）\nD1 團隊:製程整合、Implant、良率、業務\n客戶要求結案:2026-12-31\n已過天數:3 天" })], { icon: "InfoCircleOutlined" }),
      card("處理紀錄", [c("Timeline", { items: "2026-12-03 09:12|業務轉入客戶來信，開立客訴\n2026-12-03 10:30|D1 團隊成立（4 人）\n2026-12-03 15:00|成品倉 600 片 WAT 重測完成\n2026-12-04 08:45|Implant-07 劑量紀錄調閱中" })], { icon: "HistoryOutlined" }),
    ] }),
    c("Overlay", { id: "ov-assign", title: "指派負責人", kind: "modal", width: 420, okText: "指派", okMessage: "已指派並通知負責人", content: [
      c("Form", { layout: "vertical", fields: [
        c("Select", { label: "負責人", options: "陳怡君（品保）\n王志明（製程整合）\n林建宏（CMP）\n張雅婷（良率）", required: true }),
        c("DatePicker", { label: "本階段完成期限" }),
        c("TextArea", { label: "備註", rows: 2 }),
      ] }),
    ] }),
    c("Overlay", { id: "ov-submit", title: "提交 8D 報告給客戶", kind: "modal", width: 560, okText: "送出", okMessage: "8D 報告已寄送給 Nova Semi", okLinkTo: P.list, content: [
      c("Alert", { type: "info", title: "目前完成到 D3，將以「中期報告」送出" }),
      c("Checkbox", { label: "附件", options: "8D 報告 PDF\nWAT 重測數據\n圍堵清單", checked: "8D 報告 PDF\nWAT 重測數據\n圍堵清單", vertical: true }),
      c("TextArea", { label: "給客戶的說明", rows: 3, placeholder: "Dear Nova Semi Quality team, ..." }),
    ] }),
  ],
};
await call("update_page", { baseVersion: 1, projectId: pid, pageId: P.detail, data: detail, summary: "建立 8D 詳情頁與兩個彈窗", author: AUTHOR });

// 6. RMA 退貨
const rma = {
  root: { props: { title: "RMA 退貨" } },
  content: [
    c("PageHeader", { breadcrumb: "品質 / RMA 退貨", title: "RMA 退貨與補片", subtitle: "客訴確認後的退貨、報廢與補片排程", actions: [btn("建立 RMA", { color: "primary", variant: "solid", icon: "PlusOutlined", opens: "ov-new-rma" })] }),
    c("Grid", { columns: 3, items: [
      stat("處理中 RMA", "6", { suffix: "張", icon: "InboxOutlined" }),
      stat("待補片", "1,050", { suffix: "片", icon: "ClockCircleOutlined", trend: "up", trendGood: "down", trendText: "+600 片 vs 上週" }),
      stat("本季退貨金額", "$412K", { icon: "DollarOutlined", trend: "down", trendGood: "down", trendText: "-8% vs 上季" }),
    ] }),
    c("Table", {
      title: "RMA 清單", search: true,
      csv: "RMA 單號,客訴單號,客戶,退回片數,處置,補片 Lot,預計補片日,進度,狀態\nRMA-2412-006,CMP-2412-027,Nova Semi,600,報廢＋補片,N5B1201.1,2026-12-22,20,處理中\nRMA-2412-004,CMP-2411-012,Helix Mobile,450,補片,N4A3355.2,2026-12-15,65,處理中\nRMA-2411-009,CMP-2411-019,Orion Auto,75,重工,—,2026-12-09,90,待驗收\nRMA-2411-003,CMP-2410-044,Lumina AI,300,報廢＋補片,N3A2311.1,2026-11-20,100,完成",
      columns: [{ title: "進度", type: "progress" }, { title: "狀態", type: "status", filter: "select", status: { 處理中: "processing", 待驗收: "warning", 完成: "success" } }, { title: "客訴單號", type: "link", linkTo: P.detail }],
      actions: "檢視,驗收|待驗收",
    }),
    c("Overlay", { id: "ov-new-rma", title: "建立 RMA", kind: "drawer", width: 560, okText: "建立", okMessage: "RMA-2412-007 已建立，已通知倉儲收貨", content: [
      c("Form", { layout: "vertical", columns: 2, fields: [
        c("Select", { label: "關聯客訴", options: "CMP-2412-031\nCMP-2412-027\nCMP-2411-019", required: true }),
        c("InputNumber", { label: "退回片數", suffix: "片" }),
        c("Radio", { label: "處置方式", options: "重工\n報廢＋補片\n補片\n折讓", value: "報廢＋補片", optionType: "button" }),
        c("DatePicker", { label: "預計補片日" }),
      ] }),
      c("TextArea", { label: "說明", rows: 3 }),
    ] }),
  ],
};
await call("update_page", { baseVersion: 1, projectId: pid, pageId: P.rma, data: rma, summary: "建立 RMA 頁", author: AUTHOR });

console.log(`\n完成：${BASE}/p/${pid}/${P.dash}`);
await client.close();
