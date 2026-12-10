// Prototype component → JSX source. One emitter per catalog component, mirroring
// web/src/puck/renderers.tsx (same antd components and props) so the exported page looks like the
// prototype. Components with real logic (table, KPI card, chart, page header, app frame) are not
// re-implemented here: the export copies web/src/runtime/*.tsx and the emitters render those.

import { ICON_NAMES } from "../shared/icons.ts";
import { findEntity, pickFields, statusMap, type Entity, type EntityField } from "../shared/entities.ts";
import { dataColumns, splitActions, tableModel, tableRows } from "../shared/tableModel.ts";
import { slotFieldsOf } from "../shared/catalog.ts";
import { attr, camel, el, indent, jsxComment, lit, raw, text } from "./print.ts";

export type PageCtx = {
  antd: Set<string>;
  icons: Set<string>;
  /** runtime components used: "DataTable", "StatCard", ... (import from @/components/studio/<name>) */
  studio: Set<string>;
  /** other named imports: module → names */
  imports: Map<string, Set<string>>;
  hooks: { router: boolean; overlay: boolean; message: boolean; searchId: boolean };
  /** exports of this page's data module (src/data/<route>.gen.ts) */
  data: string[];
  dataNames: Set<string>;
  /** statements at the top of the page component */
  body: string[];
  /** page id → URL path */
  routeOf: (pageId: string) => string | undefined;
  entities: Entity[];
  /** component id → spec note number */
  notes: Record<string, number>;
  /** dark visual style (charts) */
  dark: boolean;
  /** warnings for the export summary (unsupported bits) */
  warnings: string[];
};

const lines = (t: unknown) => String(t || "").split("\n").map((s) => s.trim()).filter(Boolean);
const pairs = (t: unknown, sep = "|") =>
  lines(t).map((l) => {
    const i = l.indexOf(sep);
    return i < 0 ? [l, ""] : [l.slice(0, i).trim(), l.slice(i + 1).trim()];
  });
const orU = (v: unknown) => (v === "" || v === null || v === undefined ? undefined : v);
const num = (v: unknown, d?: number) => (v === "" || v === undefined || v === null || Number.isNaN(Number(v)) ? d : Number(v));
const stack = (gap: unknown = 16) => ({ display: "flex", flexDirection: "column", gap: num(gap, 16) });
const style = (o: Record<string, unknown>) => {
  const clean = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  return Object.keys(clean).length ? ` style={${lit(clean)}}` : "";
};

function A(ctx: PageCtx, name: string) {
  ctx.antd.add(name.split(".")[0]);
  return name;
}
function I(ctx: PageCtx, name: unknown, props: Record<string, unknown> = {}) {
  if (typeof name !== "string" || !ICON_NAMES.includes(name)) return "";
  ctx.icons.add(name);
  return `<${name}${Object.entries(props).map(([k, v]) => attr(k, v)).join("")} />`;
}
const iconAttr = (ctx: PageCtx, name: unknown) => {
  const i = I(ctx, name);
  return i ? ` icon={${i}}` : "";
};
function S(ctx: PageCtx, name: string) {
  ctx.studio.add(name);
  return name;
}
function imp(ctx: PageCtx, mod: string, name: string) {
  if (!ctx.imports.has(mod)) ctx.imports.set(mod, new Set());
  ctx.imports.get(mod)!.add(name);
  return name;
}
/** Unique name in this page's data module. */
function dataName(ctx: PageCtx, base: string) {
  let n = base;
  for (let i = 2; ctx.dataNames.has(n); i++) n = `${base}${i}`;
  ctx.dataNames.add(n);
  return n;
}

/** onClick code for a navigation target (page id) or an overlay to open. */
function action(ctx: PageCtx, opens?: unknown, linkTo?: unknown, query?: string) {
  if (typeof opens === "string" && opens) {
    ctx.hooks.overlay = true;
    return `() => setOverlay(${JSON.stringify(opens)})`;
  }
  const path = typeof linkTo === "string" && linkTo ? ctx.routeOf(linkTo) : undefined;
  if (!path) return "";
  ctx.hooks.router = true;
  return query ? `() => router.push(\`${path}?${query}\`)` : `() => router.push(${JSON.stringify(path)})`;
}

// ---------------------------------------------------------------- entities

export const entityListName = (e: Entity) => camel(e.key) + "s";
export const entityMetaName = (e: Entity) => camel(e.key) + "Fields";
function useEntity(ctx: PageCtx, e: Entity) {
  imp(ctx, "@/data/entities.gen", entityListName(e));
  imp(ctx, "@/data/entities.gen", entityMetaName(e));
}

