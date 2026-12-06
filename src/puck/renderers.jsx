// How each catalog component renders, using Ant Design.
// Keys must match the component names in shared/catalog.js.
// Slot props arrive as components: render them as <Slot />.

import {
  Alert, App, Avatar, Badge, Breadcrumb, Button, Calendar, Card, Carousel, Checkbox, Collapse, ColorPicker, ConfigProvider,
  DatePicker, Descriptions, Divider, Drawer, Dropdown, Empty, Flex, Form, Image, Input, InputNumber, Layout, List, Menu, Modal,
  Pagination, Popconfirm, Progress, QRCode, Radio, Rate, Result, Segmented, Select, Skeleton, Slider, Space, Spin, Statistic, Steps,
  Switch, Table, Tabs, Tag, TimePicker, Timeline, Tree, Typography, Upload, theme as antdTheme,
} from "antd";
import { ArrowDownOutlined, ArrowLeftOutlined, ArrowUpOutlined, CloseOutlined, DownOutlined, InboxOutlined, MenuOutlined, PlusOutlined, SearchOutlined, UploadOutlined } from "@ant-design/icons";
import { Suspense, lazy, useEffect, useState } from "react";
import { Icon } from "./icons.jsx";
import { useLink, useNav } from "./nav.jsx";
import { OverlayContext, useOverlay } from "./overlay.jsx";
import { alpha, buildTheme } from "./theme.js";
import { cellNumber, formatNumberCell, isNumericType, parseCsv, resolveColumns, statusColorOf } from "../../shared/table.js";

// ---------------------------------------------------------------- helpers

const lines = (t) => String(t || "").split("\n").map((s) => s.trim()).filter(Boolean);
const pairs = (t, sep = "|") => lines(t).map((l) => {
  const i = l.indexOf(sep);
  return i < 0 ? [l, ""] : [l.slice(0, i).trim(), l.slice(i + 1).trim()];
});
const stack = (gap = 16) => ({ display: "flex", flexDirection: "column", gap });
const orUndef = (v) => (v === "" || v === null || v === undefined ? undefined : v);
const item = (label, children) => (
  <Form.Item label={label || undefined} style={{ marginBottom: 16 }}>
    {children}
  </Form.Item>
);


function parseTree(t) {
  const rootNodes = [];
  const stackNodes = [{ depth: -1, children: rootNodes }];
  String(t || "").split("\n").forEach((raw, i) => {
    if (!raw.trim()) return;
    const depth = Math.floor((raw.length - raw.trimStart().length) / 2);
    const node = { title: raw.trim(), key: `n${i}`, children: [] };
    while (stackNodes.length > 1 && stackNodes[stackNodes.length - 1].depth >= depth) stackNodes.pop();
    stackNodes[stackNodes.length - 1].children.push(node);
    stackNodes.push({ depth, children: node.children });
  });
  return rootNodes;
}

// ---------------------------------------------------------------- page root + project shell

export function Root(props) {
  const nav = useNav();
  const [openId, setOpenId] = useState(null);
  const overlays = {
    openId,
    close: () => setOpenId(null),
    open: (id, e) => {
      if (nav.mode !== "edit") return setOpenId(id);
      // Editor: overlays are drawn inline, so jump to it and flash it.
      const el = (e?.currentTarget?.ownerDocument || document).querySelector(`[data-overlay-id="${CSS.escape(id)}"]`);
      if (!el) return nav.hint?.({ message: "找不到要開啟的彈窗，可能已被刪除" });
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.remove("is-flash");
      void el.offsetWidth;
      el.classList.add("is-flash");
    },
  };
  return (
    <OverlayContext.Provider value={overlays}>
      <RootLayout {...props} />
    </OverlayContext.Provider>
  );
}

