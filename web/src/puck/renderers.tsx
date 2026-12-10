// How each catalog component renders, using Ant Design.
// Keys must match the component names in web/src/shared/catalog.ts.
// Slot props arrive as components: render them as <Slot />.

import {
  Alert, App, Avatar, Badge, Breadcrumb, Button, Calendar, Card, Carousel, Checkbox, Collapse, ColorPicker, ConfigProvider,
  DatePicker, Descriptions, Divider, Drawer, Dropdown, Empty, Flex, Form, Image, Input, InputNumber, Layout, List, Menu, Modal,
  Pagination, Popconfirm, Progress, QRCode, Radio, Rate, Result, Segmented, Select, Skeleton, Slider, Space, Spin, Statistic, Steps,
  Switch, Table, Tabs, Tag, TimePicker, Timeline, Tree, Typography, Upload, theme as antdTheme,
} from "antd";
import { ArrowDownOutlined, ArrowLeftOutlined, ArrowUpOutlined, CloseOutlined, DownOutlined, InboxOutlined, MenuOutlined, PlusOutlined, SearchOutlined, UploadOutlined } from "@ant-design/icons";
import { useState, type CSSProperties } from "react";
import { Icon } from "./icons";
import { useLink, useNav } from "./nav";
import { OverlayContext, useOverlay } from "./overlay";
import { buildTheme } from "./theme";
import { findEntity, pickFields, pickRecord, statusMap, type EntityField } from "../shared/entities";
import { dataColumns, splitActions, tableModel, tableRows } from "../shared/tableModel";
// Components shared with the exported Next.js code (web/src/runtime → src/components/studio).
import BarChart from "../runtime/BarChart";
import DataTable from "../runtime/DataTable";
import FieldValue from "../runtime/FieldValue";
import PageHeader, { PAGE_HEADER_ACTIONS_STYLE } from "../runtime/PageHeader";
import StatCard from "../runtime/StatCard";
import AppShell, { ShellFrame } from "../runtime/AppShell";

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
  type TreeNode = { title: string; key: string; children: TreeNode[] };
  const rootNodes: TreeNode[] = [];
  const stackNodes = [{ depth: -1, children: rootNodes }];
  String(t || "").split("\n").forEach((raw, i) => {
    if (!raw.trim()) return;
    const depth = Math.floor((raw.length - raw.trimStart().length) / 2);
    const node: TreeNode = { title: raw.trim(), key: `n${i}`, children: [] };
    while (stackNodes.length > 1 && stackNodes[stackNodes.length - 1].depth >= depth) stackNodes.pop();
    stackNodes[stackNodes.length - 1].children.push(node);
    stackNodes.push({ depth, children: node.children });
  });
  return rootNodes;
}

// ---------------------------------------------------------------- page root + project shell

