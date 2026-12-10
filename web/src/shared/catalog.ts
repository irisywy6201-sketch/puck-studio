// Component catalog — the single source of truth for what can be placed on a page.
//
// Plain data (no JSX), shared by:
//   - the editor (src/puck/config.tsx adds renderers and turns the custom field types below into widgets)
//   - the API server (validates page data that humans or AI agents save)
//   - the MCP server (tells AI agents which components and props exist)
//
// Field types are Puck's (text, textarea, number, select, radio, array, slot) plus our own:
//   color  → hex string like "#1677ff" ("" = default)                (editor: color picker with palettes)
//   icon   → an Ant Design icon name from shared/icons.ts ("" = none) (editor: searchable icon picker)
//   page   → a page id in the same project ("" = none)                (editor: page dropdown; click navigates in preview)
//   list   → a string: one item per line (or joined by `join`); multi-part items use `sep`
//            e.g. columns ["標題","說明"], sep "|"  →  "填寫資料|基本資訊\n確認"   (editor: row editor)
//   table  → CSV string, first line = header; quote values containing commas      (editor: spreadsheet grid)
//   overlay → props.id of an Overlay component on the same page ("" = none) (editor: dropdown of the page's overlays)
//   columns → Table per-column settings [{ title, type, sortable, ... }] (see shared/table.ts) (editor: column list)
// `showIf: { prop: value }` on a field hides it in the editor unless the component's prop has that value.
// `contentEditable: true` on text fields = editable directly on the canvas (double-click the text).
//
// To add a component: add an entry here, a renderer in src/puck/renderers.tsx and (optional) a drawer
// thumbnail in src/puck/thumbs.tsx.

import { ICON_NAMES } from "./icons.ts";
import { TABLE_HELP } from "./table.ts";
import { ENTITY_HELP } from "./entities.ts";

// ---------------------------------------------------------------- field helpers

const o = (label: string | number, value: any = label) => ({ label: String(label), value });
const opts = (...values: any[]) => values.map((v) => (typeof v === "object" ? v : o(v)));
const text = (label: string, inline = false) => ({ type: "text", label, ...(inline && { contentEditable: true }) });
const area = (label: string, inline = false) => ({ type: "textarea", label, ...(inline && { contentEditable: true }) });
const num = (label: string, min?: number, max?: number) => ({ type: "number", label, ...(min !== undefined && { min }), ...(max !== undefined && { max }) });
const select = (label: string, ...values: any[]) => ({ type: "select", label, options: opts(...values) });
const radio = (label: string, ...values: any[]) => ({ type: "radio", label, options: opts(...values) });
const bool = (label: string, yes = "是", no = "否") => ({ type: "radio", label, options: [o(yes, true), o(no, false)] });
const color = (label = "顏色") => ({ type: "color", label });
const icon = (label = "圖示") => ({ type: "icon", label });
const page = (label = "點擊後前往") => ({ type: "page", label });
const slot = (label: string, allow?: string[]) => ({ type: "slot", label, ...(allow && { allow }) });
const list = (label: string, columns: string[] = ["項目"], { sep = "|", join = "\n" }: { sep?: string; join?: string } = {}) => ({ type: "list", label, columns, sep, join });
const table = (label: string) => ({ type: "table", label });
const overlay = (label = "點擊後開啟彈窗 / 抽屜") => ({ type: "overlay", label });
/** Data model binding (see shared/entities.ts): entity = entity key, entityFields = field keys to show. */
const entity = (label = "資料模型（綁定後欄位和資料都來自模型）") => ({ type: "entity", label });
const entityFields = (label = "顯示的欄位（不選＝全部）") => ({ type: "entityFields", label, showIf: { entity: { not: "" } } });
const unbound = <T extends object>(f: T) => ({ ...f, showIf: { entity: "" } });
const nth = (label: string, max = 4) => ({ type: "select", label, options: Array.from({ length: max }, (_, i) => o(`第 ${i + 1} 個`, i + 1)) });

/** Ant Design preset color names (light background + colored text in Tag/Badge, tinted Buttons). */
export const PRESET_COLORS = ["blue", "purple", "cyan", "green", "magenta", "pink", "red", "orange", "yellow", "volcano", "geekblue", "lime", "gold"];
const PRESET_LABELS = {
  blue: "藍", purple: "紫", cyan: "青", green: "綠", magenta: "洋紅", pink: "粉紅", red: "紅", orange: "橘",
  yellow: "黃", volcano: "火山橘", geekblue: "極客藍", lime: "萊姆", gold: "金",
};
const presetOpts = PRESET_COLORS.map((c) => o(PRESET_LABELS[c], c));

const alignOpts = [o("靠左", "left"), o("置中", "center"), o("靠右", "right")];
const sizeOpts = [o("小", "small"), o("中", "middle"), o("大", "large")];
const justifyOpts = [o("靠左", "flex-start"), o("置中", "center"), o("靠右", "flex-end"), o("兩端", "space-between"), o("平均", "space-around")];
const alignItemsOpts = [o("上", "flex-start"), o("中", "center"), o("下", "flex-end"), o("撐滿", "stretch")];

/** Column layouts offered by the Columns component (value = width ratio). */
export const COLUMN_PRESETS = ["1:1", "1:2", "2:1", "1:3", "3:1", "1:1:1", "1:2:1", "2:1:1", "1:1:1:1"];

// ---------------------------------------------------------------- project app shell

/** Project-wide layout (sidebar / top menu) shared by every page. Stored on the project, not the page. */
export const SHELL_DEFAULTS = {
  layout: "side", // side | top | none
  themePreset: "standard", // id from shared/themes.ts, "" = custom; the four values below follow it
  style: "modern", // modern | classic | dark — visual style of every page
  appName: "My App",
  logoIcon: "AppstoreOutlined",
  primaryColor: "#1677ff",
  borderRadius: 6,
  siderTheme: "dark", // light | dark
  menu: [], // [{ key, label, icon, pageId }]
};