/** Form.Item JSX for a data-model field (same as EntityInput in renderers.tsx). */
export function entityInput(ctx: PageCtx, f: EntityField): string {
  const ph = `請輸入${f.label}`;
  let input: string;
  switch (f.type) {
    case "number":
    case "money":
    case "percent":
    case "progress":
      input = `<${A(ctx, "InputNumber")}${attr("placeholder", ph)} style={{ width: "100%" }} />`;
      break;
    case "date":
      input = `<${A(ctx, "DatePicker")} style={{ width: "100%" }} />`;
      break;
    case "status":
      input = `<${A(ctx, "Select")}${attr("placeholder", `請選擇${f.label}`)}${attr("options", (f.options || []).map((o) => ({ value: o.value, label: o.value })))} style={{ minWidth: 160 }} />`;
      break;
    default:
      input = `<${A(ctx, "Input")}${attr("placeholder", ph)} />`;
  }
  A(ctx, "Form");
  return el("Form.Item", `${attr("label", f.label)}${attr("name", f.key)}${attr("required", f.required)} style={{ marginBottom: 16 }}`, input);
}

// ---------------------------------------------------------------- emitters

type Emit = (p: Record<string, any>, ctx: PageCtx, slot: (name: string) => string) => string;

const formItem = (ctx: PageCtx, label: unknown, child: string, required?: boolean) =>
  el(`${A(ctx, "Form")}.Item`, `${attr("label", orU(label))}${attr("required", required)} style={{ marginBottom: 16 }}`, child);

const div = (attrs: string, children: string) => el("div", attrs, children);