function RootLayout({ children, showShell, background, padding }) {
  const nav = useNav();
  const shell = nav.shell;
  const look = buildTheme(shell);
  const body = (
    <div className="studio-root" style={{ background: orUndef(background), "--page-pad": `${padding}px`, minHeight: "100%" }}>
      {children}
    </div>
  );
  // In the editor the page lives in an iframe: open dropdowns/popovers inside that document, not the host page.
  const popup = (trigger) => trigger?.ownerDocument?.body ?? document.body;
  const provide = (node) => (
    <ConfigProvider {...look.provider} getPopupContainer={popup}>
      <ShellFrame>{node}</ShellFrame>
    </ConfigProvider>
  );
  if (!shell || !showShell || shell.layout === "none") return provide(body);

  const menu = shell.menu || [];
  const selected = menu.filter((m) => m.pageId && m.pageId === nav.pageId).map((m) => m.key);
  const menuItems = menu.map((m) => ({ key: m.key, label: m.label, icon: m.icon ? <Icon name={m.icon} /> : undefined }));
  const onMenu = ({ key }) => {
    const target = menu.find((m) => m.key === key);
    if (!target?.pageId) return;
    if (nav.mode === "edit") return nav.hint(target);
    nav.go(target.pageId);
  };
  const dark = shell.siderTheme === "dark" || look.dark;
  const menuTheme = dark ? "dark" : "light";
  const classic = look.style === "classic";
  // Logo: a square Avatar in the theme color + app name (plain antd: Flex, Avatar, Typography).
  const logo = (
    <Flex align="center" gap={10} style={{ height: 64, padding: "0 20px", whiteSpace: "nowrap", overflow: "hidden" }}>
      <Avatar shape="square" size={32} icon={<Icon name={shell.logoIcon} />} style={{ background: shell.primaryColor || "#1677ff", flex: "none" }} />
      <Typography.Text strong style={{ fontSize: 16, color: dark ? "#fff" : undefined }}>{shell.appName}</Typography.Text>
    </Flex>
  );

  const barStyle = { display: "flex", alignItems: "center", gap: 16, padding: "0 8px", height: 56, lineHeight: "56px", background: dark ? undefined : "#fff" };
  const topBar = () => (
    <Layout.Header style={barStyle}>
      {logo}
      <Menu mode="horizontal" theme={menuTheme} selectedKeys={selected} items={menuItems} onClick={onMenu} style={{ flex: 1, minWidth: 0, borderBottom: 0 }} />
    </Layout.Header>
  );
  // Narrow screens: logo + current page + hamburger menu.
  const current = menu.find((m) => selected.includes(m.key));
  const mobileBar = (
    <Layout.Header className="studio-mobilebar" style={{ ...barStyle, justifyContent: "space-between" }}>
      {logo}
      <Dropdown trigger={["click"]} menu={{ items: menuItems, selectable: true, selectedKeys: selected, onClick: onMenu }}>
        <Button type="text" style={{ color: dark ? "#fff" : undefined }} icon={<MenuOutlined />}>
          {current?.label}
        </Button>
      </Dropdown>
    </Layout.Header>
  );

  // `proto-shell` is a CSS container: below 640px the sidebar is hidden and a top bar is shown instead
  // (container queries work inside the editor's scaled iframe, unlike window media queries).
  return provide(
    shell.layout === "top" ? (
      <Layout className="studio-shell-layout">
        <div className="studio-topnav">{topBar()}</div>
        {mobileBar}
        <Layout.Content>{body}</Layout.Content>
      </Layout>
    ) : (
      <Layout className="studio-shell-layout">
        <Layout.Sider className="studio-sider" theme={menuTheme} width={classic ? 216 : 232}>
          {logo}
          <Menu mode="inline" theme={menuTheme} selectedKeys={selected} items={menuItems} onClick={onMenu} style={{ borderInlineEnd: 0 }} />
        </Layout.Sider>
        <Layout>
          {mobileBar}
          <Layout.Content>{body}</Layout.Content>
        </Layout>
      </Layout>
    ),
  );
}

/** Container for the whole prototype; takes the page background from the antd theme token. */
function ShellFrame({ children }) {
  const { token } = antdTheme.useToken();
  return <div className="proto-shell" style={{ background: token.colorBgLayout, minHeight: "100%" }}>{children}</div>;
}

// ---------------------------------------------------------------- components

/** Click handler for Button / Link: opening an overlay wins over navigating to a page. */
function useAction(opens, linkTo) {
  const go = useLink(linkTo);
  const overlay = useOverlay();
  if (!opens) return go;
  return (e) => {
    e?.preventDefault?.();
    overlay.open(opens, e);
  };
}

function ButtonR({ text, icon, color, variant, size, shape, block, opens, linkTo }) {
  const onClick = useAction(opens, linkTo);
  // Wrapper div: in a vertical flex container the button keeps its natural width unless `block`.
  return (
    <div>
      <Button color={color} variant={variant} size={size} shape={shape === "default" ? undefined : shape} block={block} icon={icon ? <Icon name={icon} /> : undefined} onClick={onClick}>
        {shape === "circle" && icon ? null : text}
      </Button>
    </div>
  );
}

function LinkR({ text, icon, opens, linkTo }) {
  const onClick = useAction(opens, linkTo);
  return (
    <div>
      <Typography.Link onClick={onClick ?? ((e) => e.preventDefault())}>
        {icon && <Icon name={icon} style={{ marginRight: 6 }} />}
        {text}
      </Typography.Link>
    </div>
  );
}

function MenuR({ items = [], mode, active }) {
  const nav = useNav();
  const keys = items.map((_, i) => String(i));
  return (
    <Menu
      mode={mode}
      selectedKeys={[keys[(Number(active) || 1) - 1] ?? ""]}
      items={items.map((it, i) => ({ key: String(i), label: it.label, icon: it.icon ? <Icon name={it.icon} /> : undefined }))}
      onClick={({ key }) => {
        const target = items[Number(key)];
        if (!target?.linkTo) return;
        if (nav.mode === "edit") return nav.hint({ pageId: target.linkTo });
        nav.go(target.linkTo);
      }}
      style={{ borderRadius: 6 }}
    />
  );
}

function PageHeaderR({ breadcrumb, title, subtitle, backTo, actions: Actions }) {
  const back = useLink(backTo);
  const crumbs = String(breadcrumb || "").split("/").map((s) => s.trim()).filter(Boolean);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {crumbs.length > 0 && <Breadcrumb items={crumbs.map((title) => ({ title }))} />}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {back && <Button type="text" icon={<ArrowLeftOutlined />} onClick={back} aria-label="返回" />}
          <div>
            <Typography.Title level={3} style={{ margin: 0 }}>{title}</Typography.Title>
            {subtitle && <Typography.Text type="secondary">{subtitle}</Typography.Text>}
          </div>
        </div>
        <Actions className="pg-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap", minWidth: 120, width: "auto", marginLeft: "auto" }} minEmptyHeight={40} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- KPI

