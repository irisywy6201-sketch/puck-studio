"use client";
// Data table used by Puck Studio prototypes AND copied as-is into exported Next.js code
// (src/components/studio/DataTable.tsx), so the exported page looks exactly like the prototype.
// Only antd + React + ./table-utils: no studio-specific imports.

import { Alert, Avatar, Badge, Button, Dropdown, Empty, Flex, Input, Popconfirm, Progress, Select, Skeleton, Space, Table, Tag as AntTag, Typography } from "antd";
import { DownOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import { useEffect, useState, type Key, type ReactNode } from "react";
import { cellNumber, formatNumberCell, isNumericType, statusColorOf } from "./table-utils";

export type DataColumn = {
  title: string;
  dataIndex: string;
  /** text | number | money | percent | date | status | link | user | progress | twoline */
  type: string;
  width?: number;
  fixed?: "left" | "right";
  ellipsis?: boolean;
  sortable?: boolean;
  /** "select" = dropdown of the column's values, "search" = text contains, "" = none */
  filter?: "select" | "search" | "";
  /** show the filter above the table instead of in the column header */
  toolbar?: boolean;
  /** status value → color (success | processing | warning | error | default | any antd color) */
  status?: Record<string, string>;
  statusStyle?: "tag" | "badge";
};

export type DataRow = { key: Key } & Record<string, any>;
export type RowAction = { name: string; /** only on rows containing this value */ when?: string };

export type DataTableProps = {
  columns: DataColumn[];
  rows: DataRow[];
  title?: string;
  search?: boolean;
  searchPlaceholder?: string;
  state?: "data" | "empty" | "loading";
  emptyText?: string;
  emptyAction?: string;
  actions?: RowAction[];
  actionsTitle?: string;
  selectable?: boolean;
  batchActions?: string[];
  preselect?: number;
  pagination?: boolean;
  /** total shown by the pagination (the "real" row count) */
  total?: number;
  pageSize?: number;
  size?: "small" | "middle" | "large";
  bordered?: boolean;
  sticky?: boolean;
  onRowClick?: (row: DataRow) => void;
  /** click on a "link" cell; undefined = not clickable */
  onLinkClick?: (column: DataColumn, row: DataRow) => void;
  onAction?: (action: string, row: DataRow) => void;
  onBatchAction?: (action: string, keys: Key[]) => void;
};

const AVATAR_BG = ["#1677ff", "#722ed1", "#13c2c2", "#52c41a", "#eb2f96", "#fa8c16", "#2f54eb"];
const SEMANTIC = ["success", "processing", "warning", "error", "default"];
const DANGER_RE = /刪除|移除|作廢|註銷/;
const hashOf = (s: string) => [...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0);
const mainOf = (s: unknown) => String(s ?? "").split("|")[0].trim();
const includesKw = (v: unknown, kw: string) => String(v ?? "").toLowerCase().includes(String(kw).trim().toLowerCase());
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Highlights search keyword matches with antd <Typography.Text mark>. */
function hl(text: string, kws: string[]): ReactNode {
  const list = kws.map((k) => String(k || "").trim()).filter(Boolean);
  if (!list.length) return text;
  const re = new RegExp(`(${list.map(escapeRe).join("|")})`, "gi");
  return String(text).split(re).map((part, i) => (i % 2 ? <Typography.Text key={i} mark>{part}</Typography.Text> : part));
}

function StatusCell({ value, color, badge }: { value: string; color: string; badge?: boolean }) {
  const semantic = SEMANTIC.includes(color);
  if (badge) return <Badge status={semantic ? (color as any) : undefined} color={semantic ? undefined : color} text={value} />;
  return <Tag color={color}>{value}</Tag>;
}
// Tag without the default right margin (table cells).
const Tag = ({ color, children }: { color: string; children: ReactNode }) => (
  <AntTag color={color} style={{ marginInlineEnd: 0 }}>
    {children}
  </AntTag>
);

/** Main text + small grey second line. */
const TwoLine = ({ main, sub }: { main: ReactNode; sub?: ReactNode }) => (
  <Flex vertical style={{ lineHeight: 1.4 }}>
    <span>{main}</span>
    {sub && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{sub}</Typography.Text>}
  </Flex>
);

function SearchFilter({ title, setSelectedKeys, selectedKeys, confirm, clearFilters }: any) {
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

function ActionLink({ name, onClick }: { name: string; onClick: () => void }) {
  if (!DANGER_RE.test(name))
    return (
      <Typography.Link onClick={(e) => { e.preventDefault(); onClick(); }}>
        {name}
      </Typography.Link>
    );
  return (
    <Popconfirm title={`確定要${name}嗎？`} description="此動作無法復原。" okText={name} cancelText="取消" okButtonProps={{ danger: true }} onConfirm={onClick}>
      <Typography.Link type="danger" onClick={(e) => e.preventDefault()}>{name}</Typography.Link>
    </Popconfirm>
  );
}

export default function DataTable(props: DataTableProps) {
  const {
    columns: cols, rows, title, search, searchPlaceholder, state = "data", emptyText, emptyAction, actions = [], actionsTitle,
    selectable, batchActions = [], preselect = 0, pagination, total, pageSize, size, bordered, sticky,
    onRowClick, onLinkClick, onAction, onBatchAction,
  } = props;
  const loading = state === "loading";
  const empty = state === "empty";
  const values = (rec: DataRow) => cols.map((c) => rec[c.dataIndex]);

  // Filters: toolbar dropdowns / inputs, the keyword box, and antd header filters.
  const [toolValues, setToolValues] = useState<Record<string, string>>({});
  const [keyword, setKeyword] = useState("");
  const [headerFilters, setHeaderFilters] = useState<Record<string, any>>({});
  const toolCols = cols.filter((c) => c.toolbar && c.filter);

  const filteredRows = rows.filter(
    (rec) =>
      toolCols.every((c) => {
        const v = toolValues[c.dataIndex];
        if (!v) return true;
        return c.filter === "search" ? includesKw(rec[c.dataIndex], v) : mainOf(rec[c.dataIndex]) === v;
      }) && (!keyword.trim() || values(rec).some((cell) => includesKw(cell, keyword))),
  );
  const filtering = !!keyword.trim() || Object.values(toolValues).some(Boolean) || Object.values(headerFilters).some((v) => v && v.length);
  const data: DataRow[] = empty ? [] : loading ? Array.from({ length: 5 }, (_, i) => ({ key: i })) : filteredRows;

  const [selected, setSelected] = useState<Key[]>([]);
  useEffect(() => {
    setSelected(rows.slice(0, preselect).map((r) => r.key));
  }, [preselect, selectable, rows.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const skeleton = () => <Skeleton.Input active size="small" block style={{ height: 14, minWidth: 48 }} />;

  const renderCell = (col: DataColumn, v: unknown, rec: DataRow, kws: string[]): ReactNode => {
    const s = String(v ?? "");
    if (!s) return null;
    const H = (t: string) => hl(t, kws);
    switch (col.type) {
      case "number":
      case "money":
      case "percent":
        return formatNumberCell(s);
      case "status":
        return <StatusCell value={s} color={statusColorOf(s, col.status)} badge={col.statusStyle === "badge"} />;
      case "link":
        return (
          <Typography.Link
            onClick={(e) => {
              e.preventDefault();
              if (!onLinkClick) return;
              e.stopPropagation();
              onLinkClick(col, rec);
            }}
          >
            {H(s)}
          </Typography.Link>
        );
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
  };

  const columns: any[] = cols.map((col) => {
    const k = col.dataIndex;
    const numeric = isNumericType(col.type) || col.type === "progress";
    const distinct = [...new Set(rows.map((r) => mainOf(r[k])).filter(Boolean))];
    const mode = col.toolbar ? "" : col.filter || ""; // toolbar filters replace the header filter
    const kws = [keyword, toolValues[k] && col.filter === "search" ? toolValues[k] : "", ...(mode === "search" ? headerFilters[k] || [] : [])];
    return {
      title: col.title,
      dataIndex: k,
      key: k,
      align: isNumericType(col.type) ? "right" : undefined,
      width: col.width || undefined,
      fixed: col.fixed || undefined,
      ellipsis: col.ellipsis ? { showTitle: true } : undefined,
      sorter: col.sortable
        ? (a: DataRow, b: DataRow) => (numeric ? (cellNumber(a[k]) || 0) - (cellNumber(b[k]) || 0) : String(a[k]).localeCompare(String(b[k]), "zh-Hant"))
        : undefined,
      ...(mode === "select" && {
        filters: distinct.map((v) => ({ text: v, value: v })),
        filterSearch: distinct.length > 6,
        onFilter: (v: any, rec: DataRow) => mainOf(rec[k]) === v,
      }),
      ...(mode === "search" && {
        filterDropdown: (fp: any) => <SearchFilter title={col.title} {...fp} />,
        filterIcon: (on: boolean) => <SearchOutlined style={{ color: on ? "#1677ff" : undefined }} />,
        onFilter: (v: any, rec: DataRow) => includesKw(rec[k], v),
      }),
      render: loading ? skeleton : (v: unknown, rec: DataRow) => renderCell(col, v, rec, kws),
    };
  });

  if (actions.length)
    columns.push({
      title: actionsTitle || "操作",
      key: "__actions",
      fixed: "right",
      render: loading
        ? skeleton
        : (_: unknown, rec: DataRow) => {
            const vis = actions.filter((a) => !a.when || values(rec).some((c) => mainOf(c) === a.when));
            const shown = vis.length > 3 ? vis.slice(0, 2) : vis;
            const more = vis.length > 3 ? vis.slice(2) : [];
            return (
              <Space size={12} style={{ whiteSpace: "nowrap" }} onClick={(e) => e.stopPropagation()}>
                {shown.map((a) => <ActionLink key={a.name} name={a.name} onClick={() => onAction?.(a.name, rec)} />)}
                {more.length > 0 && (
                  <Dropdown menu={{ items: more.map((a) => ({ key: a.name, label: a.name, danger: DANGER_RE.test(a.name) })), onClick: ({ key }) => onAction?.(String(key), rec) }}>
                    <Typography.Link onClick={(e) => e.preventDefault()}>
                      更多 <DownOutlined style={{ fontSize: 10 }} />
                    </Typography.Link>
                  </Dropdown>
                )}
              </Space>
            );
          },
    });

  const goRow = !loading && !empty ? onRowClick : undefined;
  const size_ = Number(pageSize) || 10;
  const hasToolbar = !!title || !!search || toolCols.length > 0;

  return (
    <Flex vertical gap={8} style={{ minWidth: 0 }}>
      {hasToolbar && (
        <Flex justify="space-between" align="center" gap={12} wrap>
          {title && <Typography.Title level={5} style={{ margin: 0 }}>{title}</Typography.Title>}
          <Space wrap style={{ marginLeft: "auto" }}>
            {toolCols.map((c) => {
              const k = c.dataIndex;
              const set = (v?: string) => setToolValues((old) => ({ ...old, [k]: v || "" }));
              if (c.filter === "search")
                return (
                  <Input key={k} allowClear prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />} placeholder={c.title} value={toolValues[k] || ""} onChange={(e) => set(e.target.value)} style={{ width: 180 }} />
                );
              const opts = [...new Set(rows.map((r) => mainOf(r[k])).filter(Boolean))].map((v) => ({ value: v, label: v }));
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
              {batchActions.map((b) => (
                <Button key={b} size="small" danger={DANGER_RE.test(b)} onClick={() => onBatchAction?.(b, selected)}>
                  {b}
                </Button>
              ))}
            </Space>
          }
          action={<Typography.Link onClick={() => setSelected([])}>取消選擇</Typography.Link>}
        />
      )}
      <Table<DataRow>
        key={`ps${size_}`}
        columns={columns}
        dataSource={data}
        size={size}
        bordered={bordered}
        sticky={sticky || undefined}
        scroll={{ x: "max-content" }}
        rowSelection={selectable ? { selectedRowKeys: selected, onChange: setSelected, fixed: true } : undefined}
        onChange={(_, filters) => setHeaderFilters(filters || {})}
        onRow={
          goRow
            ? (rec) => ({
                style: { cursor: "pointer" },
                onClick: (e) => {
                  if ((e.target as Element).closest?.(".ant-table-selection-column, a, button, .ant-dropdown-trigger")) return;
                  goRow(rec);
                },
              })
            : undefined
        }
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
