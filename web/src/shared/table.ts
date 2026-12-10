// Table helpers shared by the renderer, the column-settings editor and the MCP docs:
// CSV parsing, column types, type inference and status (semantic) colors.

/** CSV: comma separated, first line = header, double quotes around values containing commas. */
export function parseCsv(t: string): string[][] {
  return String(t || "")
    .split("\n")
    .filter((l) => l.trim())
    .map((line) => {
      const cells: string[] = [];
      let cur = "";
      let q = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q;
        } else if (ch === "," && !q) { cells.push(cur.trim()); cur = ""; } else cur += ch;
      }
      cells.push(cur.trim());
      return cells;
    });
}

/** Column types. Numeric types are right-aligned with tabular digits. */
export const COLUMN_TYPES = [
  { value: "text", label: "文字" },
  { value: "number", label: "數字", numeric: true },
  { value: "money", label: "金額", numeric: true },
  { value: "percent", label: "百分比", numeric: true },
  { value: "date", label: "日期" },
  { value: "status", label: "狀態" },
  { value: "link", label: "連結" },
  { value: "user", label: "人員（頭像＋名字，可寫 名字|副文字）" },
  { value: "progress", label: "進度條" },
  { value: "twoline", label: "雙行（主文字|副文字）" },
];
export const COLUMN_TYPE_LABEL = Object.fromEntries(COLUMN_TYPES.map((t) => [t.value, t.label.replace(/（.*/, "")]));
export const isNumericType = (type: string) => !!COLUMN_TYPES.find((t) => t.value === type)?.numeric;

/** Status colors: Ant Design semantic statuses first, then a few extra hues for categories. */
export const STATUS_COLORS = [
  { value: "success", label: "成功（綠）", hex: "#52c41a" },
  { value: "processing", label: "進行中（藍）", hex: "#1677ff" },
  { value: "warning", label: "警告（橘）", hex: "#faad14" },
  { value: "error", label: "錯誤（紅）", hex: "#ff4d4f" },
  { value: "default", label: "停用／中性（灰）", hex: "#bfbfbf" },
  { value: "purple", label: "紫", hex: "#722ed1" },
  { value: "cyan", label: "青", hex: "#13c2c2" },
  { value: "magenta", label: "洋紅", hex: "#eb2f96" },
  { value: "gold", label: "金", hex: "#faad14" },
];
export const STATUS_HEX = Object.fromEntries(STATUS_COLORS.map((c) => [c.value, c.hex]));

/** Common status words → semantic color. Used when a value has no explicit color. */
const STATUS_WORDS = {
  success: ["成功", "完成", "已完成", "已付款", "已出貨", "已送達", "已核准", "核准", "通過", "啟用", "已啟用", "正常", "在職", "上架", "已上架", "已發布", "發布", "有效", "線上", "已結案", "active", "done", "success", "paid", "approved", "enabled", "online"],
  processing: ["進行中", "處理中", "待出貨", "配送中", "運送中", "審核中", "執行中", "已排程", "新建", "新", "pending", "processing", "running", "in progress"],
  warning: ["待付款", "待審核", "待處理", "待確認", "即將到期", "警告", "庫存不足", "逾期", "草稿", "warning", "draft", "overdue"],
  error: ["失敗", "錯誤", "異常", "已拒絕", "拒絕", "退貨", "退款", "取消失敗", "停權", "封鎖", "error", "failed", "rejected", "blocked"],
  default: ["已取消", "取消", "停用", "已停用", "離職", "下架", "已下架", "封存", "已封存", "過期", "已過期", "關閉", "已關閉", "離線", "cancelled", "canceled", "disabled", "inactive", "archived", "closed", "offline"],
};
const WORD_COLOR = Object.fromEntries(Object.entries(STATUS_WORDS).flatMap(([c, ws]) => ws.map((w) => [w.toLowerCase(), c])));
export const statusColorOf = (value: unknown, overrides?: Record<string, string>): string => overrides?.[String(value)] || WORD_COLOR[String(value).trim().toLowerCase()] || "default";
const isStatusWord = (v: unknown) => WORD_COLOR[String(v).trim().toLowerCase()] !== undefined;

const NUM_RE = /^[-+]?(NT\$|US\$|\$|¥|€|£)?\s?[-+]?\d[\d,]*(\.\d+)?$/;
const MONEY_RE = /^[-+]?(NT\$|US\$|\$|¥|€|£)/;
const DATE_RE = /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/;