export const SHELL_HELP = `Project shell (shared app layout around every page):
{ "layout": "side" | "top" | "none", "themePreset": "<preset id>" | "", "style": "modern" | "classic" | "dark", "appName": "...", "logoIcon": "<icon name>", "primaryColor": "#1677ff",
  "borderRadius": 6, "siderTheme": "light" | "dark",
  "menu": [ { "label": "訂單管理", "icon": "<icon name>", "pageId": "<page id in this project>" } ] }
Prefer a company theme preset (themePreset) over picking style/primaryColor/borderRadius/siderTheme yourself: setting themePreset fills in those four.
Changing any of the four by hand makes the project "custom" (themePreset = ""). Only use custom values when the user asks for them.
Clicking a menu item in preview opens that page. A page hides the shell when its root props.showShell = false.
On narrow screens (< 640px) the sidebar turns into a top bar automatically.`;

// ---------------------------------------------------------------- page root

export const root = {
  description: "Page settings. showShell=false hides the project's shared sidebar/top menu on this page (e.g. login pages). route = URL path used by the code export (e.g. \"orders\"; empty = derived). specNote = page-level spec for engineers.",
  fields: {
    title: text("頁面標題"),
    route: text("網址路徑（匯出程式碼用，例如 orders）"),
    showShell: bool("專案選單", "顯示", "隱藏"),
    background: color("頁面背景色"),
    padding: select("頁面內距", 0, 16, 24, 32, 48),
  },
  defaultProps: { title: "未命名頁面", route: "", showShell: true, background: "", padding: 24 },
};

// ---------------------------------------------------------------- components

export const categories = {
  layout: { title: "版面" },
  nav: { title: "導覽" },
  typography: { title: "文字" },
  form: { title: "表單輸入" },
  data: { title: "資料展示" },
  feedback: { title: "回饋" },
};

/** A catalog entry. `fields` use the field helpers above; `defaultProps` are filled in when a component is added. */
export type ComponentDef = {
  label: string;
  category: string;
  icon?: string;
  keywords?: string;
  description: string;
  fields: Record<string, any>;
  defaultProps: Record<string, any>;
};

