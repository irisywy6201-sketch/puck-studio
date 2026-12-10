// Small visual previews shown in the editor's component drawer (left panel).
// Keep them tiny: they render inside a ~130×64 box and are not interactive.
import { createElement, type CSSProperties, type ReactNode } from "react";
import {
  Avatar, Badge, Breadcrumb, Button, Checkbox, ColorPicker, Input, InputNumber, Pagination, Progress, Radio, Rate,
  Segmented, Select, Slider, Spin, Steps, Switch, Tag,
} from "antd";
import { BellOutlined, CheckCircleFilled, DownOutlined, InboxOutlined, SearchOutlined, SmileOutlined, UserOutlined } from "@ant-design/icons";

const C = { primary: "#1677ff", line: "#d9d9d9", soft: "#f0f0f0", text: "#bfbfbf" };
const bar = (w: number | string, h = 6, bg: string = C.line, extra?: CSSProperties) => <div style={{ width: w, height: h, background: bg, borderRadius: 3, ...extra }} />;
const box = (children: ReactNode, style?: CSSProperties) => <div style={{ border: `1px solid ${C.line}`, borderRadius: 4, padding: 4, background: "#fff", ...style }}>{children}</div>;
// Children are passed as separate arguments (not an array), so React needs no keys.
const col = (gap: number, ...children: ReactNode[]) => createElement("div", { style: { display: "flex", flexDirection: "column", gap, width: "100%" } }, ...children);
const row = (gap: number, ...children: ReactNode[]) => createElement("div", { style: { display: "flex", gap, alignItems: "center", width: "100%" } }, ...children);
const cell = (h = 18, bg = "#e6f4ff") => <div style={{ flex: 1, height: h, background: bg, border: `1px dashed #91caff`, borderRadius: 3 }} />;
const small = (node: ReactNode, scale = 0.75) => <div style={{ transform: `scale(${scale})`, transformOrigin: "center", whiteSpace: "nowrap" }}>{node}</div>;