/** Guess a column type from its header and values (used when the column has no explicit type). */
export function inferColumnType(title: string, values: string[]): string {
  const t = String(title || "").toLowerCase();
  // Placeholders like "—" or "N/A" don't say anything about the column's type.
  const vs = values.map((v) => String(v ?? "").trim()).filter((v) => v && !/^([—–\-]+|n\/?a|tbd|待定)$/i.test(v));
  const all = (fn) => vs.length > 0 && vs.every(fn);
  const userHeader = /負責人|姓名|成員|使用者|用戶|建立者|申請人|聯絡人|客戶|owner|assignee|user/.test(t);
  if (all((v) => v.includes("|"))) return userHeader ? "user" : "twoline";
  if (/進度|完成率|progress/.test(t) && all((v) => /^\d+(\.\d+)?%?$/.test(v))) return "progress";
  if (/狀態|status|state/.test(t) || (vs.length > 1 && vs.filter(isStatusWord).length >= vs.length / 2)) return "status";
  if (all((v) => /^[-+]?\d[\d,]*(\.\d+)?\s?%$/.test(v))) return "percent";
  if (all((v) => MONEY_RE.test(v)) || (/金額|價格|單價|總價|費用|營收|收入|成本|薪資|price|amount|revenue|cost/.test(t) && all((v) => NUM_RE.test(v)))) return "money";
  if (all((v) => NUM_RE.test(v))) return "number";
  if (all((v) => DATE_RE.test(v))) return "date";
  if (/編號|單號|訂單號|^id$|代碼|^no\.?$/.test(t)) return "link";
  if (userHeader) return "user";
  return "text";
}

/** Numeric value of a cell, for sorting and progress bars. NaN when not a number. */
export const cellNumber = (v: unknown) => parseFloat(String(v ?? "").replace(/[^\d.\-]/g, ""));

/** Adds thousands separators to a plain number ("1200" → "1,200"); keeps anything else as typed. */
export function formatNumberCell(v: unknown) {
  const s = String(v ?? "").trim();
  const m = s.match(/^([-+]?)(NT\$|US\$|\$|¥|€|£)?(\s?)(\d+)(\.\d+)?(\s?%)?$/);
  if (!m) return s;
  const [, sign, cur = "", sp, int, dec = "", pct = ""] = m;
  return `${sign}${cur}${sp}${Number(int).toLocaleString("en-US")}${dec}${pct}`;
}

/** Resolved settings for every CSV header: explicit config (matched by title) + inferred type. */
export function resolveColumns(header: string[], rows: string[][], config: any[] = [], legacyTagColumn = "") {
  const byTitle = Object.fromEntries((Array.isArray(config) ? config : []).filter((c) => c && c.title).map((c) => [c.title, c]));
  return header.map((title, i) => {
    const c = byTitle[title] || {};
    const inferred = title === legacyTagColumn ? "status" : inferColumnType(title, rows.map((r) => r[i]));
    const type = c.type && c.type !== "auto" ? c.type : inferred;
    return { ...c, title, index: i, type, inferred };
  });
}

export const TABLE_HELP = `Table: \`csv\` holds the data (first line = header). \`columns\` is optional per-column settings matched by header title:
  [{ "title": "金額", "type": "money", "sortable": true }, { "title": "狀態", "type": "status", "filterable": true, "status": { "已付款": "success", "待出貨": "processing" } }]
  type: auto (default, inferred from header/values) | ${COLUMN_TYPES.map((t) => t.value).join(" | ")}
  other keys: width (px), ellipsis (bool), sortable, fixed ("left"|"right"), linkTo (page id, for link columns),
  filter ("select" = dropdown of the column's values | "search" = text search), toolbar (bool: show that filter above the table
  as a dropdown / search box instead of in the column header),
  statusStyle ("tag"|"badge"), status ({ value: ${STATUS_COLORS.map((c) => c.value).join("|")} }).
  Common status words (完成/已付款→success, 處理中→processing, 待付款→warning, 失敗→error, 已取消/停用→default) are colored automatically.
  "twoline" cells are written "主文字|副文字". Numbers are right-aligned and get thousands separators.
Row actions: \`actions\` = comma separated; "啟用|停用" shows 啟用 only on rows that contain the value 停用. More than 3 collapse into 更多.
\`rowLink\` = page id opened when a row is clicked. \`batchActions\` appear in a bar when rows are selected (\`preselect\` pre-selects N rows).
\`title\` = table title on the toolbar; \`search\` = true shows a keyword box above the table that searches every column (matches are highlighted).
\`state\` = "data" | "empty" | "loading" to show those states. \`total\` = total row count shown by the pagination.`;