export const EMITTERS: Record<string, Emit> = {
  // ================= 版面
  Section: (p, ctx, slot) =>
    div(
      style({ padding: num(p.padding), background: orU(p.background), borderRadius: num(p.radius), boxShadow: p.shadow ? "0 1px 2px rgba(0,0,0,.06), 0 4px 12px rgba(0,0,0,.06)" : undefined }),
      div(style(stack(p.gap)), slot("content")),
    ),
  Grid: (p, _ctx, slot) => {
    const n = num(p.columns, 1) || 1;
    return div(` className="pg-grid" data-cols="${n}"${style({ display: "grid", gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, gap: num(p.gap) })}`, slot("items"));
  },
  Columns: (p, _ctx, slot) => {
    const parts = String(p.ratio || "1:1").split(/[:：]/).map((n) => Math.max(Number(n) || 1, 0.1)).slice(0, 4);
    const cols = parts.map((_, i) => div(style(stack(p.gap)), slot(`col${i + 1}`)));
    return div(` className="pg-cols"${style({ display: "grid", gridTemplateColumns: parts.map((x) => `minmax(0, ${x}fr)`).join(" "), gap: num(p.gap) })}`, cols.join("\n"));
  },
  Flex: (p, _ctx, slot) =>
    div(style({ display: "flex", flexDirection: p.direction, justifyContent: p.justify, alignItems: p.align, gap: num(p.gap), flexWrap: p.wrap ? "wrap" : "nowrap" }), slot("items")),
  Card: (p, ctx, slot) => {
    const icon = I(ctx, p.icon, { style: { marginRight: 8 } });
    const title = p.title ? (icon ? raw(`<span>${icon}${text(p.title)}</span>`) : p.title) : undefined;
    const extra = p.extra ? raw(`<a onClick={(e) => e.preventDefault()}>${text(p.extra)}</a>`) : undefined;
    return el(
      A(ctx, "Card"),
      `${attr("title", title)}${attr("extra", extra)}${attr("size", p.size === "default" ? undefined : p.size)}${attr("variant", p.variant === "outlined" ? undefined : p.variant)}${attr("hoverable", p.hoverable)}${style({ background: orU(p.background) })}`,
      div(style(stack()), slot("content")),
    );
  },
  Tabs: (p, ctx, slot) => {
    const names = lines(p.tabs).slice(0, 4);
    const active = String(Math.min(Math.max((Number(p.activeTab) || 1) - 1, 0), Math.max(names.length - 1, 0)));
    const items = names.map((label, i) => ({ key: String(i), label, children: raw(`(\n${indent(div(style(stack()), slot(`tab${i + 1}`)), "        ")}\n      )`) }));
    return `<${A(ctx, "Tabs")}${attr("defaultActiveKey", active)}${attr("type", p.type === "line" ? undefined : p.type)} items={${lit(items)}} />`;
  },
  Collapse: (p, ctx) =>
    `<${A(ctx, "Collapse")}${attr("accordion", p.accordion)}${attr("ghost", p.ghost)} defaultActiveKey={["0"]} items={${lit(
      pairs(p.items).map(([label, body], i) => ({ key: String(i), label, children: raw(`<p style={{ margin: 0 }}>${text(body)}</p>`) })),
    )}} />`,
  Divider: (p, ctx) => el(A(ctx, "Divider"), `${attr("titlePlacement", p.placement === "center" ? undefined : p.placement)}${attr("dashed", p.dashed)} style={{ margin: "8px 0" }}`, text(p.text)),
  Spacer: (p) => `<div${style({ height: num(p.height) })} />`,

  // ================= 導覽
  PageHeader: (p, ctx, slot) => {
    const crumbs = String(p.breadcrumb || "").split("/").map((s) => s.trim()).filter(Boolean);
    const back = action(ctx, undefined, p.backTo);
    const actions = slot("actions");
    if (actions) imp(ctx, "@/components/studio/PageHeader", "PAGE_HEADER_ACTIONS_STYLE");
    const attrs = `${attr("breadcrumb", crumbs.length ? crumbs : undefined)}${attr("title", p.title, { keepEmpty: true })}${attr("subtitle", orU(p.subtitle))}${back ? ` onBack={${back}}` : ""}`;
    if (!actions) return `<${S(ctx, "PageHeader")}${attrs} />`;
    return `<${S(ctx, "PageHeader")}${attrs}\n  actions={\n${indent(div(" style={PAGE_HEADER_ACTIONS_STYLE}", actions), "    ")}\n  }\n/>`;
  },
  Breadcrumb: (p, ctx) => `<${A(ctx, "Breadcrumb")} items={${lit(String(p.path || "").split("/").map((s) => s.trim()).filter(Boolean).map((title) => ({ title })))}} />`,
  Menu: (p, ctx) => {
    const items = (Array.isArray(p.items) ? p.items : []) as { label: string; icon?: string; linkTo?: string }[];
    const targets = Object.fromEntries(items.map((it, i) => [String(i), it.linkTo ? ctx.routeOf(it.linkTo) : undefined]).filter(([, v]) => v));
    if (Object.keys(targets).length) ctx.hooks.router = true;
    const onClick = Object.keys(targets).length ? ` onClick={({ key }) => { const to = (${lit(targets)} as Record<string, string>)[key]; if (to) router.push(to); }}` : "";
    return `<${A(ctx, "Menu")}${attr("mode", p.mode)} selectedKeys={[${JSON.stringify(String((Number(p.active) || 1) - 1))}]} items={${lit(
      items.map((it, i) => ({ key: String(i), label: it.label, icon: I(ctx, it.icon) ? raw(I(ctx, it.icon)) : undefined })),
    )}}${onClick} style={{ borderRadius: 6 }} />`;
  },
  Steps: (p, ctx) =>
    `<${A(ctx, "Steps")} current={${Math.max((Number(p.current) || 1) - 1, 0)}}${attr("orientation", p.direction === "horizontal" ? undefined : p.direction)}${attr("size", p.size === "default" ? undefined : p.size)} items={${lit(
      pairs(p.items).map(([title, content]) => ({ title, content: orU(content) })),
    )}} />`,
  Pagination: (p, ctx) =>
    div(
      style({ display: "flex", justifyContent: ({ left: "flex-start", center: "center", right: "flex-end" } as Record<string, string>)[p.align] }),
      `<${A(ctx, "Pagination")}${attr("total", num(p.total))}${attr("pageSize", num(p.pageSize))}${attr("showSizeChanger", p.showSizeChanger)}${attr("simple", p.simple)}${p.simple ? "" : " showTotal={(t) => `共 ${t} 筆`}"} />`,
    ),
  Dropdown: (p, ctx) => {
    I(ctx, "DownOutlined");
    const items = lines(p.items).map((label, i) => ({ key: String(i), label, danger: /刪除|移除/.test(label) || undefined }));
    return div("", el(A(ctx, "Dropdown"), ` menu={{ items: ${lit(items)} }}`, el(A(ctx, "Button"), `${attr("variant", p.variant)}${attr("color", p.variant === "solid" ? "primary" : "default")}`, `${text(p.text)} <DownOutlined />`)));
  },

  // ================= 文字
  Heading: (p, ctx) => el(`${A(ctx, "Typography")}.Title`, ` level={${Number(p.level) || 2}}${style({ margin: 0, color: orU(p.color), textAlign: orU(p.align === "left" ? "" : p.align) })}`, text(p.text)),
  Text: (p, ctx) =>
    el(
      `${A(ctx, "Typography")}.Paragraph`,
      `${attr("type", p.type === "default" ? undefined : p.type)}${attr("strong", p.strong)}${style({ margin: 0, whiteSpace: "pre-wrap", color: orU(p.color), fontSize: num(p.size), textAlign: orU(p.align === "left" ? "" : p.align) })}`,
      text(p.text),
    ),
  Link: (p, ctx) => {
    const on = action(ctx, p.opens, p.linkTo);
    const icon = I(ctx, p.icon, { style: { marginRight: 6 } });
    return div("", el(`${A(ctx, "Typography")}.Link`, on ? ` onClick={${on}}` : "", `${icon}${text(p.text)}`));
  },
  Icon: (p, ctx) => I(ctx, p.icon, { style: Object.fromEntries(Object.entries({ fontSize: num(p.size), color: orU(p.color) }).filter(([, v]) => v !== undefined)) }) || "",

  // ================= 表單輸入
  Form: (p, ctx, slot) => {
    const cols = Number(p.columns) || 1;
    const css =
      p.layout === "inline"
        ? { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }
        : cols > 1
          ? { display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, columnGap: 16 }
          : undefined;
    const cls = cols > 1 && p.layout !== "inline" ? ` className="pg-formgrid"` : "";
    const wrap = (inner: string) => (css || cls ? div(`${cls}${css ? style(css) : ""}`, inner) : inner);
    const ent = findEntity(ctx.entities, p.entity);
    const parts: string[] = [];
    if (ent) parts.push(jsxComment([`欄位來自資料模型「${ent.name}」(${ent.key})`]), wrap(pickFields(ent, p.entityFields).map((f) => entityInput(ctx, f)).join("\n")));
    const kids = slot("fields");
    if (kids) parts.push(wrap(kids));
    return el(A(ctx, "Form"), `${attr("layout", p.layout)}${p.layout === "horizontal" ? ` labelCol={{ flex: "120px" }}` : ""}`, parts.join("\n"));
  },
  Input: (p, ctx) => {
    const prefix = I(ctx, p.prefixIcon);
    return formItem(ctx, p.label, `<${A(ctx, "Input")}${attr("placeholder", p.placeholder)}${attr("size", p.size === "middle" ? undefined : p.size)}${prefix ? ` prefix={${prefix}}` : ""} />`, p.required);
  },
  Search: (p, ctx) => `<${A(ctx, "Input")}.Search${attr("placeholder", p.placeholder)}${p.buttonText ? attr("enterButton", p.buttonText) : " enterButton"}${style({ width: p.width ? (num(p.width) ?? p.width) : "100%" })} />`,
  InputNumber: (p, ctx) =>
    formItem(ctx, p.label, `<${A(ctx, "InputNumber")}${attr("placeholder", p.placeholder)}${attr("prefix", orU(p.prefix))}${attr("suffix", orU(p.suffix))}${attr("min", num(p.min))}${attr("max", num(p.max))} style={{ width: "100%" }} />`),
  Password: (p, ctx) => formItem(ctx, p.label, `<${A(ctx, "Input")}.Password${attr("placeholder", p.placeholder)} />`, p.required),
  TextArea: (p, ctx) =>
    formItem(ctx, p.label, `<${A(ctx, "Input")}.TextArea${attr("placeholder", p.placeholder)}${attr("rows", num(p.rows))}${p.maxLength ? `${attr("maxLength", num(p.maxLength))} showCount` : ""} />`),
  Select: (p, ctx) =>
    formItem(
      ctx,
      p.label,
      `<${A(ctx, "Select")}${attr("placeholder", p.placeholder)}${p.multiple ? ` mode="multiple"` : ""} options={${lit(lines(p.options).map((v) => ({ label: v, value: v })))}} style={{ minWidth: 160 }} />`,
      p.required,
    ),
  DatePicker: (p, ctx) =>
    formItem(ctx, p.label, `<${A(ctx, "DatePicker")}${p.range ? ".RangePicker" : ""}${attr("picker", p.picker === "date" ? undefined : p.picker)} style={{ width: "100%" }} />`),
  TimePicker: (p, ctx) => formItem(ctx, p.label, `<${A(ctx, "TimePicker")}${p.range ? ".RangePicker" : ""} style={{ width: "100%" }} />`),
  Checkbox: (p, ctx) => {
    const list = lines(p.options);
    const on = lines(p.checked);
    if (list.length === 1) return el(A(ctx, "Checkbox"), `${attr("defaultChecked", on.includes(list[0]))} style={{ marginBottom: 16 }}`, text(list[0]));
    return formItem(ctx, p.label, `<${A(ctx, "Checkbox")}.Group options={${lit(list)}} defaultValue={${lit(on)}}${p.vertical ? ` style={{ display: "flex", flexDirection: "column", gap: 8 }}` : ""} />`);
  },
  Radio: (p, ctx) =>
    formItem(ctx, p.label, `<${A(ctx, "Radio")}.Group options={${lit(lines(p.options))}}${attr("defaultValue", orU(p.value))}${attr("optionType", p.optionType === "default" ? undefined : p.optionType)}${attr("buttonStyle", p.optionType === "button" ? p.buttonStyle : undefined)} />`),
  Switch: (p, ctx) => formItem(ctx, p.label, `<${A(ctx, "Switch")}${attr("defaultChecked", p.checked)}${attr("checkedChildren", orU(p.onText))}${attr("unCheckedChildren", orU(p.offText))} />`),
  Slider: (p, ctx) =>
    formItem(ctx, p.label, `<${A(ctx, "Slider")}${attr("min", num(p.min))}${attr("max", num(p.max))}${attr("range", p.range)} defaultValue={${p.range ? lit([num(p.min, 0), num(p.value, 0)]) : num(p.value, 0)}} />`),
  Rate: (p, ctx) => formItem(ctx, p.label, `<${A(ctx, "Rate")} defaultValue={${num(p.value, 0)}}${attr("count", num(p.count))}${attr("allowHalf", p.allowHalf)}${style({ color: orU(p.color) })} />`),
  Upload: (p, ctx) => {
    A(ctx, "Upload");
    let inner: string;
    if (p.mode === "dragger") {
      I(ctx, "InboxOutlined");
      inner = el("Upload.Dragger", " beforeUpload={() => false}", [`<p className="ant-upload-drag-icon"><InboxOutlined /></p>`, `<p className="ant-upload-text">${text(p.text)}</p>`].join("\n"));
    } else if (p.mode === "picture") {
      I(ctx, "PlusOutlined");
      inner = el("Upload", ` listType="picture-card" beforeUpload={() => false}`, `<div><PlusOutlined /><div style={{ marginTop: 8 }}>上傳</div></div>`);
    } else {
      I(ctx, "UploadOutlined");
      inner = el("Upload", " beforeUpload={() => false}", el(A(ctx, "Button"), " icon={<UploadOutlined />}", text(p.text || "選擇檔案")));
    }
    return formItem(ctx, p.label, inner);
  },
  ColorPicker: (p, ctx) => formItem(ctx, p.label, `<${A(ctx, "ColorPicker")} defaultValue=${JSON.stringify(p.value || "#1677ff")}${attr("showText", p.showText)} />`),
  Segmented: (p, ctx) => `<${A(ctx, "Segmented")} options={${lit(lines(p.options))}}${attr("block", p.block)}${attr("size", p.size === "middle" ? undefined : p.size)} />`,
  Button: (p, ctx) => {
    const on = action(ctx, p.opens, p.linkTo);
    const circle = p.shape === "circle" && p.icon;
    return div(
      "",
      el(
        A(ctx, "Button"),
        `${attr("color", p.color)}${attr("variant", p.variant)}${attr("size", p.size === "middle" ? undefined : p.size)}${attr("shape", p.shape === "default" ? undefined : p.shape)}${attr("block", p.block)}${iconAttr(ctx, p.icon)}${on ? ` onClick={${on}}` : ""}`,
        circle ? "" : text(p.text),
      ),
    );
  },

  // ================= 資料展示
  Table: (p, ctx) => {
    const m = tableModel(p, ctx.entities);
    if (p.entity && !m.entity) {
      ctx.warnings.push(`表格綁定的資料模型「${p.entity}」不存在，已略過`);
      return jsxComment([`TODO: 資料模型「${p.entity}」不存在`]);
    }
    const base = m.entity ? camel(m.entity.key) : "table";
    const colsName = dataName(ctx, `${base}Columns`);
    ctx.data.push(`export const ${colsName}: DataColumn[] = ${lit(dataColumns(m))};`);
    let rows: string;
    let idExpr = "";
    if (m.entity) {
      useEntity(ctx, m.entity);
      const idKey = m.entity.fields[0]?.key;
      rows = `${entityListName(m.entity)}.map((r) => ({ key: String(r.${idKey}), ...r }))`;
      idExpr = `encodeURIComponent(String(row.${idKey}))`;
    } else {
      const rowsName = dataName(ctx, "tableRows");
      ctx.data.push(`export const ${rowsName}: DataRow[] = ${lit(tableRows(m))};`);
      rows = rowsName;
    }
    imp(ctx, `@/data/${"__PAGE__"}.gen`, colsName);
    if (!m.entity) imp(ctx, `@/data/${"__PAGE__"}.gen`, rows);
    const go = (pageId: unknown) => {
      const path = typeof pageId === "string" && pageId ? ctx.routeOf(pageId) : undefined;
      if (!path) return "";
      ctx.hooks.router = true;
      return idExpr ? `router.push(\`${path}?id=\${${idExpr}}\`)` : `router.push(${JSON.stringify(path)})`;
    };
    const rowGo = go(p.rowLink);
    const linkCols = m.cols.filter((c) => c.type === "link" && (c.linkTo || p.rowLink));
    const linkCases = linkCols.map((c) => [c.dataIndex, go(c.linkTo || p.rowLink)] as const).filter(([, g]) => g);
    const onLink = linkCases.length
      ? ` onLinkClick={(col, row) => {\n${linkCases.map(([k, g]) => `    if (col.dataIndex === ${JSON.stringify(k)}) ${g};`).join("\n")}\n  }}`
      : "";
    const acts = splitActions(p.actions);
    return `<${S(ctx, "DataTable")}\n  columns={${colsName}}\n  rows={${rows}}${[
      attr("title", orU(p.title)),
      attr("search", p.search),
      attr("searchPlaceholder", orU(p.searchPlaceholder)),
      attr("state", p.state === "data" ? undefined : p.state),
      p.state === "empty" ? attr("emptyText", p.emptyText) : "",
      p.state === "empty" ? attr("emptyAction", orU(p.emptyAction)) : "",
      acts.length ? attr("actions", acts.map((a) => (a.when ? a : { name: a.name }))) : "",
      acts.length && p.actionsTitle && p.actionsTitle !== "操作" ? attr("actionsTitle", p.actionsTitle) : "",
      attr("selectable", p.selectable),
      p.selectable ? attr("batchActions", splitActions(p.batchActions).map((a) => a.name)) : "",
      p.selectable && Number(p.preselect) ? attr("preselect", Number(p.preselect)) : "",
      attr("pagination", p.pagination),
      p.pagination && Number(p.total) ? attr("total", Number(p.total)) : "",
      p.pagination && Number(p.pageSize) !== 10 ? attr("pageSize", Number(p.pageSize)) : "",
      attr("size", p.size === "middle" ? undefined : p.size),
      attr("bordered", p.bordered),
      attr("sticky", p.sticky),
    ]
      .filter(Boolean)
      .map((a) => `\n ${a}`)
      .join("")}${rowGo ? `\n  onRowClick={(row) => ${rowGo}}` : ""}${onLink ? `\n ${onLink}` : ""}\n/>`;
  },
  List: (p, ctx) => {
    const acts = String(p.actions || "").split(/[,，]/).map((s) => s.trim()).filter(Boolean);
    A(ctx, "List");
    A(ctx, "Avatar");
    A(ctx, "Typography");
    const actions = acts.length
      ? ` actions={[${acts.map((a) => `<Typography.Link key=${JSON.stringify(a)}${/刪除|移除/.test(a) ? ` type="danger"` : ""}>${text(a)}</Typography.Link>`).join(", ")}]}`
      : "";
    const avatar = p.avatar ? `\n        avatar={<Avatar style={{ background: ["#1677ff", "#722ed1", "#13c2c2", "#fa8c16", "#52c41a"][i % 5] }}>{title.slice(0, 1)}</Avatar>}` : "";
    return `<List${attr("bordered", p.bordered)}
  dataSource={${lit(pairs(p.items), "  ")}}
  renderItem={([title, desc]${p.avatar ? ", i" : ""}) => (
    <List.Item${actions}>
      <List.Item.Meta${avatar}
        title={title}
        description={desc || undefined}
      />
    </List.Item>
  )}
/>`;
  },
  Descriptions: (p, ctx) => {
    const ent = findEntity(ctx.entities, p.entity);
    const attrs = `${attr("title", orU(p.title))} column={${Number(p.column) || 2}}${attr("bordered", p.bordered)}`;
    if (!ent) return `<${A(ctx, "Descriptions")}${attrs} items={${lit(pairs(p.items, ":").map(([label, children], i) => ({ key: i, label, children })))}} />`;
    useEntity(ctx, ent);
    S(ctx, "FieldValue");
    const list = entityListName(ent);
    const idKey = ent.fields[0]?.key;
    const recName = camel(ent.key);
    if (!ctx.body.some((b) => b.startsWith(`const ${recName} =`))) {
      if (p.record === "url" || p.record === undefined || p.record === "") {
        ctx.hooks.searchId = true;
        ctx.body.push(`const ${recName} = ${list}.find((r) => r.${idKey} === id) ?? ${list}[0];`);
      } else ctx.body.push(`const ${recName} = ${list}[${Math.max((Number(p.record) || 1) - 1, 0)}] ?? ${list}[0];`);
    }
    const meta = entityMetaName(ent);
    const items = pickFields(ent, p.entityFields).map((f) =>
      raw(`{ key: ${JSON.stringify(f.key)}, label: ${meta}.${f.key}.label, children: <FieldValue type={${meta}.${f.key}.type} value={${recName}?.${f.key}}${f.type === "status" ? ` status={${meta}.${f.key}.status}` : ""} /> }`),
    );
    return `<${A(ctx, "Descriptions")}${attrs}\n  items={${lit(items, "  ")}}\n/>`;
  },
  Statistic: (p, ctx) =>
    `<${S(ctx, "StatCard")}${attr("title", p.title, { keepEmpty: true })}${attr("value", p.value ?? "", { keepEmpty: true })}${attr("prefix", orU(p.prefix))}${attr("suffix", orU(p.suffix))}${iconAttr(ctx, p.icon)}${attr("trend", p.trend === "none" ? undefined : orU(p.trend))}${p.trend === "up" || p.trend === "down" ? `${attr("trendGood", p.trendGood === "up" ? undefined : p.trendGood)}${attr("trendText", p.trendText)}` : ""}${attr("color", orU(p.color))}${attr("card", p.card)} />`,
  MiniBarChart: (p, ctx) => {
    imp(ctx, "@/theme", "look");
    const data = lines(p.data).map((l) => {
      const [label, v] = l.split(/[,，]/);
      return { label: label?.trim(), value: Number(v) || 0 };
    });
    return `<${S(ctx, "BarChart")}${attr("title", orU(p.title))} data={${lit(data)}}${attr("color", orU(p.color))} height={${Number(p.height) || 180}} dark={look.dark} />`;
  },
  Progress: (p, ctx) => `<${A(ctx, "Progress")} percent={${num(p.percent, 0)}}${attr("type", p.type === "line" ? undefined : p.type)}${attr("status", p.status === "normal" ? undefined : orU(p.status))}${attr("strokeColor", orU(p.color))} />`,
  Tag: (p, ctx) =>
    `<span>${el(A(ctx, "Tag"), `${attr("color", p.customColor || (p.color === "default" ? undefined : p.color))}${attr("variant", p.variant === "filled" ? undefined : p.variant)}${iconAttr(ctx, p.icon)}`, text(p.text))}</span>`,
  Badge: (p, ctx) =>
    `<span>\n  <${A(ctx, "Badge")}${attr("count", num(p.count))}${attr("dot", p.dot)}${attr("color", orU(p.color))}>\n    <span style={{ fontSize: 22, display: "inline-flex", padding: 4 }}>${I(ctx, p.icon || "BellOutlined")}</span>\n  </Badge>\n</span>`,
  Avatar: (p, ctx) => {
    A(ctx, "Avatar");
    const one = (i: number) => {
      const bg = p.src ? undefined : orU(i ? ["#722ed1", "#13c2c2", "#fa8c16", "#52c41a"][i % 4] : p.background);
      const t = p.text ? (i ? String.fromCharCode(String(p.text).charCodeAt(0) + i) : p.text) : "";
      return el("Avatar", `${i ? ` key={${i}}` : ""}${attr("size", num(p.size) ?? orU(p.size))}${attr("shape", p.shape === "circle" ? undefined : p.shape)}${attr("src", orU(p.src))}${!p.text ? iconAttr(ctx, p.icon) : ""}${style({ background: bg })}`, text(t));
    };
    const count = Number(p.count) || 1;
    return count > 1 ? `<span>\n  <Avatar.Group>\n${Array.from({ length: count }, (_, i) => indent(one(i), "    ")).join("\n")}\n  </Avatar.Group>\n</span>` : `<span>${one(0)}</span>`;
  },
  Timeline: (p, ctx) => `<${A(ctx, "Timeline")} items={${lit(pairs(p.items).map(([title, content]) => ({ title, content, color: orU(p.color) })))}} />`,
  Tree: (p, ctx) => `<${A(ctx, "Tree")} treeData={${lit(parseTree(p.data))}} defaultExpandAll${attr("checkable", p.checkable)}${attr("showLine", p.showLine)} />`,
  Calendar: (p, ctx) => `<${A(ctx, "Calendar")}${attr("fullscreen", p.fullscreen, { keepFalse: true })} />`,
  Image: (p, ctx) =>
    `<${A(ctx, "Image")}${attr("src", p.src)}${attr("alt", orU(p.alt))}${attr("width", /^\d+$/.test(String(p.width)) ? Number(p.width) : orU(p.width))}${attr("height", num(p.height) || undefined)}${attr("preview", p.preview, { keepFalse: true })}${style({ borderRadius: num(p.radius), objectFit: "cover" })} />`,
  Carousel: (p, ctx) =>
    el(
      A(ctx, "Carousel"),
      `${attr("autoplay", p.autoplay)} style={{ borderRadius: 6, overflow: "hidden" }}`,
      lines(p.images).map((src) => `<div key=${JSON.stringify(src)}>\n  <div style={{ height: ${num(p.height, 200)}, background: ${JSON.stringify(`url("${src}") center/cover no-repeat`)} }} />\n</div>`).join("\n"),
    ),
  QRCode: (p, ctx) => `<${A(ctx, "QRCode")} value=${JSON.stringify(p.value || "-")}${attr("size", num(p.size))}${attr("color", orU(p.color))} />`,
  Empty: (p, ctx) => `<${A(ctx, "Empty")}${attr("description", p.description)}${p.simple ? " image={Empty.PRESENTED_IMAGE_SIMPLE}" : ""} />`,

  // ================= 回饋
  Alert: (p, ctx) => `<${A(ctx, "Alert")}${attr("title", p.title)}${attr("description", orU(p.description))}${attr("type", p.type)} showIcon${attr("closable", p.closable)}${attr("banner", p.banner)} />`,
  Result: (p, ctx, slot) => {
    const extra = slot("extra");
    return `<${A(ctx, "Result")}${attr("status", p.status)}${attr("title", p.title)}${attr("subTitle", orU(p.subTitle))}${extra ? `\n  extra={\n${indent(div(` style={{ display: "flex", gap: 8, justifyContent: "center" }}`, extra), "    ")}\n  }\n` : " "}/>`;
  },
  Overlay: (p, ctx, slot) => {
    ctx.hooks.overlay = true;
    const id = JSON.stringify(p.id);
    const w = Number(p.width) || 560;
    const drawer = p.kind === "drawer";
    const okSteps = ["setOverlay(null);"];
    if (p.okMessage) {
      ctx.hooks.message = true;
      okSteps.push(`message.success(${JSON.stringify(p.okMessage)});`);
    }
    const okPath = p.okLinkTo ? ctx.routeOf(p.okLinkTo) : undefined;
    if (okPath) {
      ctx.hooks.router = true;
      okSteps.push(`router.push(${JSON.stringify(okPath)});`);
    }
    A(ctx, "Button");
    const buttons = [
      p.cancelText ? `<Button onClick={() => setOverlay(null)}>${text(p.cancelText)}</Button>` : "",
      p.okText ? `<Button type="primary"${attr("danger", p.danger)} onClick={() => { ${okSteps.join(" ")} }}>${text(p.okText)}</Button>` : "",
    ].filter(Boolean);
    const footer = buttons.length ? `\n  footer={\n${indent(div(` style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}`, buttons.join("\n")), "    ")}\n  }` : " footer={null}";
    const body = div(style(stack(16)), slot("content"));
    const tag = A(ctx, drawer ? "Drawer" : "Modal");
    const openAttrs = drawer ? ` open={overlay === ${id}} onClose={() => setOverlay(null)} size={${w}}` : ` open={overlay === ${id}} onCancel={() => setOverlay(null)} width={${w}}`;
    return `<${tag}${openAttrs}${attr("title", p.title)}${footer}\n  destroyOnHidden\n>\n${indent(body)}\n</${tag}>`;
  },
  Skeleton: (p, ctx) => `<${A(ctx, "Skeleton")}${attr("avatar", p.avatar)}${attr("active", p.active)} paragraph={{ rows: ${num(p.rows, 3)} }} />`,
  Spin: (p, ctx) =>
    div(
      ` style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: 24 }}`,
      [`<${A(ctx, "Spin")}${attr("size", p.size === "default" ? undefined : p.size)} />`, p.tip ? `<${A(ctx, "Typography")}.Text type="secondary">${text(p.tip)}</Typography.Text>` : ""].filter(Boolean).join("\n"),
    ),
};