export function Root(props) {
  const nav = useNav();
  const [openId, setOpenId] = useState<string | null>(null);
  const overlays = {
    openId,
    close: () => setOpenId(null),
    open: (id: string, e?: any) => {
      if (nav.mode !== "edit") return setOpenId(id);
      // Editor: overlays are drawn inline, so jump to it and flash it.
      const el = (e?.currentTarget?.ownerDocument || document).querySelector(`[data-overlay-id="${CSS.escape(id)}"]`) as HTMLElement | null;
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
    <div className="studio-root" style={{ background: orUndef(background), "--page-pad": `${padding}px`, minHeight: "100%" } as CSSProperties}>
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
  const onMenu = (key: string) => {
    const target = menu.find((m) => m.key === key);
    if (!target?.pageId) return;
    if (nav.mode === "edit") return nav.hint(target);
    nav.go(target.pageId);
  };
  // Frame shared with exported code: web/src/runtime/AppShell.tsx.
  return provide(
    <AppShell
      layout={shell.layout === "top" ? "top" : "side"}
      appName={shell.appName}
      logo={<Icon name={shell.logoIcon} />}
      primaryColor={shell.primaryColor}
      dark={shell.siderTheme === "dark" || look.dark}
      classic={look.style === "classic"}
      menu={menu.map((m) => ({ key: m.key, label: m.label, icon: m.icon ? <Icon name={m.icon} /> : undefined }))}
      selectedKeys={menu.filter((m) => m.pageId && m.pageId === nav.pageId).map((m) => m.key)}
      onMenuClick={onMenu}
    >
      {body}
    </AppShell>,
  );
}

// ---------------------------------------------------------------- components

/** Click handler for Button / Link: opening an overlay wins over navigating to a page. */
function useAction(opens?: string, linkTo?: string) {
  const go = useLink(linkTo);
  const overlay = useOverlay();
  if (!opens) return go;
  return (e?: any) => {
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

function MenuR({ items = [], mode, active }: { items?: { label: string; icon?: string; linkTo?: string }[]; mode: any; active: any }) {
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
    <PageHeader
      breadcrumb={crumbs}
      title={title}
      subtitle={subtitle}
      onBack={back}
      actions={<Actions className="pg-actions" style={PAGE_HEADER_ACTIONS_STYLE} minEmptyHeight={40} />}
    />
  );
}

// ---------------------------------------------------------------- KPI

function StatisticR({ title, value, prefix, suffix, icon, trend, trendGood = "up", trendText, color, card }) {
  return (
    <StatCard
      title={title}
      value={value}
      prefix={orUndef(prefix)}
      suffix={orUndef(suffix)}
      icon={icon ? <Icon name={icon} /> : undefined}
      trend={trend}
      trendGood={trendGood}
      trendText={trendText}
      color={orUndef(color)}
      card={card}
    />
  );
}

// ---------------------------------------------------------------- chart

/** "一月,120" lines → [{ label, value }] */
export const chartRows = (data) =>
  lines(data).map((l) => {
    const [label, v] = l.split(/[,，]/);
    return { label: label?.trim(), value: Number(v) || 0 };
  });

function MiniBarChartR({ title, data, color, height }) {
  const nav = useNav();
  return <BarChart title={title} data={chartRows(data)} color={orUndef(color)} height={Number(height) || 180} dark={nav.shell?.style === "dark"} />;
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

// ---------------------------------------------------------------- table (runtime/DataTable.tsx)

function TableR(props) {
  const nav = useNav();
  const model = tableModel(props, nav.entities);
  if (props.entity && !model.entity) return <Alert type="warning" showIcon title={`找不到資料模型「${props.entity}」`} />;
  const go = (pageId, row) => {
    if (!pageId) return;
    if (nav.mode === "edit") nav.hint({ pageId });
    else nav.go(pageId, row?.__id ? { id: row.__id } : undefined);
  };
  const linkOf = (dataIndex) => model.cols.find((c) => c.dataIndex === dataIndex)?.linkTo;
  return (
    <DataTable
      columns={dataColumns(model) as any}
      rows={tableRows(model)}
      title={props.title}
      search={props.search}
      searchPlaceholder={props.searchPlaceholder}
      state={props.state}
      emptyText={props.emptyText}
      emptyAction={props.emptyAction}
      actions={splitActions(props.actions)}
      actionsTitle={props.actionsTitle}
      selectable={props.selectable}
      batchActions={splitActions(props.batchActions).map((a) => a.name)}
      preselect={Number(props.preselect) || 0}
      pagination={props.pagination}
      total={Number(props.total) || 0}
      pageSize={Number(props.pageSize) || 10}
      size={props.size}
      bordered={props.bordered}
      sticky={props.sticky}
      onRowClick={props.rowLink ? (row) => go(props.rowLink, row) : undefined}
      onLinkClick={(col, row) => go(linkOf(col.dataIndex) || props.rowLink, row)}
    />
  );
}

// ---------------------------------------------------------------- data model bound details / forms

function DescriptionsR({ title, items, column, bordered, entity, entityFields, record }) {
  const nav = useNav();
  const ent = findEntity(nav.entities, entity);
  if (entity && !ent) return <Alert type="warning" showIcon title={`找不到資料模型「${entity}」`} />;
  const row = ent ? pickRecord(ent, record, nav.query.id) : undefined;
  const list = ent
    ? pickFields(ent, entityFields).map((f) => ({ key: f.key, label: f.label, children: <FieldValue type={f.type} value={row?.[f.key]} status={statusMap(f)} /> }))
    : pairs(items, ":").map(([label, children], i) => ({ key: i, label, children }));
  return <Descriptions title={title || undefined} column={Number(column)} bordered={bordered} items={list} />;
}

/** One form input for a data-model field (the code export writes the same JSX). */
export function EntityInput({ field }: { field: EntityField }) {
  const ph = `請輸入${field.label}`;
  let input;
  switch (field.type) {
    case "number":
    case "money":
    case "percent":
    case "progress":
      input = <InputNumber placeholder={ph} style={{ width: "100%" }} />;
      break;
    case "date":
      input = <DatePicker style={{ width: "100%" }} />;
      break;
    case "status":
      input = <Select placeholder={`請選擇${field.label}`} options={(field.options || []).map((o) => ({ value: o.value, label: o.value }))} style={{ minWidth: 160 }} />;
      break;
    default:
      input = <Input placeholder={ph} />;
  }
  return (
    <Form.Item label={field.label} name={field.key} required={field.required} style={{ marginBottom: 16 }}>
      {input}
    </Form.Item>
  );
}

function FormR({ layout, columns, entity, entityFields, fields: Fields }) {
  const nav = useNav();
  const ent = findEntity(nav.entities, entity);
  const style =
    layout === "inline"
      ? { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }
      : Number(columns) > 1
        ? { display: "grid", gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, columnGap: 16 }
        : undefined;
  const cls = Number(columns) > 1 && layout !== "inline" ? "pg-formgrid" : undefined;
  return (
    <Form layout={layout} labelCol={layout === "horizontal" ? { flex: "120px" } : undefined}>
      {entity && !ent && <Alert type="warning" showIcon title={`找不到資料模型「${entity}」`} style={{ marginBottom: 16 }} />}
      {ent && (
        <div className={cls} style={style as CSSProperties}>
          {pickFields(ent, entityFields).map((f) => <EntityInput key={f.key} field={f} />)}
        </div>
      )}
      <Fields className={cls} style={style} minEmptyHeight={ent ? 40 : 64} />
    </Form>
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
    <Typography.Title level={Number(level) as 1 | 2 | 3 | 4 | 5} style={{ margin: 0, color: orUndef(color), textAlign: align }}>{text}</Typography.Title>
  ),
  Text: ({ text, type, color, size, strong, align }) => (
    <Typography.Paragraph type={type === "default" ? undefined : type} strong={strong} style={{ margin: 0, whiteSpace: "pre-wrap", color: orUndef(color), fontSize: size, textAlign: align }}>
      {text}
    </Typography.Paragraph>
  ),
  Link: LinkR,
  Icon: ({ icon, size, color }) => <Icon name={icon} style={{ fontSize: size, color: orUndef(color) }} />,

  // ================= 表單輸入
  Form: FormR,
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
  Descriptions: DescriptionsR,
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