export const components: Record<string, ComponentDef> = {
  // ================= 版面
  Section: {
    label: "區塊", category: "layout", icon: "AppstoreOutlined", keywords: "container 容器 背景",
    description: "Container with padding, background color, rounded corners and shadow. Children go in `content`.",
    fields: {
      padding: select("內距", 0, 8, 16, 24, 32, 48),
      background: color("背景色"),
      radius: select("圓角", 0, 6, 12, 16),
      shadow: bool("陰影", "有", "無"),
      gap: num("內容間距", 0),
      content: slot("內容"),
    },
    defaultProps: { padding: 24, background: "#ffffff", radius: 6, shadow: false, gap: 16, content: [] },
  },
  Grid: {
    label: "網格", category: "layout", icon: "AppstoreOutlined", keywords: "grid 多欄 卡片列",
    description:
      "Equal-width columns (antd Row/Col: each cell is a Col with span 24/columns, gap = gutter). Each child in `items` is one cell; cells wrap to new rows. " +
      "columns must divide 24: 1, 2, 3, 4 or 6. Collapses to fewer columns on narrow screens.",
    fields: { columns: select("欄數", 1, 2, 3, 4, 6), gap: num("間距", 0), items: slot("內容") },
    defaultProps: { columns: 3, gap: 16, items: [] },
  },
  Columns: {
    label: "分欄", category: "layout", icon: "TableOutlined", keywords: "columns 左右 比例 欄位",
    description: `Up to 4 columns with a width ratio, one of: ${COLUMN_PRESETS.join(", ")}. Each column (col1..col4) is a vertical slot. Maps to antd Row/Col on the 24-column grid (e.g. 1:2 = span 8 + 16). Stacks on narrow screens.`,
    fields: {
      ratio: { type: "radio", label: "欄寬比例", options: COLUMN_PRESETS.map((r) => o(r)) },
      gap: num("間距", 0),
      col1: slot("第 1 欄"), col2: slot("第 2 欄"), col3: slot("第 3 欄"), col4: slot("第 4 欄"),
    },
    defaultProps: { ratio: "1:2", gap: 16, col1: [], col2: [], col3: [], col4: [] },
  },
  Flex: {
    label: "排列", category: "layout", icon: "MenuOutlined", keywords: "flex 水平 工具列 按鈕群組",
    description: "Arranges children in a row or column (toolbars, button groups).",
    fields: {
      direction: radio("方向", o("橫向", "row"), o("直向", "column")),
      justify: select("水平對齊", ...justifyOpts),
      align: select("垂直對齊", ...alignItemsOpts),
      gap: num("間距", 0),
      wrap: bool("自動換行", "換行", "不換行"),
      items: slot("內容"),
    },
    defaultProps: { direction: "row", justify: "flex-start", align: "center", gap: 8, wrap: true, items: [] },
  },
  Card: {
    label: "卡片", category: "layout", icon: "FileOutlined", keywords: "card 面板",
    description: "Ant Design Card. Children go in `content`.",
    fields: {
      title: text("標題", true),
      icon: icon("標題圖示"),
      extra: text("右上連結文字"),
      size: radio("尺寸", o("預設", "medium"), o("小", "small")),
      variant: radio("外框", o("有框", "outlined"), o("無框", "borderless")),
      background: color("背景色"),
      hoverable: bool("滑過浮起", "是", "否"),
      content: slot("內容"),
    },
    defaultProps: { title: "卡片標題", icon: "", extra: "", size: "medium", variant: "outlined", background: "", hoverable: false, content: [] },
  },
  Tabs: {
    label: "頁籤", category: "layout", icon: "FolderOutlined", keywords: "tabs 分頁 切換",
    description: "Tabs (max 4). `tabs` = one tab title per line; content of tab N goes in slot tabN. activeTab = which tab is open first (1-based). In the editor you can also click a tab to switch.",
    fields: {
      tabs: list("頁籤名稱（最多 4 個）", ["名稱"]),
      activeTab: nth("預設開啟"),
      type: radio("樣式", o("線條", "line"), o("卡片", "card")),
      tab1: slot("頁籤 1"), tab2: slot("頁籤 2"), tab3: slot("頁籤 3"), tab4: slot("頁籤 4"),
    },
    defaultProps: { tabs: "基本資料\n訂單紀錄\n設定", activeTab: 1, type: "line", tab1: [], tab2: [], tab3: [], tab4: [] },
  },
  Collapse: {
    label: "摺疊面板", category: "layout", icon: "UnorderedListOutlined", keywords: "collapse faq 問答 手風琴",
    description: 'Collapsible panels. `items`: one panel per line as "標題|內容".',
    fields: { items: list("面板", ["標題", "內容"]), accordion: bool("一次只展開一個"), ghost: bool("透明背景") },
    defaultProps: { items: "什麼是退貨政策？|購買後 7 天內可申請退貨。\n如何聯絡客服？|請來信 support@example.com。\n運送需要多久？|一般 2–3 個工作天。", accordion: false, ghost: false },
  },
  Divider: {
    label: "分隔線", category: "layout", icon: "MoreOutlined", keywords: "divider 線",
    description: "Horizontal divider with optional text.",
    fields: { text: text("文字", true), placement: radio("文字位置", o("左", "start"), o("中", "center"), o("右", "end")), dashed: bool("虛線") },
    defaultProps: { text: "", placement: "center", dashed: false },
  },
  Spacer: {
    label: "空白", category: "layout", icon: "MoreOutlined", keywords: "spacer 間距 留白",
    description: "Empty vertical space.",
    fields: { height: num("高度(px)", 0) },
    defaultProps: { height: 24 },
  },

  // ================= 導覽
  PageHeader: {
    label: "頁首", category: "nav", icon: "ProjectOutlined", keywords: "header 標題列 頁面標題",
    description: "Page title with breadcrumb, subtitle, optional back arrow, and an `actions` slot (buttons) on the right.",
    fields: {
      breadcrumb: text("麵包屑（用 / 分隔）"),
      title: text("標題", true),
      subtitle: text("副標題", true),
      backTo: page("返回箭頭（留空不顯示）"),
      actions: slot("右側按鈕", ["Button", "Dropdown", "Flex", "Search"]),
    },
    defaultProps: { breadcrumb: "", title: "頁面標題", subtitle: "", backTo: "", actions: [] },
  },
  Breadcrumb: {
    label: "麵包屑", category: "nav", icon: "RightOutlined", keywords: "breadcrumb 路徑",
    description: 'Breadcrumb path, items separated by "/".',
    fields: { path: list("路徑", ["層級"], { join: " / " }) },
    defaultProps: { path: "首頁 / 訂單管理 / 訂單詳情" },
  },
  Menu: {
    label: "選單列", category: "nav", icon: "MenuOutlined", keywords: "menu nav 導覽列",
    description: "A horizontal or vertical menu inside the page. Each item can link to another page. active = selected item (1-based).",
    fields: {
      items: { type: "array", label: "項目", arrayFields: { label: text("名稱"), icon: icon(), linkTo: page() }, defaultItemProps: { label: "新項目", icon: "", linkTo: "" } },
      mode: radio("方向", o("橫向", "horizontal"), o("直向", "inline")),
      active: num("選中第幾個", 1),
    },
    defaultProps: { items: [{ label: "總覽", icon: "HomeOutlined", linkTo: "" }, { label: "明細", icon: "FileTextOutlined", linkTo: "" }, { label: "設定", icon: "SettingOutlined", linkTo: "" }], mode: "horizontal", active: 1 },
  },
  Steps: {
    label: "步驟條", category: "nav", icon: "OrderedListOutlined", keywords: "steps 流程 進度",
    description: "Progress steps. `items`: one step per line as \"標題|說明\". `current` = current step (1-based).",
    fields: {
      items: list("步驟", ["標題", "說明"]),
      current: num("目前在第幾步", 1),
      direction: radio("方向", o("橫向", "horizontal"), o("直向", "vertical")),
      size: radio("尺寸", o("預設", "medium"), o("小", "small")),
    },
    defaultProps: { items: "填寫資料|基本資訊\n確認|核對內容\n完成", current: 2, direction: "horizontal", size: "medium" },
  },
  Pagination: {
    label: "分頁器", category: "nav", icon: "RightOutlined", keywords: "pagination 換頁",
    description: "Pagination control.",
    fields: { total: num("總筆數", 0), pageSize: num("每頁筆數", 1), align: radio("位置", ...alignOpts), showSizeChanger: bool("可切換每頁筆數"), simple: bool("精簡模式") },
    defaultProps: { total: 85, pageSize: 10, align: "right", showSizeChanger: false, simple: false },
  },
  Dropdown: {
    label: "下拉按鈕", category: "nav", icon: "DownOutlined", keywords: "dropdown 更多 操作選單",
    description: "Button that opens a menu. `items`: one menu item per line.",
    fields: { text: text("按鈕文字", true), items: list("選單項目", ["名稱"]), variant: select("樣式", o("一般", "outlined"), o("主要", "solid"), o("文字", "text")) },
    defaultProps: { text: "更多操作", items: "編輯\n複製\n刪除", variant: "outlined" },
  },

  // ================= 文字
  Heading: {
    label: "標題", category: "typography", icon: "FileTextOutlined", keywords: "heading title h1 h2",
    description: "Heading text (h1–h5).",
    fields: { text: text("文字", true), level: select("大小", o("H1 最大", 1), o("H2", 2), o("H3", 3), o("H4", 4), o("H5 最小", 5)), color: color("文字顏色"), align: radio("對齊", ...alignOpts) },
    defaultProps: { text: "標題文字", level: 3, color: "", align: "left" },
  },
  Text: {
    label: "段落文字", category: "typography", icon: "FileTextOutlined", keywords: "text paragraph 內文 說明",
    description: "Paragraph text. `type` gives semantic colors; `color` overrides with any color.",
    fields: {
      text: area("文字", true),
      type: select("語意色", o("預設", "default"), o("次要（灰）", "secondary"), o("成功", "success"), o("警告", "warning"), o("危險", "danger")),
      color: color("自訂顏色"),
      size: select("字級", 12, 14, 16, 18, 20, 24),
      strong: bool("粗體"),
      align: radio("對齊", ...alignOpts),
    },
    defaultProps: { text: "這是一段說明文字。", type: "default", color: "", size: 14, strong: false, align: "left" },
  },
  Link: {
    label: "連結", category: "typography", icon: "LinkOutlined", keywords: "link 超連結",
    description: "Text link. In preview, clicking opens the linked page (linkTo) or an Overlay on the same page (opens = its id).",
    fields: { text: text("文字", true), icon: icon(), opens: overlay(), linkTo: page() },
    defaultProps: { text: "查看更多", icon: "", opens: "", linkTo: "" },
  },
  Icon: {
    label: "圖示", category: "typography", icon: "SmileOutlined", keywords: "icon 符號",
    description: "A single Ant Design icon.",
    fields: { icon: icon(), size: num("大小(px)", 8), color: color() },
    defaultProps: { icon: "SmileOutlined", size: 24, color: "" },
  },

  // ================= 表單輸入
  Form: {
    label: "表單", category: "form", icon: "FileTextOutlined", keywords: "form 表單容器 查詢",
    description: "Form container. Put inputs and buttons in `fields`. With `entity` set, one input per entity field is generated first (see the data model help).",
    fields: {
      layout: radio("排列", o("垂直", "vertical"), o("水平", "horizontal"), o("行內", "inline")),
      columns: select("欄數（垂直排列時）", 1, 2, 3),
      entity: entity("資料模型（自動產生欄位）"),
      entityFields: entityFields(),
      fields: slot("欄位"),
    },
    defaultProps: { layout: "vertical", columns: 1, entity: "", entityFields: "", fields: [] },
  },
  Input: {
    label: "輸入框", category: "form", icon: "EditOutlined", keywords: "input 文字輸入 欄位",
    description: "Single-line text input.",
    fields: { label: text("標籤", true), placeholder: text("提示文字"), prefixIcon: icon("前置圖示"), required: bool("必填", "必填", "選填"), size: radio("尺寸", ...sizeOpts) },
    defaultProps: { label: "欄位名稱", placeholder: "請輸入", prefixIcon: "", required: false, size: "middle" },
  },
  Search: {
    label: "搜尋框", category: "form", icon: "SearchOutlined", keywords: "search 查詢 搜尋",
    description: "Search input with a search button.",
    fields: { placeholder: text("提示文字"), buttonText: text("按鈕文字（留空只顯示圖示）"), width: num("寬度(px，0 = 自動)", 0) },
    defaultProps: { placeholder: "搜尋…", buttonText: "", width: 280 },
  },
  InputNumber: {
    label: "數字輸入", category: "form", icon: "EditOutlined", keywords: "number 數量 金額",
    description: "Number input with optional prefix/suffix.",
    fields: { label: text("標籤", true), placeholder: text("提示文字"), prefix: text("前綴"), suffix: text("後綴"), min: num("最小值"), max: num("最大值") },
    defaultProps: { label: "數量", placeholder: "0", prefix: "", suffix: "", min: 0, max: 9999 },
  },
  Password: {
    label: "密碼", category: "form", icon: "LockOutlined", keywords: "password 登入",
    description: "Password input.",
    fields: { label: text("標籤", true), placeholder: text("提示文字"), required: bool("必填", "必填", "選填") },
    defaultProps: { label: "密碼", placeholder: "請輸入密碼", required: true },
  },
  TextArea: {
    label: "多行輸入", category: "form", icon: "EditOutlined", keywords: "textarea 備註 描述",
    description: "Multi-line text input.",
    fields: { label: text("標籤", true), placeholder: text("提示文字"), rows: num("行數", 1, 20), maxLength: num("字數上限（0 = 不限）", 0) },
    defaultProps: { label: "備註", placeholder: "請輸入", rows: 4, maxLength: 0 },
  },
  Select: {
    label: "下拉選單", category: "form", icon: "DownOutlined", keywords: "select dropdown 選擇",
    description: "Dropdown select. `options`: one per line.",
    fields: { label: text("標籤", true), placeholder: text("提示文字"), options: list("選項", ["選項"]), multiple: bool("可多選", "多選", "單選"), required: bool("必填", "必填", "選填") },
    defaultProps: { label: "類別", placeholder: "請選擇", options: "選項 A\n選項 B\n選項 C", multiple: false, required: false },
  },
  DatePicker: {
    label: "日期選擇", category: "form", icon: "CalendarOutlined", keywords: "date 日期 區間",
    description: "Date picker. picker = date/week/month/quarter/year; range=true for start–end.",
    fields: { label: text("標籤", true), picker: select("類型", o("日", "date"), o("週", "week"), o("月", "month"), o("季", "quarter"), o("年", "year")), range: bool("區間", "區間", "單一") },
    defaultProps: { label: "日期", picker: "date", range: false },
  },
  TimePicker: {
    label: "時間選擇", category: "form", icon: "ClockCircleOutlined", keywords: "time 時間",
    description: "Time picker.",
    fields: { label: text("標籤", true), range: bool("區間", "區間", "單一") },
    defaultProps: { label: "時間", range: false },
  },
  Checkbox: {
    label: "核取方塊", category: "form", icon: "CheckOutlined", keywords: "checkbox 勾選 多選 同意",
    description: "Checkbox group. `options`: one per line (a single line = a single checkbox). `checked`: options checked by default.",
    fields: { label: text("標籤", true), options: list("選項", ["選項"]), checked: list("預設勾選", ["選項"]), vertical: bool("排列", "直向", "橫向") },
    defaultProps: { label: "興趣", options: "閱讀\n運動\n音樂", checked: "閱讀", vertical: false },
  },
  Radio: {
    label: "單選", category: "form", icon: "CheckCircleOutlined", keywords: "radio 單選",
    description: "Radio group. optionType=button shows segmented buttons.",
    fields: { label: text("標籤", true), options: list("選項", ["選項"]), value: text("預設選中"), optionType: radio("樣式", o("圓點", "default"), o("按鈕", "button")), buttonStyle: radio("按鈕樣式", o("外框", "outline"), o("實心", "solid")) },
    defaultProps: { label: "付款方式", options: "信用卡\n轉帳\n貨到付款", value: "信用卡", optionType: "default", buttonStyle: "solid" },
  },
  Switch: {
    label: "開關", category: "form", icon: "CheckOutlined", keywords: "switch toggle 啟用",
    description: "On/off switch.",
    fields: { label: text("標籤", true), checked: bool("預設", "開", "關"), onText: text("開啟文字"), offText: text("關閉文字") },
    defaultProps: { label: "啟用", checked: true, onText: "", offText: "" },
  },
  Slider: {
    label: "滑桿", category: "form", icon: "ArrowRightOutlined", keywords: "slider 範圍",
    description: "Slider.",
    fields: { label: text("標籤", true), min: num("最小"), max: num("最大"), value: num("預設值"), range: bool("區間") },
    defaultProps: { label: "價格", min: 0, max: 100, value: 40, range: false },
  },
  Rate: {
    label: "評分", category: "form", icon: "StarOutlined", keywords: "rate 星星 評價",
    description: "Star rating.",
    fields: { label: text("標籤", true), value: num("預設分數", 0), count: num("星星數", 1, 10), allowHalf: bool("可選半顆"), color: color("星星顏色") },
    defaultProps: { label: "滿意度", value: 4, count: 5, allowHalf: false, color: "" },
  },
  Upload: {
    label: "上傳", category: "form", icon: "UploadOutlined", keywords: "upload 檔案 附件 圖片",
    description: "File upload (visual only). mode: button / dragger (drop area) / picture (image cards).",
    fields: { label: text("標籤", true), mode: radio("樣式", o("按鈕", "button"), o("拖曳區", "dragger"), o("圖片卡", "picture")), text: text("提示文字", true) },
    defaultProps: { label: "附件", mode: "dragger", text: "點擊或拖曳檔案到這裡上傳" },
  },
  ColorPicker: {
    label: "顏色選擇器", category: "form", icon: "PictureOutlined", keywords: "color 顏色",
    description: "Color picker input.",
    fields: { label: text("標籤", true), value: color("預設顏色"), showText: bool("顯示色碼") },
    defaultProps: { label: "主題色", value: "#1677ff", showText: true },
  },
  Segmented: {
    label: "分段控制", category: "form", icon: "MenuOutlined", keywords: "segmented 切換 篩選",
    description: "Segmented control. `options`: one per line.",
    fields: { options: list("選項", ["選項"]), block: bool("滿寬"), size: radio("尺寸", ...sizeOpts) },
    defaultProps: { options: "日\n週\n月\n年", block: false, size: "middle" },
  },
  Button: {
    label: "按鈕", category: "form", icon: "PlusOutlined", keywords: "button 送出 確認",
    description: "Ant Design Button. color = default/primary/danger or a preset color name; variant = solid/outlined/dashed/filled/text/link. linkTo opens another page in preview; opens = id of an Overlay (popup / drawer) on the same page to open instead.",
    fields: {
      text: text("文字", true),
      icon: icon(),
      color: select("顏色", o("預設", "default"), o("主色", "primary"), o("危險", "danger"), ...presetOpts),
      variant: select("樣式", o("實心", "solid"), o("外框", "outlined"), o("虛線", "dashed"), o("淺色填充", "filled"), o("文字", "text"), o("連結", "link")),
      size: radio("尺寸", ...sizeOpts),
      shape: radio("形狀", o("預設", "default"), o("圓角", "round"), o("圓形", "circle")),
      block: bool("寬度", "滿寬", "自動"),
      opens: overlay(),
      linkTo: page(),
    },
    defaultProps: { text: "按鈕", icon: "", color: "primary", variant: "solid", size: "middle", shape: "default", block: false, opens: "", linkTo: "" },
  },

  // ================= 資料展示
  Table: {
    label: "表格", category: "data", icon: "TableOutlined", keywords: "table 列表 清單 資料",
    description: TABLE_HELP,
    fields: {
      title: text("表格標題（顯示在左上方）", true),
      entity: entity(),
      entityFields: entityFields(),
      csv: unbound(table("表格資料")),
      columns: { type: "columns", label: "欄位設定（型別、排序、篩選、狀態色）" },
      search: bool("上方關鍵字搜尋框", "顯示", "不顯示"),
      searchPlaceholder: { ...text("搜尋框提示文字"), showIf: { search: true } },
      state: radio("顯示狀態", o("有資料", "data"), o("空資料", "empty"), o("載入中", "loading")),
      emptyText: { ...text("空狀態文字"), showIf: { state: "empty" } },
      emptyAction: { ...text("空狀態按鈕（留空不顯示）"), showIf: { state: "empty" } },
      rowLink: page("點擊列前往頁面"),
      actions: list("列操作", ["名稱", "只在含此值的列顯示"], { join: "," }),
      actionsTitle: text("操作欄標題"),
      selectable: bool("可勾選列"),
      batchActions: { ...list("批次操作（勾選後出現）", ["名稱"], { join: "," }), showIf: { selectable: true } },
      preselect: { ...num("預先勾選幾列（展示批次操作）", 0, 20), showIf: { selectable: true } },
      pagination: bool("分頁"),
      total: { ...num("總筆數（分頁顯示用）", 0), showIf: { pagination: true } },
      pageSize: { ...select("每頁筆數", 10, 20, 50, 100), showIf: { pagination: true } },
      size: radio("密度", o("緊湊", "small"), o("標準", "middle"), o("寬鬆", "large")),
      bordered: bool("格線"),
      sticky: bool("捲動時固定表頭"),
    },
    defaultProps: {
      csv: "姓名,部門,到職日,狀態\n王小明|xm.wang@example.com,工程部,2023-04-01,在職\n陳美玲|ml.chen@example.com,設計部,2022-11-15,在職\n林大華|dh.lin@example.com,業務部,2021-08-20,離職",
      title: "",
      entity: "", entityFields: "",
      columns: [],
      search: false, searchPlaceholder: "",
      state: "data", emptyText: "目前沒有資料", emptyAction: "",
      rowLink: "", actions: "編輯,刪除", actionsTitle: "操作",
      selectable: false, batchActions: "匯出,刪除", preselect: 0,
      pagination: false, total: 0, pageSize: 10,
      size: "middle", bordered: false, sticky: false,
    },
  },
  List: {
    label: "清單", category: "data", icon: "UnorderedListOutlined", keywords: "list 成員 項目",
    description: 'List. `items`: one per line as "標題|描述". avatar shows a letter avatar; actions = comma-separated links.',
    fields: { items: list("項目", ["標題", "描述"]), avatar: bool("顯示頭像"), actions: list("操作連結", ["名稱"], { join: "," }), bordered: bool("外框") },
    defaultProps: { items: "王小明|產品經理\n陳美玲|UI 設計師\n林大華|後端工程師", avatar: true, actions: "編輯,刪除", bordered: false },
  },
  Descriptions: {
    label: "描述列表", category: "data", icon: "SolutionOutlined", keywords: "descriptions 詳情 欄位 值",
    description: 'Key–value details. `items`: one per line as "欄位:值". Or bind `entity`: record "url" shows the record whose id is in the page URL (?id=, set by a bound Table\'s rowLink), a number shows that row.',
    fields: {
      title: text("標題", true),
      entity: entity(),
      entityFields: entityFields(),
      record: { ...select("顯示哪一筆", o("依網址 ?id=（詳情頁）", "url"), o("第 1 筆", 1), o("第 2 筆", 2), o("第 3 筆", 3)), showIf: { entity: { not: "" } } },
      items: unbound(list("內容", ["欄位", "值"], { sep: ":" })),
      column: select("欄數", 1, 2, 3, 4),
      bordered: bool("格線"),
    },
    defaultProps: { title: "訂單資訊", entity: "", entityFields: "", record: "url", items: "訂單編號:A-1001\n客戶:王小明\n金額:$1,200\n狀態:已付款\n建立時間:2026-12-01 10:30", column: 2, bordered: true },
  },
  Statistic: {
    label: "數據指標", category: "data", icon: "BarChartOutlined", keywords: "statistic kpi 數字 營收",
    description:
      "KPI number in a card. trend = up/down shows an arrow pill; it is green when the direction is good (trendGood: up = higher is better, down = lower is better) and red otherwise. " +
      "trendText = text in the pill, e.g. \"+3.8% vs 上週\". color overrides the number and icon color.",
    fields: {
      title: text("標題", true), value: text("數值"), prefix: text("前綴"), suffix: text("後綴"), icon: icon(),
      trend: radio("趨勢", o("無", "none"), o("上升", "up"), o("下降", "down")),
      trendGood: { ...radio("哪個方向是好的", o("越高越好", "up"), o("越低越好", "down")), showIf: { trend: ["up", "down"] } },
      trendText: { ...text("趨勢說明（例如 +3.8% vs 上週）"), showIf: { trend: ["up", "down"] } },
      color: color("數字顏色"), card: bool("卡片外框", "有", "無"),
    },
    defaultProps: { title: "指標名稱", value: "128,930", prefix: "", suffix: "", icon: "", trend: "none", trendGood: "up", trendText: "", color: "", card: true },
  },
  MiniBarChart: {
    label: "長條圖", category: "data", icon: "BarChartOutlined", keywords: "chart 圖表 長條",
    description: 'Simple bar chart (no chart library). `data`: one bar per line as "標籤,數值".',
    fields: { title: text("標題", true), data: list("資料", ["標籤", "數值"], { sep: "," }), color: color("長條顏色"), height: num("高度(px)", 60) },
    defaultProps: { title: "每月營收", data: "1月,32\n2月,45\n3月,38\n4月,52\n5月,61\n6月,58", color: "", height: 180 },
  },
  Progress: {
    label: "進度條", category: "data", icon: "LineChartOutlined", keywords: "progress 百分比 完成度",
    description: "Progress bar / circle.",
    fields: { percent: num("百分比", 0, 100), type: radio("樣式", o("線條", "line"), o("圓形", "circle"), o("儀表", "dashboard")), status: select("狀態", o("一般", "normal"), o("進行中", "active"), o("成功", "success"), o("錯誤", "exception")), color: color() },
    defaultProps: { percent: 60, type: "line", status: "normal", color: "" },
  },
  Tag: {
    label: "標籤", category: "data", icon: "TagOutlined", keywords: "tag 狀態 標記",
    description: "Small tag. color = preset name or status (success/processing/warning/error/default); customColor (hex) overrides.",
    fields: {
      text: text("文字", true), icon: icon(),
      color: select("顏色", o("預設", "default"), o("成功", "success"), o("處理中", "processing"), o("警告", "warning"), o("錯誤", "error"), ...presetOpts),
      customColor: color("自訂顏色（覆蓋上面）"),
      variant: radio("樣式", o("淺色", "filled"), o("實心", "solid"), o("外框", "outlined")),
    },
    defaultProps: { text: "標籤", icon: "", color: "blue", customColor: "", variant: "filled" },
  },
  Badge: {
    label: "徽標數", category: "data", icon: "BellOutlined", keywords: "badge 通知 紅點",
    description: "Count badge on an icon.",
    fields: { icon: icon(), count: num("數字", 0), dot: bool("只顯示小紅點"), color: color("徽標顏色") },
    defaultProps: { icon: "BellOutlined", count: 5, dot: false, color: "" },
  },
  Avatar: {
    label: "頭像", category: "data", icon: "UserOutlined", keywords: "avatar 使用者 大頭貼",
    description: "Avatar showing text, icon or image. count > 1 shows an avatar group.",
    fields: {
      text: text("文字（例如名字縮寫）"), icon: icon("圖示（沒有文字時）"), src: text("圖片網址（優先）"),
      size: select("大小", o("小", "small"), o("中", "default"), o("大", "large"), 64, 96),
      shape: radio("形狀", o("圓形", "circle"), o("方形", "square")),
      background: color("背景色"), count: num("數量（大於 1 為群組）", 1, 10),
    },
    defaultProps: { text: "U", icon: "UserOutlined", src: "", size: "default", shape: "circle", background: "#1677ff", count: 1 },
  },
  Timeline: {
    label: "時間軸", category: "data", icon: "HistoryOutlined", keywords: "timeline 紀錄 歷程",
    description: 'Timeline. `items`: one per line as "時間|內容".',
    fields: { items: list("事件", ["時間", "內容"]), color: color("節點顏色") },
    defaultProps: { items: "2026-12-01 10:30|訂單成立\n2026-12-01 11:00|付款完成\n2026-12-02 09:15|已出貨\n2026-12-03 14:20|已送達", color: "" },
  },
  Tree: {
    label: "樹狀結構", category: "data", icon: "FolderOutlined", keywords: "tree 組織 階層",
    description: "Tree. `data`: one node per line; indent children with 2 spaces.",
    fields: { data: area("節點（每往下一層，前面多空 2 格）"), checkable: bool("可勾選"), showLine: bool("顯示連接線") },
    defaultProps: { data: "總公司\n  工程部\n    前端組\n    後端組\n  設計部\n  業務部", checkable: false, showLine: true },
  },
  Calendar: {
    label: "日曆", category: "data", icon: "CalendarOutlined", keywords: "calendar 月曆 行事曆 日期",
    description: "Calendar.",
    fields: { fullscreen: bool("大尺寸", "大", "小") },
    defaultProps: { fullscreen: false },
  },
  Image: {
    label: "圖片", category: "data", icon: "PictureOutlined", keywords: "image 照片 banner",
    description: "Image by URL.",
    fields: { src: text("圖片網址"), alt: text("替代文字"), width: text("寬度（例如 100% 或 320）"), height: num("高度(px，0 = 自動)", 0), radius: select("圓角", 0, 6, 12, 999), preview: bool("點擊放大") },
    defaultProps: { src: "https://placehold.co/800x300?text=Image", alt: "", width: "100%", height: 0, radius: 6, preview: false },
  },
  Carousel: {
    label: "輪播圖", category: "data", icon: "PictureOutlined", keywords: "carousel banner 輪播",
    description: "Image carousel. `images`: one URL per line.",
    fields: { images: list("圖片網址", ["網址"]), height: num("高度(px)", 60), autoplay: bool("自動播放") },
    defaultProps: { images: "https://placehold.co/1200x300/1677ff/fff?text=Slide+1\nhttps://placehold.co/1200x300/722ed1/fff?text=Slide+2\nhttps://placehold.co/1200x300/13c2c2/fff?text=Slide+3", height: 240, autoplay: true },
  },
  QRCode: {
    label: "QR Code", category: "data", icon: "QrcodeOutlined", keywords: "qrcode 條碼",
    description: "QR code for a text/URL.",
    fields: { value: text("內容 / 網址"), size: num("大小(px)", 64), color: color() },
    defaultProps: { value: "https://ant.design", size: 160, color: "" },
  },
  Empty: {
    label: "空狀態", category: "data", icon: "InboxOutlined", keywords: "empty 無資料",
    description: "Empty state placeholder.",
    fields: { description: text("說明文字", true), simple: bool("簡易圖案") },
    defaultProps: { description: "目前沒有資料", simple: false },
  },

  // ================= 回饋
  Alert: {
    label: "提示訊息", category: "feedback", icon: "InfoCircleOutlined", keywords: "alert 警告 通知 訊息",
    description: "Alert banner.",
    fields: { title: text("標題", true), description: area("說明", true), type: select("類型", o("資訊", "info"), o("成功", "success"), o("警告", "warning"), o("錯誤", "error")), closable: bool("可關閉"), banner: bool("橫幅樣式") },
    defaultProps: { title: "提示", description: "", type: "info", closable: false, banner: false },
  },
  Result: {
    label: "結果頁", category: "feedback", icon: "CheckCircleOutlined", keywords: "result 成功 失敗 404",
    description: "Result message (success / error / 404 …) with an `extra` slot for buttons.",
    fields: { status: select("狀態", o("成功", "success"), o("資訊", "info"), o("警告", "warning"), o("錯誤", "error"), "404", "403", "500"), title: text("標題", true), subTitle: text("副標題", true), extra: slot("按鈕區", ["Button", "Flex"]) },
    defaultProps: { status: "success", title: "操作成功", subTitle: "", extra: [] },
  },
  Overlay: {
    label: "彈窗 / 側邊抽屜", category: "feedback", icon: "AppstoreOutlined", keywords: "modal drawer dialog 彈窗 抽屜 對話框 popup 開啟",
    description:
      "A real popup opened by a Button / Link whose `opens` prop is this component's props.id. kind = modal (centered dialog) | drawer (slides in from the right). " +
      "Put any components into `content`. In the editor it is drawn inline (so you can edit it); in preview it is hidden until opened. " +
      "okText/cancelText = footer buttons (\"\" hides them); clicking OK closes it, then shows okMessage (if set) and opens okLinkTo (if set). " +
      "Give it an explicit props.id (e.g. \"overlay-commit\") so the Button can reference it in the same update.",
    fields: {
      title: text("標題", true),
      kind: radio("類型", o("彈窗", "modal"), o("側邊抽屜", "drawer")),
      width: select("寬度", o("窄 420", 420), o("中 560", 560), o("寬 720", 720), o("特寬 960", 960)),
      content: slot("內容"),
      okText: text("確定按鈕（留空不顯示）"),
      cancelText: text("取消按鈕（留空不顯示）"),
      danger: bool("確定按鈕為危險色"),
      okMessage: text("按確定後顯示的訊息"),
      okLinkTo: page("按確定後前往頁面"),
    },
    defaultProps: { title: "彈窗標題", kind: "modal", width: 560, content: [], okText: "確定", cancelText: "取消", danger: false, okMessage: "", okLinkTo: "" },
  },
  Skeleton: {
    label: "骨架屏", category: "feedback", icon: "MenuOutlined", keywords: "skeleton loading 載入",
    description: "Loading placeholder.",
    fields: { rows: num("行數", 1, 10), avatar: bool("頭像"), active: bool("動畫") },
    defaultProps: { rows: 3, avatar: true, active: true },
  },
  Spin: {
    label: "載入中", category: "feedback", icon: "ReloadOutlined", keywords: "spin loading",
    description: "Loading spinner.",
    fields: { tip: text("文字", true), size: radio("尺寸", o("小", "small"), o("中", "medium"), o("大", "large")) },
    defaultProps: { tip: "載入中…", size: "medium" },
  },
};