export const thumbs = {
  Section: box(col(4, bar("60%"), bar("90%", 6, C.soft), bar("80%", 6, C.soft)), { width: "90%", background: "#fafafa" }),
  Grid: col(4, row(4, cell(), cell(), cell()), row(4, cell(), cell(), cell())),
  Columns: row(4, <div style={{ flex: 1, height: 40, background: "#e6f4ff", border: "1px dashed #91caff", borderRadius: 3 }} />, <div style={{ flex: 2, height: 40, background: "#e6f4ff", border: "1px dashed #91caff", borderRadius: 3 }} />),
  Flex: row(4, bar(24, 14, C.primary), bar(24, 14, C.line), bar(24, 14, C.line)),
  Card: box(col(5, bar("50%", 7, "#595959"), <div style={{ borderTop: `1px solid ${C.soft}` }} />, bar("90%", 5, C.soft), bar("70%", 5, C.soft)), { width: "90%" }),
  Tabs: col(6, row(8, <span style={{ fontSize: 10, color: C.primary, borderBottom: `2px solid ${C.primary}` }}>頁籤一</span>, <span style={{ fontSize: 10, color: "#8c8c8c" }}>頁籤二</span>), bar("90%", 5, C.soft), bar("70%", 5, C.soft)),
  Collapse: col(2, ...["▸ 問題一", "▸ 問題二", "▸ 問題三"].map((t) => box(<span style={{ fontSize: 9 }}>{t}</span>, { padding: "1px 4px" }))),
  Divider: row(4, <div style={{ flex: 1, borderTop: `1px solid ${C.line}` }} />, <span style={{ fontSize: 9, color: "#8c8c8c" }}>文字</span>, <div style={{ flex: 1, borderTop: `1px solid ${C.line}` }} />),
  Spacer: col(0, bar("80%", 4, C.soft), <div style={{ height: 16, borderLeft: "1px dashed #8c8c8c", alignSelf: "center" }} />, bar("80%", 4, C.soft)),

  PageHeader: col(4, <span style={{ fontSize: 8, color: "#8c8c8c" }}>首頁 / 訂單</span>, row(4, <b style={{ fontSize: 12, flex: 1 }}>頁面標題</b>, bar(22, 12, C.primary))),
  Breadcrumb: small(<Breadcrumb items={[{ title: "首頁" }, { title: "訂單" }, { title: "詳情" }]} />),
  Menu: row(8, ...["總覽", "明細", "設定"].map((t, i) => <span key={t} style={{ fontSize: 10, paddingBottom: 2, color: i ? "#595959" : C.primary, borderBottom: i ? 0 : `2px solid ${C.primary}` }}>{t}</span>)),
  Steps: small(<Steps size="small" current={1} items={[{ title: "" }, { title: "" }, { title: "" }]} style={{ width: 150 }} />, 0.8),
  Pagination: small(<Pagination simple total={50} />, 0.7),
  Dropdown: small(<Button size="small">更多 <DownOutlined /></Button>),

  Heading: <b style={{ fontSize: 18 }}>標題 Aa</b>,
  Text: col(3, bar("95%", 4), bar("90%", 4), bar("60%", 4)),
  Link: <span style={{ color: C.primary, fontSize: 12, textDecoration: "underline" }}>查看更多 →</span>,
  Icon: <SmileOutlined style={{ fontSize: 26, color: C.primary }} />,

  Form: col(3, bar("30%", 4, "#8c8c8c"), box(null, { height: 8, padding: 0 }), bar("30%", 4, "#8c8c8c"), box(null, { height: 8, padding: 0 })),
  Input: small(<Input size="small" placeholder="請輸入" style={{ width: 130 }} />),
  Search: small(<Input size="small" placeholder="搜尋…" suffix={<SearchOutlined />} style={{ width: 130 }} />),
  InputNumber: small(<InputNumber size="small" defaultValue={42} style={{ width: 100 }} />),
  Password: small(<Input.Password size="small" defaultValue="secret" style={{ width: 130 }} />),
  TextArea: box(col(3, bar("80%", 4, C.soft), bar("60%", 4, C.soft)), { width: "85%", height: 34 }),
  Select: small(<Select size="small" value="選項 A" style={{ width: 120 }} options={[{ value: "選項 A" }]} />),
  DatePicker: small(<Input size="small" value="2026-12-06" readOnly suffix="📅" style={{ width: 130 }} />),
  TimePicker: small(<Input size="small" value="10:30:00" readOnly suffix="🕒" style={{ width: 120 }} />),
  Checkbox: small(<Checkbox.Group options={["A", "B"]} value={["A"]} />, 0.85),
  Radio: small(<Radio.Group options={["A", "B"]} value="A" />, 0.85),
  Switch: <Switch size="small" checked />,
  Slider: <div style={{ width: "85%" }}><Slider value={40} /></div>,
  Rate: small(<Rate value={4} style={{ fontSize: 14 }} />, 0.8),
  Upload: box(<div style={{ textAlign: "center" }}><InboxOutlined style={{ color: C.primary, fontSize: 18 }} /></div>, { width: "80%", borderStyle: "dashed", background: "#fafafa" }),
  ColorPicker: <ColorPicker size="small" value="#1677ff" showText />,
  Segmented: small(<Segmented size="small" options={["日", "週", "月"]} />),
  Button: <Button type="primary" size="small">按鈕</Button>,

  Table: col(0, ...[0, 1, 2].map((i) => row(0, ...[0, 1, 2].map((j) => <div key={j} style={{ flex: 1, height: 11, background: i ? "#fff" : "#fafafa", borderBottom: `1px solid ${C.soft}` }} />)))),
  List: col(5, ...[0, 1].map((i) => row(5, <Avatar size={14} style={{ background: i ? "#722ed1" : C.primary, flex: "none" }} />, col(2, bar("60%", 4, "#595959"), bar("40%", 3))))),
  Descriptions: box(col(3, row(4, bar("30%", 4, "#8c8c8c"), bar("40%", 4)), row(4, bar("30%", 4, "#8c8c8c"), bar("50%", 4))), { width: "90%" }),
  Statistic: col(2, <span style={{ fontSize: 9, color: "#8c8c8c" }}>營收</span>, <b style={{ fontSize: 16, color: "#3f8600" }}>↑ 1,280</b>),
  MiniBarChart: row(3, ...[40, 65, 50, 80, 70].map((h, i) => <div key={i} style={{ flex: 1, height: h * 0.45, background: C.primary, borderRadius: "2px 2px 0 0", alignSelf: "flex-end" }} />)),
  Progress: <div style={{ width: "85%" }}><Progress percent={60} size="small" /></div>,
  Tag: row(3, <Tag color="blue">標籤</Tag>, <Tag color="green">成功</Tag>),
  Badge: <Badge count={5} size="small"><BellOutlined style={{ fontSize: 20 }} /></Badge>,
  Avatar: <Avatar.Group size="small"><Avatar style={{ background: C.primary }}>A</Avatar><Avatar style={{ background: "#722ed1" }}>B</Avatar><Avatar icon={<UserOutlined />} /></Avatar.Group>,
  Timeline: col(3, ...[0, 1, 2].map((i) => row(4, <span style={{ width: 6, height: 6, borderRadius: 3, border: `2px solid ${C.primary}`, flex: "none" }} />, bar(`${70 - i * 15}%`, 4)))),
  Tree: col(2, <span style={{ fontSize: 9 }}>▾ 總公司</span>, <span style={{ fontSize: 9, paddingLeft: 10 }}>▸ 工程部</span>, <span style={{ fontSize: 9, paddingLeft: 10 }}>▸ 設計部</span>),
  Calendar: box(<div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 2 }}>{Array.from({ length: 14 }, (_, i) => <div key={i} style={{ height: 5, background: i === 9 ? C.primary : C.soft, borderRadius: 1 }} />)}</div>, { width: "85%" }),
  Image: <div style={{ width: "85%", height: 40, borderRadius: 4, background: "linear-gradient(135deg, #bae0ff, #d3adf7)" }} />,
  Carousel: col(3, <div style={{ width: "100%", height: 30, borderRadius: 4, background: "linear-gradient(90deg, #1677ff, #722ed1)" }} />, row(3, <div style={{ margin: "0 auto", display: "flex", gap: 3 }}>{[0, 1, 2].map((i) => <span key={i} style={{ width: i ? 6 : 12, height: 3, background: i ? C.line : C.primary, borderRadius: 2 }} />)}</div>)),
  QRCode: <div style={{ width: 34, height: 34, background: "repeating-conic-gradient(#262626 0 25%, #fff 0 50%) 0 0/8px 8px", border: "3px solid #fff", outline: `1px solid ${C.line}` }} />,
  Empty: col(2, <InboxOutlined style={{ fontSize: 22, color: C.line }} />, <span style={{ fontSize: 9, color: C.text }}>沒有資料</span>),

  Alert: box(row(4, <CheckCircleFilled style={{ color: "#52c41a", fontSize: 10 }} />, bar("70%", 4, "#95de64")), { width: "90%", background: "#f6ffed", borderColor: "#b7eb8f" }),
  Result: col(2, <CheckCircleFilled style={{ color: "#52c41a", fontSize: 22 }} />, <span style={{ fontSize: 9 }}>操作成功</span>),
  Overlay: (
    <div style={{ width: "90%", height: 46, display: "flex", justifyContent: "flex-end", background: "rgba(0,0,0,.35)", borderRadius: 4, overflow: "hidden" }}>
      <div style={{ width: "55%", background: "#fff", padding: 5, display: "flex", flexDirection: "column", gap: 3 }}>
        {bar("70%", 5, "#595959")}
        {bar("90%", 4, C.soft)}
        {bar("60%", 4, C.soft)}
        <div style={{ flex: 1 }} />
        <div style={{ display: "flex", justifyContent: "flex-end" }}>{bar(14, 6, C.primary)}</div>
      </div>
    </div>
  ),
  Skeleton: row(5, <span style={{ width: 18, height: 18, borderRadius: 9, background: C.soft, flex: "none" }} />, col(3, bar("90%", 5, C.soft), bar("70%", 5, C.soft), bar("50%", 5, C.soft))),
  Spin: <Spin size="small" />,
};
