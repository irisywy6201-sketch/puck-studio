// Builds a complete wafer-foundry supply-chain prototype (D2S, O2C, O2D) through the Puck Studio REST API.
// Usage:  node examples/wafer-scm.mjs [http://localhost:3001] [--force]
// Re-running updates the same project in place; --force overwrites pages someone else edited.
// All customers, products and numbers are fictional.

const urlArg = process.argv.slice(2).find((a) => !a.startsWith("--"));
const API = (urlArg || process.env.STUDIO_URL || "http://localhost:3001") + "/api";
const AUTHOR = "SCM 範例腳本";

async function call(method, path, body = undefined) {
  const res = await fetch(API + path, {
    method,
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify({ ...body, author: AUTHOR }) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(json)}`);
  return json;
}

const c = (type, props = {}) => ({ type, props });
const csv = (...rows) => rows.map((r) => (Array.isArray(r) ? r.join(",") : r)).join("\n");
// PageHeader.actions only accepts Button / Dropdown / Flex / Search, so other controls are wrapped in a Flex.
const ALLOWED_ACTIONS = ["Button", "Dropdown", "Flex", "Search"];
const header = (breadcrumb, title, subtitle, actions = [], backTo = "") =>
  c("PageHeader", { breadcrumb, title, subtitle, backTo, actions: actions.map((a) => (ALLOWED_ACTIONS.includes(a.type) ? a : c("Flex", { items: [a] }))) });
const btn = (text, icon = "", extra = {}) => c("Button", { text, icon, ...extra });
const ghost = (text, icon = "", extra = {}) => c("Button", { text, icon, color: "default", variant: "outlined", ...extra });
const stat = (title, value, extra = {}) => c("Statistic", { title, value, ...extra });
const card = (title, content, extra = {}) => c("Card", { title, content, ...extra });
const table = (props) => c("Table", { actions: "", size: "small", ...props });
const filters = (...fields) => c("Section", { padding: 16, content: [c("Form", { layout: "inline", fields: [...fields, btn("查詢", "SearchOutlined"), ghost("重設")] })] });
const sel = (label, options, extra = {}) => c("Select", { label, options, placeholder: "全部", ...extra });
// Real popup / drawer, opened by a Button whose `opens` is this id.
const overlay = (id, title, kind, content, extra = {}) => c("Overlay", { id, title, kind, content, width: kind === "drawer" ? 560 : 520, okText: "確定", cancelText: "取消", ...extra });
const form = (...fields) => c("Form", { layout: "vertical", fields });

// Status colors that the built-in word list doesn't know.
const S = {
  lot: { 正常: "success", Hold: "error", 延遲風險: "warning", "Hot Lot": "magenta", 已產出: "default" },
  gap: { 短缺: "error", 緊繃: "warning", 平衡: "success", 過剩: "cyan" },
  load: { 超載: "error", 緊繃: "warning", 正常: "success", 閒置: "default" },
  fc: { 已確認: "success", 待確認: "processing", 波動異常: "warning", 未提交: "error" },
  so: { 待承諾: "processing", 已承諾: "success", 部分承諾: "warning", 變更中: "purple", 無法承諾: "error" },
  conf: { 高: "success", 中: "warning", 低: "error" },
  tier: { "Tier 1": "gold", "Tier 2": "cyan", "Tier 3": "default" },
  cr: { "Pull-in": "purple", "Push-out": "cyan", 取消: "error", 數量變更: "gold" },
  sev: { 高: "error", 中: "warning", 低: "default" },
  ship: { 待包裝: "default", "待 OQC": "processing", 待報關: "warning", 在途: "processing", 已簽收: "success" },
  src: { "在製 WIP": "processing", 已規劃投片: "cyan", "Die Bank": "success", 新投片: "warning" },
};

// ===================================================================== pages

const pages = {};

function controlTower(p) {
  return {
    root: { props: { title: "供應鏈控制塔" } },
    content: [
      header("首頁 / 控制塔", "供應鏈控制塔", "資料截至 2026-12-06 08:00 · 2026-W49", [c("Segmented", { options: "本週\n本月\n本季" }), ghost("匯出週報", "DownloadOutlined")]),
      c("Alert", { type: "warning", title: "2027 Q1 N3 產能缺口 1,200 片，影響 3 張已承諾訂單", description: "Lumina AI、Nova Semi 的需求超過 Fab 18A EUV 可用產能。S&OP 會議 12/10 前需完成分配決議。" }),
      c("Grid", {
        columns: 3,
        items: [
          stat("預測準確度（1-MAPE，M-1）", "87.4", { suffix: "%", trend: "up", trendText: "+1.6 pt vs 上月", icon: "LineChartOutlined" }),
          stat("產能利用率（全廠）", "96.2", { suffix: "%", trend: "up", trendText: "+0.8 pt vs 上週", icon: "DatabaseOutlined" }),
          stat("訂單 48 小時內承諾率", "85.1", { suffix: "%", trend: "down", trendText: "-4.2 pt vs 上週", icon: "AuditOutlined" }),
          stat("準時交貨率 OTD（承諾日）", "94.8", { suffix: "%", trend: "up", trendText: "+1.1 pt vs 上月", icon: "CarOutlined" }),
          stat("在製片數 WIP", "48,320", { suffix: "片", icon: "ProjectOutlined", trend: "up", trendGood: "up", trendText: "+2.3% vs 上週" }),
          stat("開啟中異常", "12", { suffix: "件", trend: "down", trendGood: "down", trendText: "-3 件 vs 上週", icon: "WarningOutlined" }),
        ],
      }),
      c("Columns", {
        ratio: "2:1",
        col1: [
          card("供需缺口（2027 Q1，依製程，片）", [
            table({
              csv: csv("製程,需求,可供給,缺口,滿足率,狀態", "N3,18400,17200,-1200,93.5%,短缺", "N5,22600,22100,-500,97.8%,緊繃", "N7,15800,16900,1100,100%,過剩", "N16,9200,9200,0,100%,平衡", "N28,12500,12900,400,100%,平衡"),
              columns: [{ title: "製程", type: "link" }, { title: "狀態", type: "status", status: S.gap }],
              rowLink: p.balance,
            }),
          ], { icon: "BarChartOutlined", extra: "查看供需平衡" }),
        ],
        col2: [
          card("端到端流程健康度", [
            c("Text", { text: "D2S · 客戶預測提交完整度", type: "secondary", size: 13 }),
            c("Progress", { percent: 90, status: "active" }),
            c("Text", { text: "O2C · 48 小時內完成承諾", type: "secondary", size: 13 }),
            c("Progress", { percent: 85, color: "#faad14" }),
            c("Text", { text: "O2D · 準時交貨（OTD）", type: "secondary", size: 13 }),
            c("Progress", { percent: 95, status: "success" }),
          ], { icon: "ThunderboltOutlined" }),
        ],
      }),
      c("Columns", {
        ratio: "1:1",
        col1: [
          card("待我處理", [
            table({
              csv: csv("類型,單號,說明,期限,狀態", "訂單承諾,SO-2612-0087,Lumina AI N3 2400 片,2026-12-07,待承諾", "變更申請,CR-2612-014,Nova Semi Pull-in 2 週,2026-12-08,待評估", "分配核准,AL-2027Q1-N3,N3 缺口分配提案,2026-12-10,待核准", "異常,EX-2612-031,LT24A0157.1 Q-Time Hold,2026-12-06,處理中"),
              columns: [{ title: "類型", type: "status", status: { 訂單承諾: "processing", 變更申請: "purple", 分配核准: "gold", 異常: "error" } }, { title: "單號", type: "link" }, { title: "狀態", type: "status", status: { 待核准: "warning", 待評估: "warning" } }],
              actions: "處理",
            }),
          ], { icon: "BellOutlined" }),
        ],
        col2: [
          card("每週投片量 Wafer Start（千片）", [c("MiniBarChart", { title: "", data: "W44,11.2\nW45,11.8\nW46,12.1\nW47,11.5\nW48,12.6\nW49,12.9\nW50 計畫,13.2", height: 210, color: "#2f54eb" })], { icon: "BarChartOutlined" }),
        ],
      }),
    ],
  };
}

function forecast(p) {
  return {
    root: { props: { title: "客戶需求預測" } },
    content: [
      header("D2S / 客戶需求預測", "客戶需求預測 Forecast", "版本 2026-W49 · 13 個月滾動 · 單位：12 吋約當片", [ghost("匯入預測", "UploadOutlined"), btn("發布需求版本", "SendOutlined")]),
      c("Alert", { type: "info", title: "凍結期 Frozen Zone：2026-W50 ~ W53", description: "凍結期內的需求不可直接修改，請改走「訂單變更申請」流程。" }),
      // Version / period are "query" parameters (reload data); customer / node filters live on the table toolbar.
      c("Section", { padding: 16, content: [c("Form", { layout: "inline", fields: [sel("比較版本", "2026-W48\n2026-W47\n2026-W44（月版）", { placeholder: "2026-W48" }), c("DatePicker", { label: "需求月份", picker: "month", range: true }), btn("重新計算差異", "ReloadOutlined", { color: "default", variant: "outlined" })] })] }),
      c("Grid", {
        columns: 4,
        items: [
          stat("本版總需求（13 個月）", "412,600", { suffix: "片", icon: "LineChartOutlined" }),
          stat("較上版差異", "+3.8", { suffix: "%", trend: "up" }),
          stat("客戶提交率", "18 / 20", { icon: "TeamOutlined" }),
          stat("波動 > 20% 項目", "7", { suffix: "項", trend: "up", trendGood: "down", trendText: "+2 項", icon: "WarningOutlined", color: "#fa8c16" }),
        ],
      }),
      card("", [
        c("Tabs", {
          tabs: "客戶 × 製程\n版本差異\n提交狀態",
          tab1: [
            table({
              csv: csv(
                "客戶,製程,產品,2027-01,2027-02,2027-03,Q1 合計,較上版,狀態",
                "Lumina AI,N3,LMA-GPU01|AI 加速器,2600,2800,3000,8400,+18.2%,波動異常",
                "Lumina AI,N5,LMA-NPU02|邊緣推論,1500,1500,1600,4600,+2.1%,已確認",
                "Nova Semi,N3,NVS-AP7|手機 AP,3100,3200,3300,9600,+6.4%,待確認",
                "Apex Micro,N7,APX-SW9|網通交換器,1900,1800,1800,5500,-4.2%,已確認",
                "Orion Auto,N16,ORA-MCU5|車用 MCU,2200,2300,2300,6800,+1.0%,已確認",
                "Helix RF,N28,HLX-RF3|RF 收發器,1300,1200,1000,3500,-22.5%,波動異常",
                "Vega Logic,N5,VGL-FPGA4|FPGA,—,—,—,0,—,未提交",
              ),
              columns: [
                { title: "客戶", fixed: "left", filter: "select", toolbar: true },
                { title: "製程", filter: "select", toolbar: true },
                { title: "產品", type: "twoline", filter: "search" },
                { title: "Q1 合計", sortable: true },
                { title: "較上版", type: "percent", sortable: true },
                { title: "狀態", type: "status", status: S.fc, filterable: true },
              ],
              actions: "確認|待確認,調整,歷史版本",
              actionsTitle: "",
              bordered: true,
              sticky: true,
            }),
          ],
          tab2: [
            table({
              csv: csv("客戶,製程,月份,W48 版,W49 版,差異,差異率,客戶說明", "Lumina AI,N3,2027-03,2400,3000,600,+25.0%,新產品提前量產", "Helix RF,N28,2027-03,1400,1000,-400,-28.6%,終端需求下修", "Nova Semi,N3,2027-02,2900,3200,300,+10.3%,旗艦機拉貨"),
              columns: [{ title: "差異率", type: "percent", sortable: true }, { title: "客戶說明", ellipsis: true, width: 180 }],
              actions: "標記已審閱",
            }),
          ],
          tab3: [
            table({
              csv: csv("客戶,業務窗口,截止時間,提交時間,完整度,狀態", "Lumina AI,陳美玲,2026-12-04,2026-12-03,100,已確認", "Nova Semi,林大華,2026-12-04,2026-12-04,92,待確認", "Helix RF,王小明,2026-12-04,2026-12-05,100,波動異常", "Vega Logic,張志豪,2026-12-04,—,0,未提交"),
              columns: [{ title: "完整度", type: "progress" }, { title: "業務窗口", type: "user" }, { title: "狀態", type: "status", status: S.fc }],
              actions: "催繳|未提交,查看",
            }),
          ],
        }),
      ]),
    ],
  };
}

function capacity(p) {
  return {
    root: { props: { title: "產能規劃" } },
    content: [
      header("D2S / 產能規劃", "產能規劃 Capacity Planning", "依 Fab × 製程 × 月 · 單位：千片／月（12 吋約當）", [c("Segmented", { options: "月\n季" }), btn("執行 RCCP 模擬", "ThunderboltOutlined", { opens: "ov-rccp" })]),
      c("Grid", {
        columns: 4,
        items: [
          stat("可用產能（2027 Q1）", "438", { suffix: "K 片", icon: "DatabaseOutlined" }),
          stat("已規劃負荷", "421", { suffix: "K 片" }),
          stat("平均利用率", "96.2", { suffix: "%", trend: "up" }),
          stat("瓶頸機台群", "3", { suffix: "群", icon: "WarningOutlined", color: "#cf1322" }),
        ],
      }),
      c("Columns", {
        ratio: "2:1",
        col1: [card("N3 負荷（千片，Fab 18A）", [c("MiniBarChart", { title: "", data: "2026-12,5.6\n2027-01,6.0\n2027-02,6.2\n2027-03,6.5\n2027-04,6.1\n2027-05,5.9", height: 200, color: "#cf1322" }), c("Text", { text: "可用產能上限 5.8 千片／月（EUV 曝光機群限制）", type: "danger", size: 13 })], { icon: "BarChartOutlined" })],
        col2: [card("瓶頸機台群", [c("List", { items: "EUV 曝光機（Fab 18A）|利用率 99.1% · 6 台 · 下次 PM 01/12\nALD 原子層沉積（Fab 18A）|利用率 97.4% · 14 台\nCMP 化學機械研磨（Fab 15B）|利用率 95.8% · 22 台", avatar: false, actions: "" })], { icon: "ToolOutlined" })],
      }),
      card("產能負荷明細", [
        table({
          csv: csv(
            "Fab,製程,月份,可用產能,規劃負荷,利用率,缺口,狀態",
            "Fab 18A,N3,2027-01,5800,6000,103.4%,-200,超載",
            "Fab 18A,N3,2027-02,5800,6200,106.9%,-400,超載",
            "Fab 18A,N5,2027-01,7600,7400,97.4%,200,緊繃",
            "Fab 15B,N7,2027-01,6200,5300,85.5%,900,正常",
            "Fab 12A,N16,2027-01,3400,3100,91.2%,300,正常",
            "Fab 12A,N28,2027-01,4600,3500,76.1%,1100,閒置",
          ),
          columns: [{ title: "Fab", filterable: true }, { title: "製程", filterable: true }, { title: "利用率", sortable: true }, { title: "缺口", sortable: true }, { title: "狀態", type: "status", status: S.load, filterable: true }],
          actions: "模擬,查看機台",
          bordered: true,
        }),
      ], { icon: "TableOutlined", extra: "單位：片" }),
      overlay("ov-rccp", "執行 RCCP 模擬", "drawer", [
        c("Alert", { type: "info", title: "粗略產能規劃（RCCP）", description: "以目前需求版本 2026-W49 對瓶頸機台群做負荷模擬，不會改變正式計畫。" }),
        form(
          c("Input", { label: "情境名稱", placeholder: "例：EUV 加班 +5%", required: true }),
          c("DatePicker", { label: "模擬期間", picker: "month", range: true }),
          c("Select", { label: "Fab", options: "Fab 18A\nFab 15B\nFab 12A", multiple: true, placeholder: "全部" }),
          c("Checkbox", { label: "產能調整", options: "EUV 加班 +5%\nN5 機台轉產 N3\nPM 延後 2 週\n外包 CP 測試", checked: "EUV 加班 +5%", vertical: true }),
          c("Slider", { label: "OEE 假設（%）", min: 70, max: 95, value: 85 }),
        ),
      ], { okText: "開始模擬", okMessage: "模擬已排入佇列，約 3 分鐘完成，完成後會通知你" }),
      c("Collapse", { items: "產能假設|OEE 85%；已扣除計畫保養 PM 與工程驗證 (Eng. lot) 產能 3%。\n約當換算|8 吋 = 0.44 片 12 吋約當；N3 以光罩層數 × 1.35 權重換算。\n資料來源|MES 機台狀態每 4 小時同步；計畫產能來自 IE 每月版本。", ghost: true }),
    ],
  };
}

function balance(p) {
  return {
    root: { props: { title: "供需平衡與分配" } },
    content: [
      header("D2S / 供需平衡與分配", "供需平衡與分配 Allocation", "2027 Q1 · 版本 S&OP-2026-12 · 情境 A（基準）", [c("Dropdown", { text: "切換情境", items: "情境 A：基準\n情境 B：EUV 加班 +5%\n情境 C：N5 轉產 N3" }), btn("送出分配審核", "SendOutlined", { opens: "ov-allocation" })]),
      c("Steps", { items: "需求凍結|W49 版本\n產能確認|RCCP 完成\n缺口分析\n分配提案|進行中\nS&OP 核准|12/10\n發布供給承諾", current: 4, size: "small" }),
      c("Alert", { type: "error", title: "N3 缺口 1,200 片：需依客戶等級（Tier）與長約保障量（LTA）分配", description: "建議：Tier 1 與 LTA 保障量優先滿足，剩餘缺口改分批交貨或建議客戶轉 N5。" }),
      card("供需缺口（依製程）", [
        table({
          csv: csv("製程,需求,可供給,缺口,滿足率,狀態", "N3,18400,17200,-1200,93.5%,短缺", "N5,22600,22100,-500,97.8%,緊繃", "N7,15800,16900,1100,100%,過剩", "N16,9200,9200,0,100%,平衡", "N28,12500,12900,400,100%,平衡"),
          columns: [{ title: "缺口", sortable: true }, { title: "狀態", type: "status", status: S.gap }],
        }),
      ], { icon: "BarChartOutlined" }),
      card("N3 分配提案", [
        table({
          csv: csv(
            "客戶,等級,LTA 保障量,需求,建議分配,滿足率,差額,依據",
            "Lumina AI,Tier 1,6000,8400,7800,92.9%,-600,LTA 全額＋歷史準確度 91%",
            "Nova Semi,Tier 1,8000,9600,9400,97.9%,-200,LTA 全額",
            "Apex Micro,Tier 2,0,400,0,0%,-400,建議轉 N5（已有 N5 認證）",
          ),
          columns: [{ title: "客戶", fixed: "left" }, { title: "等級", type: "status", status: S.tier }, { title: "滿足率", sortable: true }, { title: "依據", ellipsis: true, width: 220 }],
          actions: "調整,查看訂單",
          selectable: true,
          batchActions: "核准,退回重算",
          preselect: 2,
          bordered: true,
        }),
      ], { icon: "AuditOutlined" }),
      c("Columns", {
        ratio: "1:1",
        col1: [card("分配原則", [c("Descriptions", { title: "", items: "優先序:Tier 1 > LTA 保障量 > 預測準確度 > 下單先後\n保留產能:每製程保留 2% 給工程批與客退重工\n凍結期:已承諾訂單不重新分配\n核准層級:缺口 > 500 片需 S&OP 委員會核准", column: 1, bordered: true })])],
        col2: [card("S&OP 決議", [c("TextArea", { label: "決議備註", placeholder: "例：同意情境 B，EUV 加班 2 週，Apex Micro 轉 N5…", rows: 5 }), c("Flex", { justify: "flex-end", items: [ghost("儲存草稿"), btn("提交決議", "", { opens: "ov-allocation" })] })])],
      }),
      overlay("ov-allocation", "送出 N3 分配審核", "modal", [
        c("Descriptions", { title: "", items: "分配版本:S&OP-2026-12 · 情境 A\n缺口:1,200 片（N3，2027 Q1）\n影響客戶:Lumina AI、Nova Semi、Apex Micro\n核准層級:S&OP 委員會（缺口 > 500 片）", column: 1, bordered: true }),
        c("Select", { label: "審核人", options: "供應鏈副總 王大同\n業務副總 李美華\n廠務處長 陳志明", multiple: true, placeholder: "請選擇", required: true }),
        c("TextArea", { label: "給審核人的說明", rows: 3, placeholder: "例：建議 Apex Micro 轉 N5，已取得客戶口頭同意" }),
      ], { okText: "送出審核", okMessage: "已送出審核，S&OP 委員會將於 12/10 會議決議" }),
    ],
  };
}

function orders(p) {
  return {
    root: { props: { title: "晶圓訂單" } },
    content: [
      header("O2C / 晶圓訂單", "晶圓訂單 Wafer Orders", "236 張未結訂單 · 待承諾 18 張（SLA 48 小時）", [ghost("批次匯入", "ImportOutlined"), btn("新增訂單", "PlusOutlined", { opens: "ov-new-order" })]),
      c("Section", {
        padding: 16,
        content: [
          table({
            title: "未結訂單",
            search: true,
            searchPlaceholder: "搜尋訂單號 / 客戶 / 產品",
            csv: csv(
              "訂單號,客戶,產品,數量,客戶需求日,承諾交期,差異天數,接單時間,狀態",
              "SO-2612-0087,Lumina AI,LMA-GPU01|N3 · Tier 1,2400,2027-02-15,—,—,2026-12-05,待承諾",
              "SO-2612-0081,Nova Semi,NVS-AP7|N3 · Tier 1,3200,2027-02-01,2027-02-01,0,2026-12-02,已承諾",
              "SO-2612-0079,Apex Micro,APX-SW9|N7 · Tier 2,1800,2027-01-20,2027-01-27,7,2026-12-01,部分承諾",
              "SO-2611-0254,Orion Auto,ORA-MCU5|N16 · Tier 1,2300,2027-01-10,2027-01-10,0,2026-11-26,變更中",
              "SO-2611-0248,Helix RF,HLX-RF3|N28 · Tier 3,1000,2027-01-05,—,—,2026-11-25,無法承諾",
              "SO-2611-0240,Lumina AI,LMA-NPU02|N5 · Tier 1,1500,2026-12-28,2026-12-30,2,2026-11-22,已承諾",
            ),
            columns: [
              { title: "訂單號", type: "link", fixed: "left", filter: "search" },
              { title: "客戶", filter: "select", toolbar: true },
              { title: "產品", type: "twoline", filter: "search" },
              { title: "數量", sortable: true },
              { title: "客戶需求日", sortable: true },
              { title: "差異天數", type: "number", sortable: true },
              { title: "狀態", type: "status", status: S.so, filter: "select", toolbar: true },
            ],
            rowLink: p.commit,
            actions: "承諾|待承諾,查看,申請變更|已承諾,追蹤 WIP|已承諾",
            selectable: true,
            batchActions: "批次 ATP 檢查,匯出",
            pagination: true,
            total: 236,
            size: "middle",
          }),
        ],
      }),
      overlay("ov-new-order", "新增晶圓訂單", "drawer", [
        c("Form", {
          layout: "vertical",
          columns: 2,
          fields: [
            c("Select", { label: "客戶", options: "Lumina AI\nNova Semi\nApex Micro\nOrion Auto\nHelix RF", placeholder: "請選擇", required: true }),
            c("Select", { label: "產品", options: "LMA-GPU01（N3）\nLMA-NPU02（N5）\nNVS-AP7（N3）", placeholder: "請選擇", required: true }),
            c("InputNumber", { label: "數量", suffix: "片", min: 25, max: 50000, placeholder: "25 的倍數" }),
            c("DatePicker", { label: "客戶需求日" }),
            c("Select", { label: "長約（LTA）", options: "LTA-2026-LMA\nLTA-2026-NVS\n無", placeholder: "請選擇" }),
            c("Select", { label: "交貨地點", options: "ASE 高雄\nSPIL 台中\nAmkor 新竹", placeholder: "請選擇" }),
          ],
        }),
        c("TextArea", { label: "客戶 PO 備註", rows: 3 }),
        c("Upload", { label: "客戶 PO 檔案", mode: "button", text: "上傳 PO" }),
      ], { okText: "建立並執行 ATP 檢查", okMessage: "已建立 SO-2612-0087，ATP 檢查完成", okLinkTo: p.commit }),
    ],
  };
}

function commit(p) {
  return {
    root: { props: { title: "訂單承諾 SO-2612-0087" } },
    content: [
      header("O2C / 晶圓訂單 / SO-2612-0087", "訂單承諾 SO-2612-0087", "Lumina AI · LMA-GPU01 · N3 · 2,400 片", [ghost("退回業務", "ArrowLeftOutlined", { opens: "ov-reject" }), c("Dropdown", { text: "更多", items: "通知客戶\n建立變更申請\n列印承諾書" }), btn("確認承諾", "CheckOutlined", { opens: "ov-commit" })], p.orders),
      c("Steps", { items: "訂單接收|12/05 10:20\n資料檢核|Mask、規格 OK\nATP / CTP 檢查|完成\n承諾提案|請選擇方案\n客戶確認", current: 4, size: "small" }),
      c("Columns", {
        ratio: "1:1",
        col1: [card("訂單資訊", [c("Descriptions", { title: "", items: "客戶:Lumina AI（Tier 1）\n產品:LMA-GPU01\n製程:N3 · 12 吋 · 72 層光罩\nMask Set:MS-LMA-0412（已入庫）\n數量:2,400 片\n客戶需求日:2027-02-15\n長約:LTA-2026-LMA（保障 6,000 片／季）\n業務窗口:陳美玲", column: 1, bordered: false })], { icon: "FileTextOutlined" })],
        col2: [
          card("ATP / CTP 檢查結果", [
            c("Alert", { type: "warning", title: "需求日無法全數滿足", description: "02-15 前可承諾 1,800 片（ATP），其餘 600 片最早 03-08（CTP，需新投片）。" }),
            c("Grid", { columns: 3, items: [stat("ATP 可承諾", "1,800", { suffix: "片", card: false }), stat("CTP 補足", "600", { suffix: "片", card: false }), stat("最早全數交期", "03-08", { card: false, color: "#fa8c16" })] }),
          ], { icon: "ThunderboltOutlined" }),
        ],
      }),
      card("承諾方案", [
        c("Tabs", {
          tabs: "方案 A：分批交貨（建議）\n方案 B：整批延後\n方案 C：Hot Lot 插單",
          tab1: [
            table({
              csv: csv("批次,數量,供給來源,投片週,預計產出,承諾交期,信心度", "第 1 批,1800,在製 WIP 1200 + Die Bank 600,—,2027-02-08,2027-02-15,高", "第 2 批,600,新投片,2026-W51,2027-03-01,2027-03-08,中"),
              columns: [{ title: "信心度", type: "status", status: S.conf }],
            }),
          ],
          tab2: [table({ csv: csv("批次,數量,供給來源,投片週,預計產出,承諾交期,信心度", "整批,2400,在製 WIP + 新投片,2026-W51,2027-03-01,2027-03-08,高"), columns: [{ title: "信心度", type: "status", status: S.conf }] })],
          tab3: [
            c("Alert", { type: "error", title: "需排擠其他訂單", description: "Hot Lot 會讓 Nova Semi SO-2612-0081 延後 4 天，需業務主管與 Nova Semi 同意，並加收插單費。" }),
            table({ csv: csv("批次,數量,供給來源,投片週,預計產出,承諾交期,信心度", "整批,2400,Hot Lot 新投片,2026-W50,2027-02-10,2027-02-15,低"), columns: [{ title: "信心度", type: "status", status: S.conf }] }),
          ],
        }),
      ], { icon: "SolutionOutlined" }),
      c("Columns", {
        ratio: "2:1",
        col1: [
          card("供給來源追溯 Pegging", [
            table({
              csv: csv("來源,Lot / 計畫,Fab,數量,可用日,類型", "LT24A0157.1,LMA-GPU01 · BEOL 58/72,Fab 18A,25,2027-01-18,在製 WIP", "LT24A0162.1~0209.1,48 批,Fab 18A,1175,2027-02-05,在製 WIP", "DB-LMA-0098,Die Bank,Fab 18A,600,2026-12-20,Die Bank", "WS-2651-LMA,W51 投片計畫,Fab 18A,600,2027-03-01,新投片"),
              columns: [{ title: "來源", type: "link", linkTo: p.lot }, { title: "類型", type: "status", status: S.src }],
            }),
          ], { icon: "LinkOutlined" }),
        ],
        col2: [card("處理紀錄", [c("Timeline", { items: "12/05 10:20|業務 陳美玲 建立訂單\n12/05 10:22|系統 資料檢核通過\n12/05 14:05|ATP 檢查：可承諾 1,800 片\n12/06 09:10|計畫員 林大華 提出方案 A" })], { icon: "HistoryOutlined" })],
      }),
      overlay("ov-commit", "確認承諾 SO-2612-0087", "modal", [
        c("Alert", { type: "warning", title: "承諾後即對客戶生效", description: "承諾交期會寫入 ERP 並發送給客戶，之後修改需走變更申請。" }),
        table({
          csv: csv("批次,數量,承諾交期,信心度", "第 1 批,1800,2027-02-15,高", "第 2 批,600,2027-03-08,中"),
          columns: [{ title: "信心度", type: "status", status: S.conf }],
          bordered: true,
        }),
        c("Checkbox", { label: "", options: "同時通知客戶（Lumina AI）\n同時通知業務（陳美玲）", checked: "同時通知客戶（Lumina AI）\n同時通知業務（陳美玲）", vertical: true }),
        c("TextArea", { label: "承諾備註（客戶可見）", rows: 2, placeholder: "例：第 2 批需新投片，W51 投片後確認交期" }),
      ], { width: 600, okText: "確認並通知客戶", okMessage: "已承諾 SO-2612-0087（方案 A），已通知 Lumina AI", okLinkTo: p.orders }),
      overlay("ov-reject", "退回業務", "modal", [
        c("Select", { label: "退回原因", options: "規格資料不完整\nMask Set 未入庫\n超出 LTA 保障量，需業務協商\n其他", placeholder: "請選擇", required: true }),
        c("TextArea", { label: "說明", rows: 3, placeholder: "給業務的補充說明" }),
      ], { width: 420, okText: "退回", danger: true, okMessage: "已退回給業務 陳美玲", okLinkTo: p.orders }),
    ],
  };
}

function changes(p) {
  return {
    root: { props: { title: "訂單變更申請" } },
    content: [
      header("O2C / 訂單變更申請", "訂單變更申請", "Pull-in／Push-out／數量變更／取消", [btn("新增變更申請", "PlusOutlined", { opens: "ov-new-cr" })]),
      c("Grid", { columns: 4, items: [stat("待處理", "9", { suffix: "件", icon: "ClockCircleOutlined" }), stat("Pull-in", "5", { suffix: "件", color: "#722ed1" }), stat("Push-out", "3", { suffix: "件", color: "#13c2c2" }), stat("平均回覆時間", "31", { suffix: "小時", trend: "down", trendGood: "down", trendText: "-6h vs 上月", icon: "HistoryOutlined" })] }),
      c("Alert", { type: "info", title: "變更規則", description: "凍結期（4 週內）的 Pull-in 需 CTP 檢查與業務主管核准；已投片的取消依合約收取在製費用。" }),
      card("", [
        table({
          csv: csv(
            "申請單,訂單號,客戶,類型,原交期,申請交期,數量,影響評估,狀態",
            "CR-2612-014,SO-2611-0254,Orion Auto,Pull-in,2027-01-10,2026-12-27,2300,需 Hot Lot 600 片；影響 2 張訂單,待評估",
            "CR-2612-012,SO-2612-0081,Nova Semi,數量變更,2027-02-01,2027-02-01,3200 → 3600,N3 缺口擴大 400 片,待核准",
            "CR-2612-010,SO-2611-0248,Helix RF,Push-out,2027-01-05,2027-02-20,1000,釋出 N28 產能 1000 片,已核准",
            "CR-2612-008,SO-2611-0233,Apex Micro,取消,2027-01-15,—,600,已投片 200 片，收取在製費,已拒絕",
          ),
          columns: [
            { title: "申請單", type: "link", fixed: "left" },
            { title: "訂單號", type: "link", linkTo: p.commit },
            { title: "類型", type: "status", status: S.cr, filter: "select", toolbar: true },
            { title: "客戶", filter: "select", toolbar: true },
            { title: "數量", type: "text" },
            { title: "影響評估", ellipsis: true, width: 220 },
            { title: "狀態", type: "status", status: { 待評估: "processing", 待核准: "warning" }, filterable: true },
          ],
          actions: "評估影響|待評估,核准|待核准,駁回|待核准,查看",
          search: true,
          searchPlaceholder: "搜尋申請單 / 訂單號 / 影響評估",
          pagination: true,
          total: 42,
        }),
      ]),
      overlay("ov-new-cr", "新增訂單變更申請", "drawer", [
        form(
          c("Select", { label: "訂單號", options: "SO-2612-0081（Nova Semi）\nSO-2611-0254（Orion Auto）\nSO-2611-0240（Lumina AI）", placeholder: "搜尋訂單", required: true }),
          c("Radio", { label: "變更類型", options: "Pull-in\nPush-out\n數量變更\n取消", value: "Pull-in", optionType: "button" }),
          c("DatePicker", { label: "申請交期" }),
          c("InputNumber", { label: "變更後數量", suffix: "片", min: 0, max: 50000 }),
          c("TextArea", { label: "客戶原因", rows: 3, placeholder: "例：終端客戶提前量產" }),
        ),
        c("Alert", { type: "info", title: "送出後會自動執行 CTP 影響評估", description: "凍結期內的 Pull-in 需要業務主管核准。" }),
      ], { okText: "送出並評估影響", okMessage: "已建立 CR-2612-015，影響評估約 10 分鐘完成" }),
    ],
  };
}

function wip(p) {
  return {
    root: { props: { title: "WIP 追蹤" } },
    content: [
      header("O2D / WIP 追蹤", "WIP 追蹤 Lot Tracking", "在製 1,284 批 · 48,320 片 · MES 同步 08:00", [ghost("匯出", "DownloadOutlined")]),
      c("Grid", { columns: 4, items: [stat("在製批數", "1,284", { icon: "ProjectOutlined" }), stat("Hold 批數", "23", { trend: "down", trendGood: "down", trendText: "-4 批 vs 昨日", color: "#cf1322", icon: "WarningOutlined" }), stat("平均 Cycle Time（N3）", "92.4", { suffix: "天" }), stat("本週預計產出", "9,840", { suffix: "片", trend: "up" })] }),
      c("Columns", {
        ratio: "2:1",
        col1: [card("依站點分佈（千片）", [c("MiniBarChart", { title: "", data: "投片,4.2\nFEOL,14.8\nMOL,8.1\nBEOL,15.6\nCP 測試,3.4\nDie Bank,2.2", height: 160, color: "#13c2c2" })], { icon: "BarChartOutlined" })],
        col2: [card("Hold 原因", [c("List", { items: "Q-Time 超時|9 批\nSPC 異常|6 批\n機台當機|5 批\n客戶工程確認|3 批", avatar: false, actions: "" })], { icon: "WarningOutlined" })],
      }),
      c("Section", {
        padding: 0,
        background: "",
        content: [
          card("Lot 清單", [
            table({
              csv: csv(
                "Lot ID,客戶,產品,片數,目前站點,進度,預計產出,承諾交期,狀態",
                "LT24A0157.1,Lumina AI,LMA-GPU01|N3,25,M7 蝕刻|BEOL · 58/72 層,80,2027-01-18,2027-01-15,Hold",
                "LT24A0158.1,Lumina AI,LMA-GPU01|N3,25,M8 微影|BEOL · 61/72 層,85,2027-01-14,2027-01-15,正常",
                "LT24A0131.1,Nova Semi,NVS-AP7|N3,25,Poly 閘極|FEOL · 22/72 層,31,2027-02-20,2027-02-01,延遲風險",
                "LT24B0044.1,Orion Auto,ORA-MCU5|N16,25,CP 測試|晶圓針測,96,2026-12-12,2026-12-15,Hot Lot",
                "LT24B0020.1,Apex Micro,APX-SW9|N7,25,Die Bank|待出貨,100,2026-12-05,2026-12-10,已產出",
              ),
              columns: [
                { title: "Lot ID", type: "link", fixed: "left", filter: "search" },
                { title: "客戶", filter: "select", toolbar: true },
                { title: "產品", type: "twoline" },
                { title: "目前站點", type: "twoline" },
                { title: "進度", type: "progress", sortable: true },
                { title: "預計產出", sortable: true },
                { title: "狀態", type: "status", status: S.lot, filter: "select", toolbar: true, fixed: "right" },
              ],
              search: true,
              searchPlaceholder: "搜尋 Lot ID / 產品 / 站點",
              rowLink: p.lot,
              pagination: true,
              total: 1284,
              pageSize: 20,
            }),
          ], { icon: "UnorderedListOutlined" }),
        ],
      }),
    ],
  };
}

function lot(p) {
  return {
    root: { props: { title: "Lot LT24A0157.1" } },
    content: [
      header("O2D / WIP 追蹤 / LT24A0157.1", "Lot LT24A0157.1", "Lumina AI · LMA-GPU01 · N3 · 25 片 · Fab 18A", [ghost("聯絡 PE", "MessageOutlined"), btn("申請解除 Hold", "UnlockOutlined", { color: "danger", variant: "solid", opens: "ov-release" })], p.wip),
      c("Alert", { type: "error", title: "Q-Time 超時 Hold（12/06 03:40）", description: "M7 蝕刻後到濕式清洗等待 6.5 小時（上限 6 小時）。待製程工程師（PE）判定是否需重工；預計交期 +3 天。" }),
      c("Steps", { items: "投片|10/02\nFEOL|完成\nMOL|完成\nBEOL|58 / 72 層\nCP 測試\nDie Bank\n出貨", current: 4, size: "small" }),
      c("Grid", { columns: 4, items: [stat("進度", "80", { suffix: "%" }), stat("預計產出", "01-18", { color: "#fa8c16" }), stat("承諾交期", "01-15"), stat("交期差異", "+3", { suffix: "天", trend: "up", trendGood: "down", trendText: "晚於承諾", color: "#cf1322" })] }),
      card("", [
        c("Tabs", {
          tabs: "站點歷程\n品質與良率\n關聯訂單",
          tab1: [
            table({
              csv: csv("站點,機台,進站,出站,等待時間(h),狀態", "M8 濕式清洗,WET-18A-07,—,—,6.5,Hold", "M7 蝕刻,ETCH-18A-21,2026-12-05 19:50,2026-12-05 21:10,1.2,正常", "M7 微影,EUV-18A-03,2026-12-05 13:05,2026-12-05 18:40,4.1,正常", "M6 CMP,CMP-18A-11,2026-12-05 06:30,2026-12-05 08:55,0.8,正常"),
              columns: [{ title: "等待時間(h)", type: "number" }, { title: "狀態", type: "status", status: S.lot }],
            }),
          ],
          tab2: [c("Descriptions", { title: "", items: "線上缺陷數:0.08 / cm²（規格 < 0.12）\n預估 CP 良率:86.5%\nSPC 異常:1 筆（M7 CD 偏移，已處理）\n重工次數:0", column: 2, bordered: true })],
          tab3: [table({ csv: csv("訂單號,客戶,分配片數,承諾交期,狀態"
            , "SO-2612-0087,Lumina AI,25,2027-02-15,待承諾"), columns: [{ title: "訂單號", type: "link", linkTo: p.commit }, { title: "狀態", type: "status", status: S.so }] })],
        }),
      ]),
      card("事件紀錄", [c("Timeline", { items: "12/06 03:40|系統 Q-Time 超時，自動 Hold\n12/06 07:15|PE 王小明 受理，安排量測\n12/05 21:10|M7 蝕刻 出站\n10/02 08:00|投片（Wafer Start）", color: "#cf1322" })], { icon: "HistoryOutlined" }),
      overlay("ov-release", "申請解除 Hold · LT24A0157.1", "drawer", [
        c("Descriptions", { title: "", items: "Hold 原因:Q-Time 超時（6.5h / 上限 6h）\nHold 站點:M8 濕式清洗\nHold 時間:2026-12-06 03:40\n關聯訂單:SO-2612-0087（Lumina AI）", column: 1, bordered: true }),
        form(
          c("Radio", { label: "工程判定", options: "放行（Release）\n重工（Rework）\n報廢（Scrap）", value: "放行（Release）", optionType: "button" }),
          c("TextArea", { label: "判定依據", rows: 4, placeholder: "例：量測 CD、缺陷皆在規格內，風險低" }),
          c("Upload", { label: "量測報告", mode: "dragger", text: "拖曳量測報告到這裡" }),
          c("Select", { label: "核准人", options: "PE 主管 林志豪\n品保 QA 陳怡君", placeholder: "請選擇", multiple: true }),
        ),
      ], { okText: "送出解除申請", okMessage: "已送出，等待 PE 主管與 QA 核准" }),
    ],
  };
}

function shipping(p) {
  const shipCols = [
    { title: "出貨單", type: "link", fixed: "left" },
    { title: "目的地", type: "twoline" },
    { title: "片數", type: "number" },
    { title: "狀態", type: "status", status: S.ship, filterable: true },
  ];
  return {
    root: { props: { title: "出貨與交付" } },
    content: [
      header("O2D / 出貨與交付", "出貨與交付", "Die Bank → OQC → 報關 → 運輸 → 封測廠（OSAT）簽收", [ghost("列印 ASN", "PrinterOutlined"), btn("建立出貨單", "PlusOutlined")]),
      c("Grid", { columns: 4, items: [stat("本週待出貨", "42", { suffix: "批", icon: "InboxOutlined" }), stat("在途", "36", { suffix: "批", icon: "CarOutlined" }), stat("本月已簽收", "128", { suffix: "批" }), stat("OTD（承諾日）", "94.8", { suffix: "%", trend: "up", icon: "CheckCircleOutlined" })] }),
      card("", [
        c("Tabs", {
          tabs: "待出貨 42\n在途 36\n已簽收",
          tab1: [
            table({
              csv: csv("出貨單,訂單號,客戶,目的地,片數,預計出貨,承諾交期,狀態", "SH-2612-0311,SO-2611-0240,Lumina AI,ASE 高雄|OSAT · 封裝,600,2026-12-08,2026-12-30,待 OQC", "SH-2612-0309,SO-2611-0202,Apex Micro,Amkor 新竹|OSAT · 封裝,450,2026-12-07,2026-12-10,待報關", "SH-2612-0305,SO-2611-0188,Orion Auto,Orion 德國廠|客戶自有封裝,300,2026-12-09,2026-12-15,待包裝"),
              columns: [...shipCols, { title: "訂單號", type: "link", linkTo: p.commit }],
              actions: "排定出貨,列印 ASN",
              selectable: true,
              batchActions: "合併出貨,列印 ASN",
            }),
          ],
          tab2: [
            table({
              csv: csv("出貨單,客戶,目的地,片數,承運商,出貨日,預計到達,狀態", "SH-2612-0290,Nova Semi,SPIL 台中|OSAT · 封裝,1200,中華快遞,2026-12-04,2026-12-06,在途", "SH-2612-0287,Helix RF,JCET 江陰|OSAT · 封裝,800,DHL,2026-12-03,2026-12-08,在途"),
              columns: [...shipCols, { title: "承運商", filterable: true }],
              actions: "追蹤",
            }),
          ],
          tab3: [c("Empty", { description: "選擇日期區間查看已簽收出貨", simple: true })],
        }),
      ]),
    ],
  };
}

function exceptions(p) {
  return {
    root: { props: { title: "異常與風險" } },
    content: [
      header("O2D / 異常與風險", "異常與風險管理", "交期延遲、品質 Hold、產能不足、物料短缺", [btn("登錄異常", "PlusOutlined", { opens: "ov-new-ex" })]),
      c("Grid", { columns: 4, items: [stat("開啟中", "12", { suffix: "件", icon: "WarningOutlined" }), stat("高嚴重度", "3", { suffix: "件", color: "#cf1322" }), stat("平均處理時間", "18", { suffix: "小時", trend: "down", trendGood: "down", trendText: "-5h vs 上月", icon: "ClockCircleOutlined" }), stat("影響訂單", "7", { suffix: "張", icon: "ShoppingCartOutlined" })] }),
      card("異常清單", [
        table({
          csv: csv(
            "異常單,類型,影響範圍,嚴重度,負責人,期限,狀態",
            "EX-2612-031,品質 Hold,LT24A0157.1|影響 SO-2612-0087 · 交期 +3 天,高,王小明,2026-12-06,處理中",
            "EX-2612-029,產能不足,N3 EUV 2027-02|缺口 400 片 · 2 位客戶,高,林大華,2026-12-10,待決策",
            "EX-2612-027,物料短缺,EUV 光阻 PR-X3|安全庫存 9 天 · 1 家供應商,中,陳美玲,2026-12-12,處理中",
            "EX-2612-020,交期延遲,SH-2612-0287|DHL 轉運延誤 2 天,低,張志豪,2026-12-08,已結案",
          ),
          columns: [
            { title: "異常單", type: "link", fixed: "left" },
            { title: "類型", type: "status", status: { "品質 Hold": "error", 產能不足: "warning", 物料短缺: "gold", 交期延遲: "purple" }, filter: "select", toolbar: true },
            { title: "影響範圍", type: "twoline" },
            { title: "嚴重度", type: "status", status: S.sev, statusStyle: "badge", sortable: true },
            { title: "負責人", type: "user", filter: "select", toolbar: true },
            { title: "狀態", type: "status", status: { 待決策: "warning" }, filterable: true },
          ],
          actions: "處理|處理中,升級|處理中,決策|待決策,查看",
          search: true,
          searchPlaceholder: "搜尋異常單 / Lot / 訂單 / 物料",
        }),
      ], { icon: "NotificationOutlined" }),
      card("關鍵物料風險", [
        table({
          csv: csv("物料,類別,主要供應商,庫存天數,安全庫存天數,替代料,狀態", "PR-X3 EUV 光阻,光阻,Supplier J1,9,14,無（認證中）,警告", "NF3 特氣,特殊氣體,Supplier K2,21,14,有,正常", "300mm 矽晶圓（Epi）,晶圓,Supplier S1,32,21,有,正常"),
          columns: [{ title: "庫存天數", sortable: true }, { title: "狀態", type: "status" }],
          actions: "查看供應商",
        }),
      ], { icon: "DatabaseOutlined" }),
      overlay("ov-new-ex", "登錄異常", "drawer", [
        form(
          c("Radio", { label: "類型", options: "交期延遲\n品質 Hold\n產能不足\n物料短缺", value: "交期延遲", optionType: "button" }),
          c("Radio", { label: "嚴重度", options: "高\n中\n低", value: "中", optionType: "button", buttonStyle: "outline" }),
          c("Input", { label: "影響範圍", placeholder: "Lot ID / 訂單號 / 物料", required: true }),
          c("Select", { label: "負責人", options: "王小明\n林大華\n陳美玲\n張志豪", placeholder: "請選擇" }),
          c("DatePicker", { label: "處理期限" }),
          c("TextArea", { label: "描述", rows: 4 }),
        ),
      ], { okText: "登錄", okMessage: "已建立 EX-2612-032 並通知負責人" }),
    ],
  };
}

// ===================================================================== build

const PLAN = [
  // key, page name, menu label (null = not in menu), icon, builder
  ["tower", "供應鏈控制塔", "控制塔", "DashboardOutlined", controlTower],
  ["forecast", "客戶需求預測", "D2S｜需求預測", "LineChartOutlined", forecast],
  ["capacity", "產能規劃", "D2S｜產能規劃", "DatabaseOutlined", capacity],
  ["balance", "供需平衡與分配", "D2S｜供需平衡與分配", "BarChartOutlined", balance],
  ["orders", "晶圓訂單", "O2C｜晶圓訂單", "ShoppingCartOutlined", orders],
  ["commit", "訂單承諾 SO-2612-0087", null, "", commit],
  ["changes", "訂單變更申請", "O2C｜變更申請", "HistoryOutlined", changes],
  ["wip", "WIP 追蹤", "O2D｜WIP 追蹤", "ProjectOutlined", wip],
  ["lot", "Lot 詳情 LT24A0157.1", null, "", lot],
  ["shipping", "出貨與交付", "O2D｜出貨與交付", "CarOutlined", shipping],
  ["exceptions", "異常與風險", "O2D｜異常與風險", "WarningOutlined", exceptions],
];

// Re-running updates the existing project in place (same URLs), unless someone else edited a page.
const NAME = "晶圓供應鏈 SCM";
const force = process.argv.includes("--force");
const existing = (await call("GET", "/projects")).find((p) => p.name === NAME);
const project =
  existing ||
  (await call("POST", "/projects", {
    name: NAME,
    description: "晶圓代工供應鏈 prototype：D2S（需求→供給）、O2C（訂單→承諾）、O2D（訂單→交付）。客戶、產品與數字皆為虛構。",
  }));
const current = existing ? await call("GET", `/projects/${project.id}/pages`) : [];
const edited = current.filter((pg) => pg.updatedBy && pg.updatedBy !== AUTHOR && PLAN.some(([, name]) => name === pg.name));
if (edited.length && !force) {
  console.error(`These pages were edited by others since the last run (re-run with --force to overwrite):\n${edited.map((pg) => `  ${pg.name} — ${pg.updatedBy}`).join("\n")}`);
  process.exit(1);
}
for (const [key, name] of PLAN) {
  pages[key] = current.find((pg) => pg.name === name)?.id || (await call("POST", `/projects/${project.id}/pages`, { name, addToMenu: false })).id;
}
for (const [key, , , , build] of PLAN) {
  await call("PUT", `/projects/${project.id}/pages/${pages[key]}`, { data: build(pages), summary: "建立 SCM prototype", force: true });
}
await call("PATCH", `/projects/${project.id}`, {
  shell: {
    layout: "side",
    style: "modern",
    appName: "Foundry SCM",
    logoIcon: "GlobalOutlined",
    primaryColor: "#2f54eb",
    borderRadius: 4,
    siderTheme: "dark",
    menu: PLAN.filter(([, , label]) => label).map(([key, , label, icon]) => ({ label, icon, pageId: pages[key] })),
  },
});
console.log(`${existing ? "Updated" : "Created"} project ${project.id}`);
for (const [key, name] of PLAN) console.log(`  ${name.padEnd(16)} /p/${project.id}/${pages[key]}`);