function parseTree(t: unknown) {
  type Node = { title: string; key: string; children?: Node[] };
  const roots: Node[] = [];
  const stackNodes: { depth: number; children: Node[] }[] = [{ depth: -1, children: roots }];
  String(t || "").split("\n").forEach((rawLine, i) => {
    if (!rawLine.trim()) return;
    const depth = Math.floor((rawLine.length - rawLine.trimStart().length) / 2);
    const node: Node = { title: rawLine.trim(), key: `n${i}`, children: [] };
    while (stackNodes.length > 1 && stackNodes[stackNodes.length - 1].depth >= depth) stackNodes.pop();
    stackNodes[stackNodes.length - 1].children.push(node);
    stackNodes.push({ depth, children: node.children! });
  });
  const prune = (ns: Node[]): Node[] => ns.map((n) => (n.children?.length ? { ...n, children: prune(n.children) } : { title: n.title, key: n.key }));
  return prune(roots);
}

/** JSX for a list of components (a page's content or a slot), with spec notes as comments. */
export function emitList(items: any[] | undefined, ctx: PageCtx): string {
  return (Array.isArray(items) ? items : [])
    .map((item) => emitItem(item, ctx))
    .filter(Boolean)
    .join("\n");
}

function emitItem(item: any, ctx: PageCtx): string {
  if (!item || typeof item !== "object") return "";
  const e = EMITTERS[item.type];
  const p = item.props || {};
  if (!e) {
    ctx.warnings.push(`不支援的元件 ${item.type}，已略過`);
    return jsxComment([`TODO: 元件 ${item.type} 尚未支援匯出`]);
  }
  const slots = new Set(slotFieldsOf(item.type));
  const slot = (name: string) => (slots.has(name) ? emitList(p[name], ctx) : "");
  const code = e(p, ctx, slot);
  const n = ctx.notes[p.id];
  return n && p.specNote ? `${jsxComment([`TODO(規格 #${n}): ${String(p.specNote).trim()}`])}\n${code}` : code;
}