// ---------------------------------------------------------------- spec notes (every component + the page)

/** Note for engineers on any component: business rules, data source, permissions. Shown as numbered pins
 *  in the preview ("規格註記"), as TODO comments in exported code and in SPEC.md. */
export const SPEC_NOTE_FIELD = { type: "textarea", label: "規格註記（給工程師：業務規則、資料來源、權限）" };
for (const def of Object.values(components) as any[]) def.fields.specNote = SPEC_NOTE_FIELD;
(root.fields as any).specNote = { ...SPEC_NOTE_FIELD, label: "頁面規格說明（給工程師）" };

/** Names of the slot fields of a component type (fields that hold nested components). */
export function slotFieldsOf(type: string | undefined): string[] {
  const def = type ? components[type] : undefined;
  if (!def) return [];
  return Object.entries(def.fields)
    .filter(([, f]) => f?.type === "slot")
    .map(([name]) => name);
}

/** Short human-readable summary of a component instance (outline, MCP outline). */
export function summarize(item: any): string {
  const p = item?.props || {};
  const s = [p.title, p.text, p.label, p.placeholder, p.tabs, p.items, p.path, p.csv]
    .find((v) => typeof v === "string" && v.trim());
  return s ? s.split("\n")[0].replace(/\s+/g, " ").slice(0, 24) : "";
}