function StatisticR({ title, value, prefix, suffix, icon, trend, trendGood = "up", trendText, color, card }) {
  const nav = useNav();
  const accent = color || nav.shell?.primaryColor || "#1677ff";
  const hasTrend = trend === "up" || trend === "down";
  // Plain antd: Statistic for the number, Tag for the trend, square Avatar for the icon.
  const body = (
    <Flex vertical gap={8}>
      <Flex justify="space-between" align="flex-start" gap={8}>
        <Statistic title={title} value={value} prefix={orUndef(prefix)} suffix={orUndef(suffix)} styles={{ content: { color: orUndef(color) } }} />
        {icon && <Avatar shape="square" size={40} icon={<Icon name={icon} />} style={{ color: accent, background: alpha(accent, 0.12), flex: "none" }} />}
      </Flex>
      {hasTrend && (
        <div>
          <Tag color={trend === trendGood ? "success" : "error"} icon={trend === "up" ? <ArrowUpOutlined /> : <ArrowDownOutlined />} style={{ marginInlineEnd: 0 }}>
            {trendText}
          </Tag>
        </div>
      )}
    </Flex>
  );
  return card ? <Card style={{ height: "100%" }}>{body}</Card> : body;
}

// ---------------------------------------------------------------- chart (@ant-design/plots, loaded on demand)

const Column = lazy(() => import("@ant-design/plots").then((m) => ({ default: m.Column })));

function MiniBarChartR({ title, data, color, height }) {
  const nav = useNav();
  const rows = lines(data).map((l) => {
    const [label, v] = l.split(/[,，]/);
    return { label: label?.trim(), value: Number(v) || 0 };
  });
  const dark = nav.shell?.style === "dark";
  const h = Number(height) || 180;
  return (
    <Flex vertical gap={8}>
      {title && <Typography.Text strong>{title}</Typography.Text>}
      <Suspense fallback={<Skeleton.Node active style={{ width: "100%", height: h }} />}>
        <Column
          data={rows}
          xField="label"
          yField="value"
          height={h}
          autoFit
          theme={dark ? "classicDark" : "classic"}
          style={{ fill: color || nav.shell?.primaryColor || "#1677ff", maxWidth: 44, radiusTopLeft: 6, radiusTopRight: 6 }}
          label={{ text: "value", position: "top", textBaseline: "bottom", dy: -4, fill: dark ? "#94a3b8" : "#64748b", fontSize: 12 }}
          axis={{ x: { title: false }, y: { title: false } }}
          tooltip={false}
        />
      </Suspense>
    </Flex>
  );
}

// ---------------------------------------------------------------- overlay (popup / drawer)

function OverlayR({ id, title, kind, width, content: Content, okText, cancelText, danger, okMessage, okLinkTo }) {
  const nav = useNav();
  const overlay = useOverlay();
  const { message } = App.useApp();
  const w = Number(width) || 560;
  const drawer = kind === "drawer";
  const footer = (onOk, onCancel) =>
    okText || cancelText ? (
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        {cancelText && <Button onClick={onCancel}>{cancelText}</Button>}
        {okText && <Button type="primary" danger={danger} onClick={onOk}>{okText}</Button>}
      </div>
    ) : null;
  const body = <Content style={stack(16)} minEmptyHeight={80} />;

  // Editor: draw it inline so its content can be edited; it is hidden in preview until a button opens it.
  if (nav.mode === "edit") {
    return (
      <div className={`pg-overlay-edit is-${drawer ? "drawer" : "modal"}`} data-overlay-id={id}>
        <div className="pg-overlay-badge">
          {drawer ? "側邊抽屜" : "彈窗"} · 預覽時隱藏，由設定「點擊後開啟」的按鈕打開
        </div>
        <div className="pg-overlay-panel" style={{ width: w }}>
          <div className="pg-overlay-head">
            <span>{title}</span>
            <CloseOutlined style={{ color: "#8c8c8c" }} />
          </div>
          <div className="pg-overlay-body">{body}</div>
          {footer(() => {}, () => {}) && <div className="pg-overlay-foot">{footer(() => {}, () => {})}</div>}
        </div>
      </div>
    );
  }

  const open = overlay.openId === id;
  const close = () => overlay.close();
  const ok = () => {
    close();
    if (okMessage) message.success(okMessage);
    if (okLinkTo) nav.go(okLinkTo);
  };
  if (drawer)
    return (
      <Drawer open={open} onClose={close} title={title} size={w} footer={footer(ok, close)} destroyOnHidden>
        {body}
      </Drawer>
    );
  return (
    <Modal open={open} onCancel={close} title={title} width={w} footer={footer(ok, close)} destroyOnHidden>
      {body}
    </Modal>
  );
}

// ---------------------------------------------------------------- table

const AVATAR_BG = ["#1677ff", "#722ed1", "#13c2c2", "#52c41a", "#eb2f96", "#fa8c16", "#2f54eb"];
const SEMANTIC = ["success", "processing", "warning", "error", "default"];
const DANGER_RE = /刪除|移除|作廢|註銷/;
const hashOf = (s) => [...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0);
const mainOf = (s) => String(s ?? "").split("|")[0].trim();
const splitActs = (t) =>
  String(t || "").split(/[,，]/).map((s) => s.trim()).filter(Boolean).map((s) => {
    const i = s.indexOf("|");
    return i < 0 ? { name: s, when: "" } : { name: s.slice(0, i).trim(), when: s.slice(i + 1).trim() };
  });

/** Click handler for a page link inside a table (edit mode explains, preview navigates). */
function tableLink(nav, pageId, stop) {
  if (!pageId) return undefined;
  return (e) => {
    e?.preventDefault?.();
    if (stop) e?.stopPropagation?.();
    if (nav.mode === "edit") nav.hint({ pageId });
    else nav.go(pageId);
  };
}

function StatusCell({ value, color, badge }) {
  if (!value) return null;
  const semantic = SEMANTIC.includes(color);
  if (badge) return <Badge status={semantic ? color : undefined} color={semantic ? undefined : color} text={value} />;
  return <Tag color={color} style={{ marginInlineEnd: 0 }}>{value}</Tag>;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Highlights search keyword matches with antd <Typography.Text mark>. */
function hl(text, kws) {
  const list = (kws || []).map((k) => String(k || "").trim()).filter(Boolean);
  if (!list.length) return text;
  const re = new RegExp(`(${list.map(escapeRe).join("|")})`, "gi");
  return String(text).split(re).map((part, i) => (i % 2 ? <Typography.Text key={i} mark>{part}</Typography.Text> : part));
}

/** Main text + small grey second line (antd Flex + Typography). */
const TwoLine = ({ main, sub }) => (
  <Flex vertical style={{ lineHeight: 1.4 }}>
    <span>{main}</span>
    {sub && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{sub}</Typography.Text>}
  </Flex>
);
const includesKw = (v, kw) => String(v ?? "").toLowerCase().includes(String(kw).trim().toLowerCase());

function renderCell(col, v, nav, rowLink, kws) {
  const s = String(v ?? "");
  if (!s) return null;
  const H = (t) => hl(t, kws);
  switch (col.type) {
    case "number":
    case "money":
    case "percent":
      return formatNumberCell(s);
    case "status":
      return <StatusCell value={s} color={statusColorOf(s, col.status)} badge={col.statusStyle === "badge"} />;
    case "link":
      return <Typography.Link onClick={tableLink(nav, col.linkTo || rowLink, true) ?? ((e) => e.preventDefault())}>{H(s)}</Typography.Link>;
    case "user": {
      const [name, ...sub] = s.split("|");
      return (
        <Space size={8} style={{ whiteSpace: "nowrap" }}>
          <Avatar size={sub.length ? 32 : 24} style={{ background: AVATAR_BG[hashOf(name) % AVATAR_BG.length], fontSize: 12 }}>{[...name.trim()][0]}</Avatar>
          <TwoLine main={H(name.trim())} sub={sub.length > 0 && H(sub.join("|").trim())} />
        </Space>
      );
    }
    case "progress": {
      const n = cellNumber(s);
      return Number.isNaN(n) ? s : <Progress percent={n} size="small" style={{ minWidth: 120, margin: 0 }} />;
    }
    case "twoline": {
      const [a, ...b] = s.split("|");
      return <TwoLine main={H(a.trim())} sub={b.length > 0 && H(b.join("|").trim())} />;
    }
    case "date":
      return <span style={{ whiteSpace: "nowrap" }}>{H(s)}</span>;
    default:
      return H(s);
  }
}

/** Column filter: "select" (dropdown of values) | "search" (text contains) | "". `filterable: true` is the old name of "select". */
const filterMode = (c) => c.filter || (c.filterable ? "select" : "");

/** Header filter popup for text search columns. */
function SearchFilter({ title, setSelectedKeys, selectedKeys, confirm, clearFilters }) {
  return (
    <div style={{ padding: 8, width: 230 }} onKeyDown={(e) => e.stopPropagation()}>
      <Input
        autoFocus
        allowClear
        placeholder={`搜尋${title}`}
        value={selectedKeys[0]}
        onChange={(e) => setSelectedKeys(e.target.value ? [e.target.value] : [])}
        onPressEnter={() => confirm()}
        style={{ marginBottom: 8 }}
      />
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <Button size="small" type="link" onClick={() => { clearFilters?.(); confirm(); }}>重設</Button>
        <Button size="small" type="primary" icon={<SearchOutlined />} onClick={() => confirm()}>搜尋</Button>
      </div>
    </div>
  );
}

function RowAction({ name }) {
  if (!DANGER_RE.test(name)) return <Typography.Link onClick={(e) => e.preventDefault()}>{name}</Typography.Link>;
  return (
    <Popconfirm title={`確定要${name}嗎？`} description="此動作無法復原。" okText={name} cancelText="取消" okButtonProps={{ danger: true }}>
      <Typography.Link type="danger" onClick={(e) => e.preventDefault()}>{name}</Typography.Link>
    </Popconfirm>
  );
}

function TableR(props) {
  const {
    csv, columns: config, tagColumn, state = "data", emptyText, emptyAction, rowLink, actions, actionsTitle,
    selectable, batchActions, preselect, pagination, total, pageSize, size, bordered, sticky,
    title, search, searchPlaceholder,
  } = props;
  const nav = useNav();
  const [header = [], ...rows] = parseCsv(csv);
  const cols = resolveColumns(header, rows, config, tagColumn);
  const loading = state === "loading";
  const empty = state === "empty";

  // Filters: toolbar dropdowns / inputs (per column), the keyword box, and antd header filters.
  const [toolValues, setToolValues] = useState({}); // { c0: "value" }
  const [keyword, setKeyword] = useState("");
  const [headerFilters, setHeaderFilters] = useState({}); // from Table onChange
  const toolCols = cols.filter((c) => c.toolbar && filterMode(c));

  const allRows = rows.map((r, ri) => ({ key: ri, __cells: r, ...Object.fromEntries(header.map((_, i) => [`c${i}`, r[i] ?? ""])) }));
  const filteredRows = allRows.filter(
    (rec) =>
      toolCols.every((c) => {
        const v = toolValues[`c${c.index}`];
        if (!v) return true;
        return filterMode(c) === "search" ? includesKw(rec[`c${c.index}`], v) : mainOf(rec[`c${c.index}`]) === v;
      }) && (!keyword.trim() || rec.__cells.some((cell) => includesKw(cell, keyword))),
  );
  const filtering =
    !!keyword.trim() || Object.values(toolValues).some(Boolean) || Object.values(headerFilters).some((v) => v && v.length);

  const data = empty ? [] : loading ? Array.from({ length: 5 }, (_, i) => ({ key: i, __cells: [] })) : filteredRows;

  const [selected, setSelected] = useState([]);
  const pre = Number(preselect) || 0;
  useEffect(() => {
    setSelected(rows.slice(0, pre).map((_, i) => i));
  }, [pre, selectable, rows.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const skeleton = () => <Skeleton.Input active size="small" block style={{ height: 14, minWidth: 48 }} />;

  const columns = cols.map((col) => {
    const k = `c${col.index}`;
    const numeric = isNumericType(col.type) || col.type === "progress";
    const values = [...new Set(rows.map((r) => mainOf(r[col.index])).filter(Boolean))];
    const mode = col.toolbar ? "" : filterMode(col); // toolbar filters replace the header filter
    const kws = [keyword, toolValues[k] && filterMode(col) === "search" ? toolValues[k] : "", ...(mode === "search" ? headerFilters[k] || [] : [])];
    return {
      title: col.title,
      dataIndex: k,
      key: k,
      align: isNumericType(col.type) ? "right" : undefined,
      width: col.width || undefined,
      fixed: col.fixed || undefined,
      ellipsis: col.ellipsis ? { showTitle: true } : undefined,
      sorter: col.sortable
        ? (a, b) => (numeric ? (cellNumber(a[k]) || 0) - (cellNumber(b[k]) || 0) : String(a[k]).localeCompare(String(b[k]), "zh-Hant"))
        : undefined,
      ...(mode === "select" && {
        filters: values.map((v) => ({ text: v, value: v })),
        filterSearch: values.length > 6,
        onFilter: (v, rec) => mainOf(rec[k]) === v,
      }),
      ...(mode === "search" && {
        filterDropdown: (fp) => <SearchFilter title={col.title} {...fp} />,
        filterIcon: (on) => <SearchOutlined style={{ color: on ? "#1677ff" : undefined }} />,
        onFilter: (v, rec) => includesKw(rec[k], v),
      }),
      render: loading ? skeleton : (v) => renderCell(col, v, nav, rowLink, kws),
    };
  });

  const acts = splitActs(actions);
  if (acts.length)
    columns.push({
      title: actionsTitle || "操作",
      key: "__actions",
      fixed: "right",
      render: loading
        ? skeleton
        : (_, rec) => {
            const vis = acts.filter((a) => !a.when || rec.__cells.some((c) => mainOf(c) === a.when));
            const shown = vis.length > 3 ? vis.slice(0, 2) : vis;
            const more = vis.length > 3 ? vis.slice(2) : [];
            return (
              <Space size={12} style={{ whiteSpace: "nowrap" }} onClick={(e) => e.stopPropagation()}>
                {shown.map((a) => <RowAction key={a.name} name={a.name} />)}
                {more.length > 0 && (
                  <Dropdown menu={{ items: more.map((a) => ({ key: a.name, label: a.name, danger: DANGER_RE.test(a.name) })) }}>
                    <Typography.Link onClick={(e) => e.preventDefault()}>
                      更多 <DownOutlined style={{ fontSize: 10 }} />
                    </Typography.Link>
                  </Dropdown>
                )}
              </Space>
            );
          },
    });

  const goRow = !loading && !empty ? tableLink(nav, rowLink, false) : undefined;
  const batch = splitActs(batchActions).map((a) => a.name);
  const size_ = Number(pageSize) || 10;

  const hasToolbar = !!title || !!search || toolCols.length > 0;
  return (
    <Flex vertical gap={8} style={{ minWidth: 0 }}>
      {hasToolbar && (
        <Flex justify="space-between" align="center" gap={12} wrap>
          {title && <Typography.Title level={5} style={{ margin: 0 }}>{title}</Typography.Title>}
          <Space wrap style={{ marginLeft: "auto" }}>
            {toolCols.map((c) => {
              const k = `c${c.index}`;
              const set = (v) => setToolValues((old) => ({ ...old, [k]: v || "" }));
              if (filterMode(c) === "search")
                return (
                  <Input key={k} allowClear prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />} placeholder={c.title} value={toolValues[k] || ""} onChange={(e) => set(e.target.value)} style={{ width: 180 }} />
                );
              const opts = [...new Set(rows.map((r) => mainOf(r[c.index])).filter(Boolean))].map((v) => ({ value: v, label: v }));
              return (
                <Select key={k} allowClear showSearch placeholder={`${c.title}：全部`} value={toolValues[k] || undefined} onChange={set} options={opts} style={{ minWidth: 150 }} popupMatchSelectWidth={false} />
              );
            })}
            {search && (
              <Input allowClear prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />} placeholder={searchPlaceholder || "搜尋表格內容"} value={keyword} onChange={(e) => setKeyword(e.target.value)} style={{ width: 240 }} />
            )}
          </Space>
        </Flex>
      )}
      {selectable && selected.length > 0 && (
        <Alert
          type="info"
          title={
            <Space size={12} wrap>
              <span>已選 <b>{selected.length}</b> 筆</span>
              {batch.map((b) => (
                <Button key={b} size="small" danger={DANGER_RE.test(b)}>
                  {b}
                </Button>
              ))}
            </Space>
          }
          action={<Typography.Link onClick={() => setSelected([])}>取消選擇</Typography.Link>}
        />
      )}
      <Table
        key={`ps${size_}`}
        columns={columns}
        dataSource={data}
        size={size}
        bordered={bordered}
        sticky={sticky || undefined}
        scroll={{ x: "max-content" }}
        rowSelection={selectable ? { selectedRowKeys: selected, onChange: setSelected, fixed: true } : undefined}
        onChange={(_, filters) => setHeaderFilters(filters || {})}
        onRow={goRow ? () => ({
          style: { cursor: "pointer" },
          onClick: (e) => {
            if (e.target.closest?.(".ant-table-selection-column, a, button, .ant-dropdown-trigger")) return;
            goRow(e);
          },
        }) : undefined}
        locale={{
          emptyText: (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText || "目前沒有資料"}>
              {emptyAction && <Button type="primary" icon={<PlusOutlined />}>{emptyAction}</Button>}
            </Empty>
          ),
        }}
        pagination={
          pagination && !empty
            ? {
                defaultPageSize: size_,
                // Show the "real system" total only when nothing is filtered.
                total: !filtering && Number(total) > rows.length ? Number(total) : undefined,
                showTotal: (t) => `共 ${t} 筆`,
                showSizeChanger: true,
                pageSizeOptions: [10, 20, 50, 100],
              }
            : false
        }
      />
    </Flex>
  );
}