/** Human/AI-readable description of the page data format. Shared by the API and MCP server. */
export const DATA_FORMAT_HELP = `Page data format (Puck JSON):
{
  "root": { "props": { "title": "...", "showShell": true, "background": "", "padding": 24 } },
  "content": [ <component>, ... ]
}
<component> = { "type": "<ComponentName>", "props": { "id": "<unique id, optional - server fills it in>", ...props } }
Components with slot fields (e.g. Card.content, Grid.items, Columns.col1, Form.fields) nest children as arrays of <component>.
Props you omit fall back to defaultProps. Only component types from list_components are allowed.
Custom field types: "color" = hex string like "#1677ff" ("" = default); "icon" = one of iconNames ("" = none);
"page" = a page id in the same project ("" = none) — buttons/links/menus with it navigate to that page in preview;
"list" = a plain string, items separated by the field's "join" (default newline) and parts within an item by "sep";
"table" = CSV string, first line is the header row; "columns" = Table column settings (see the Table description);
"overlay" = props.id of an Overlay component on the same page — Button/Link.opens opens that popup or drawer in preview. Numbers like Steps.current / Tabs.activeTab / Menu.active are 1-based.
"entity" = key of a project data-model entity ("" = not bound); "entityFields" = comma separated field keys ("" = all).
Every component (and root.props) may have "specNote": a note for engineers (business rule, data source, permission). Write rules there, not as on-screen text.
${ENTITY_HELP}
Valid icon names: ${ICON_NAMES.join(", ")}`;