export const renderers = {
  // ================= 版面
  Section: ({ padding, background, radius, shadow, gap, content: Content }) => (
    <div style={{ padding, background: orUndef(background), borderRadius: radius, boxShadow: shadow ? "0 1px 2px rgba(0,0,0,.06), 0 4px 12px rgba(0,0,0,.06)" : undefined }}>
      <Content style={stack(gap)} minEmptyHeight={64} />
    </div>
  ),
  Grid: ({ columns, gap, items: Items }) => (
    <Items className="pg-grid" data-cols={Number(columns) || 1} style={{ display: "grid", gridTemplateColumns: `repeat(${Number(columns) || 1}, minmax(0, 1fr))`, gap }} minEmptyHeight={64} />
  ),
  Columns: ({ ratio, gap, col1: C1, col2: C2, col3: C3, col4: C4 }) => {
    const parts = String(ratio || "1:1").split(/[:：]/).map((n) => Math.max(Number(n) || 1, 0.1)).slice(0, 4);
    const cols = [C1, C2, C3, C4].slice(0, parts.length);
    return (
      <div className="pg-cols" style={{ display: "grid", gridTemplateColumns: parts.map((p) => `minmax(0, ${p}fr)`).join(" "), gap }}>
        {cols.map((C, i) => <C key={i} style={stack(gap)} minEmptyHeight={64} />)}
      </div>
    );
  },
  Flex: ({ direction, justify, align, gap, wrap, items: Items }) => (
    <Items style={{ display: "flex", flexDirection: direction, justifyContent: justify, alignItems: align, gap, flexWrap: wrap ? "wrap" : "nowrap" }} minEmptyHeight={48} />
  ),
  Card: ({ title, icon, extra, size, variant, background, hoverable, content: Content }) => (
    <Card
      title={title ? <span>{icon && <Icon name={icon} style={{ marginRight: 8 }} />}{title}</span> : undefined}
      extra={extra ? <a onClick={(e) => e.preventDefault()}>{extra}</a> : undefined}
      size={size}
      variant={variant}
      hoverable={hoverable}
      style={{ background: orUndef(background) }}
    >
      <Content style={stack()} minEmptyHeight={48} />
    </Card>
  ),
  Tabs: ({ tabs, activeTab, type, tab1, tab2, tab3, tab4 }) => {
    const slots = [tab1, tab2, tab3, tab4];
    const names = lines(tabs).slice(0, 4);
    const active = String(Math.min(Math.max((Number(activeTab) || 1) - 1, 0), Math.max(names.length - 1, 0)));
    return (
      <Tabs
        key={active}
        defaultActiveKey={active}
        type={type}
        items={names.map((label, i) => {
          const S = slots[i];
          return { key: String(i), label, children: <S style={stack()} minEmptyHeight={64} /> };
        })}
      />
    );
  },
  Collapse: ({ items, accordion, ghost }) => (
    <Collapse accordion={accordion} ghost={ghost} defaultActiveKey={["0"]} items={pairs(items).map(([label, body], i) => ({ key: String(i), label, children: <p style={{ margin: 0 }}>{body}</p> }))} />
  ),
  Divider: ({ text, placement, dashed }) => <Divider titlePlacement={placement} dashed={dashed} style={{ margin: "8px 0" }}>{text || null}</Divider>,
  Spacer: ({ height }) => <div style={{ height }} />,

  // ================= 導覽
  PageHeader: PageHeaderR,
  Breadcrumb: ({ path }) => <Breadcrumb items={String(path || "").split("/").map((s) => s.trim()).filter(Boolean).map((title) => ({ title }))} />,
  Menu: MenuR,
  Steps: ({ items, current, direction, size }) => (
    <Steps current={Math.max((Number(current) || 1) - 1, 0)} orientation={direction} size={size} items={pairs(items).map(([title, content]) => ({ title, content: content || undefined }))} />
  ),
  Pagination: ({ total, pageSize, align, showSizeChanger, simple }) => (
    <div style={{ display: "flex", justifyContent: { left: "flex-start", center: "center", right: "flex-end" }[align] }}>
      <Pagination total={total} pageSize={pageSize} showSizeChanger={showSizeChanger} simple={simple} showTotal={simple ? undefined : (t) => `共 ${t} 筆`} />
    </div>
  ),
  Dropdown: ({ text, items, variant }) => (
    <div>
      <Dropdown menu={{ items: lines(items).map((label, i) => ({ key: String(i), label, danger: /刪除|移除/.test(label) })) }}>
        <Button variant={variant} color={variant === "solid" ? "primary" : "default"}>
          {text} <DownOutlined />
        </Button>
      </Dropdown>
    </div>
  ),

  // ================= 文字
  Heading: ({ text, level, color, align }) => (
    <Typography.Title level={Number(level)} style={{ margin: 0, color: orUndef(color), textAlign: align }}>{text}</Typography.Title>
  ),
  Text: ({ text, type, color, size, strong, align }) => (
    <Typography.Paragraph type={type === "default" ? undefined : type} strong={strong} style={{ margin: 0, whiteSpace: "pre-wrap", color: orUndef(color), fontSize: size, textAlign: align }}>
      {text}
    </Typography.Paragraph>
  ),
  Link: LinkR,
  Icon: ({ icon, size, color }) => <Icon name={icon} style={{ fontSize: size, color: orUndef(color) }} />,

  // ================= 表單輸入
  Form: ({ layout, columns, fields: Fields }) => {
    const style =
      layout === "inline"
        ? { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }
        : Number(columns) > 1
          ? { display: "grid", gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, columnGap: 16 }
          : undefined;
    return (
      <Form layout={layout} labelCol={layout === "horizontal" ? { flex: "120px" } : undefined}>
        <Fields className={Number(columns) > 1 && layout !== "inline" ? "pg-formgrid" : undefined} style={style} minEmptyHeight={64} />
      </Form>
    );
  },
  Input: ({ label, placeholder, prefixIcon, required, size }) => (
    <Form.Item label={label || undefined} required={required} style={{ marginBottom: 16 }}>
      <Input placeholder={placeholder} size={size} prefix={prefixIcon ? <Icon name={prefixIcon} /> : undefined} />
    </Form.Item>
  ),
  Search: ({ placeholder, buttonText, width }) => (
    <Input.Search placeholder={placeholder} enterButton={buttonText || true} style={{ width: width ? width : "100%" }} />
  ),
  InputNumber: ({ label, placeholder, prefix, suffix, min, max }) =>
    item(label, <InputNumber placeholder={placeholder} prefix={orUndef(prefix)} suffix={orUndef(suffix)} min={min} max={max} style={{ width: "100%" }} />),
  Password: ({ label, placeholder, required }) => (
    <Form.Item label={label || undefined} required={required} style={{ marginBottom: 16 }}>
      <Input.Password placeholder={placeholder} />
    </Form.Item>
  ),
  TextArea: ({ label, placeholder, rows, maxLength }) =>
    item(label, <Input.TextArea placeholder={placeholder} rows={rows} maxLength={maxLength || undefined} showCount={!!maxLength} />),
  Select: ({ label, placeholder, options, multiple, required }) => (
    <Form.Item label={label || undefined} required={required} style={{ marginBottom: 16 }}>
      <Select placeholder={placeholder} mode={multiple ? "multiple" : undefined} options={lines(options).map((v) => ({ label: v, value: v }))} style={{ minWidth: 160 }} />
    </Form.Item>
  ),
  DatePicker: ({ label, picker, range }) =>
    item(label, range ? <DatePicker.RangePicker picker={picker} style={{ width: "100%" }} /> : <DatePicker picker={picker} style={{ width: "100%" }} />),
  TimePicker: ({ label, range }) => item(label, range ? <TimePicker.RangePicker style={{ width: "100%" }} /> : <TimePicker style={{ width: "100%" }} />),
  Checkbox: ({ label, options, checked, vertical }) => {
    const list = lines(options);
    const on = lines(checked);
    if (list.length === 1) return <Checkbox key={on.join()} defaultChecked={on.includes(list[0])} style={{ marginBottom: 16 }}>{list[0]}</Checkbox>;
    return item(label, <Checkbox.Group key={on.join()} options={list} defaultValue={on} style={vertical ? { display: "flex", flexDirection: "column", gap: 8 } : undefined} />);
  },
  Radio: ({ label, options, value, optionType, buttonStyle }) =>
    item(label, <Radio.Group key={value} options={lines(options)} defaultValue={value} optionType={optionType} buttonStyle={buttonStyle} />),
  Switch: ({ label, checked, onText, offText }) =>
    item(label, <Switch key={String(checked)} defaultChecked={checked} checkedChildren={orUndef(onText)} unCheckedChildren={orUndef(offText)} />),
  Slider: ({ label, min, max, value, range }) =>
    item(label, <Slider key={`${range}${value}`} min={min} max={max} range={range} defaultValue={range ? [min, value] : value} />),
  Rate: ({ label, value, count, allowHalf, color }) =>
    item(label, <Rate key={value} defaultValue={value} count={count} allowHalf={allowHalf} style={{ color: orUndef(color) }} />),
  Upload: ({ label, mode, text }) =>
    item(
      label,
      mode === "dragger" ? (
        <Upload.Dragger beforeUpload={() => false}>
          <p className="ant-upload-drag-icon"><InboxOutlined /></p>
          <p className="ant-upload-text">{text}</p>
        </Upload.Dragger>
      ) : mode === "picture" ? (
        <Upload listType="picture-card" beforeUpload={() => false}>
          <div><PlusOutlined /><div style={{ marginTop: 8 }}>上傳</div></div>
        </Upload>
      ) : (
        <Upload beforeUpload={() => false}><Button icon={<UploadOutlined />}>{text || "選擇檔案"}</Button></Upload>
      ),
    ),
  ColorPicker: ({ label, value, showText }) => item(label, <ColorPicker key={value} defaultValue={value || "#1677ff"} showText={showText} />),
  Segmented: ({ options, block, size }) => <Segmented options={lines(options)} block={block} size={size} />,
  Button: ButtonR,

  // ================= 資料展示
  Table: TableR,
  List: ({ items, avatar, actions, bordered }) => {
    const acts = String(actions || "").split(/[,，]/).map((s) => s.trim()).filter(Boolean);
    return (
      <List
        bordered={bordered}
        dataSource={pairs(items)}
        renderItem={([title, desc], i) => (
          <List.Item actions={acts.map((a) => <Typography.Link key={a} type={/刪除|移除/.test(a) ? "danger" : undefined}>{a}</Typography.Link>)}>
            <List.Item.Meta
              avatar={avatar ? <Avatar style={{ background: ["#1677ff", "#722ed1", "#13c2c2", "#fa8c16", "#52c41a"][i % 5] }}>{title.slice(0, 1)}</Avatar> : undefined}
              title={title}
              description={desc || undefined}
            />
          </List.Item>
        )}
      />
    );
  },
  Descriptions: ({ title, items, column, bordered }) => (
    <Descriptions title={title || undefined} column={Number(column)} bordered={bordered} items={pairs(items, ":").map(([label, children], i) => ({ key: i, label, children }))} />
  ),
  Statistic: StatisticR,
  MiniBarChart: MiniBarChartR,
  Progress: ({ percent, type, status, color }) => <Progress percent={percent} type={type} status={status} strokeColor={orUndef(color)} />,
  Tag: ({ text, icon, color, customColor, variant }) => (
    <span><Tag color={customColor || (color === "default" ? undefined : color)} variant={variant} icon={icon ? <Icon name={icon} /> : undefined}>{text}</Tag></span>
  ),
  Badge: ({ icon, count, dot, color }) => (
    <span>
      <Badge count={count} dot={dot} color={orUndef(color)}>
        <span style={{ fontSize: 22, display: "inline-flex", padding: 4 }}><Icon name={icon || "BellOutlined"} /></span>
      </Badge>
    </span>
  ),
  Avatar: ({ text, icon, src, size, shape, background, count }) => {
    const one = (i) => (
      <Avatar key={i} size={size} shape={shape} src={src || undefined} icon={!text && icon ? <Icon name={icon} /> : undefined} style={{ background: src ? undefined : orUndef(i ? ["#722ed1", "#13c2c2", "#fa8c16", "#52c41a"][i % 4] : background) }}>
        {text ? (i ? String.fromCharCode(text.charCodeAt(0) + i) : text) : null}
      </Avatar>
    );
    return <span>{Number(count) > 1 ? <Avatar.Group>{Array.from({ length: count }, (_, i) => one(i))}</Avatar.Group> : one(0)}</span>;
  },
  Timeline: ({ items, color }) => <Timeline items={pairs(items).map(([title, content]) => ({ title, content, color: orUndef(color) }))} />,
  Tree: ({ data, checkable, showLine }) => <Tree key={data} treeData={parseTree(data)} defaultExpandAll checkable={checkable} showLine={showLine} />,
  Calendar: ({ fullscreen }) => <Calendar fullscreen={fullscreen} />,
  Image: ({ src, alt, width, height, radius, preview }) => (
    <Image src={src} alt={alt} width={/^\d+$/.test(String(width)) ? Number(width) : width} height={height || undefined} preview={preview} style={{ borderRadius: radius, objectFit: "cover" }} />
  ),
  Carousel: ({ images, height, autoplay }) => (
    <Carousel autoplay={autoplay} style={{ borderRadius: 6, overflow: "hidden" }}>
      {lines(images).map((src) => (
        <div key={src}><div style={{ height, background: `url("${src}") center/cover no-repeat` }} /></div>
      ))}
    </Carousel>
  ),
  QRCode: ({ value, size, color }) => <QRCode value={value || "-"} size={size} color={orUndef(color)} />,
  Empty: ({ description, simple }) => <Empty description={description} image={simple ? Empty.PRESENTED_IMAGE_SIMPLE : undefined} />,

  // ================= 回饋
  Alert: ({ title, description, type, closable, banner }) => (
    <Alert title={title} description={description || undefined} type={type} showIcon closable={closable} banner={banner} />
  ),
  Result: ({ status, title, subTitle, extra: Extra }) => (
    <Result status={status} title={title} subTitle={subTitle || undefined} extra={<Extra style={{ display: "flex", gap: 8, justifyContent: "center" }} minEmptyHeight={40} />} />
  ),
  Overlay: OverlayR,
  Skeleton: ({ rows, avatar, active }) => <Skeleton avatar={avatar} active={active} paragraph={{ rows }} />,
  Spin: ({ tip, size }) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: 24 }}>
      <Spin size={size} />
      {tip && <Typography.Text type="secondary">{tip}</Typography.Text>}
    </div>
  ),
};
