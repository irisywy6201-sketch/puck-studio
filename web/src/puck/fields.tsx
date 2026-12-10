// Editor widgets for the catalog's custom field types: color, icon, page, list, table, columns.
import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, ColorPicker, Input, InputNumber, Modal, Segmented, Select, Space, Typography } from "antd";
import {
  ArrowDownOutlined, ArrowUpOutlined, BgColorsOutlined, BlockOutlined, CloseOutlined, DatabaseOutlined, FileOutlined, InsertRowRightOutlined, PlusOutlined,
  SettingOutlined, SmileOutlined, TableOutlined, UnorderedListOutlined,
} from "@ant-design/icons";
import { FieldLabel, createUsePuck } from "@puckeditor/core";
import { ICON_NAMES } from "../shared/icons";
import { COLUMN_TYPES, COLUMN_TYPE_LABEL, STATUS_COLORS, parseCsv, statusColorOf } from "../shared/table";
import { findEntity } from "../shared/entities";
import { tableModel } from "../shared/tableModel";
import { Icon } from "./icons";
import { useNav } from "./nav";

const usePuckSel = createUsePuck();

/** Ant Design palette rows (base → light tints) plus neutrals. */
export const COLOR_PRESETS = [
  { label: "常用色", colors: ["#1677ff", "#722ed1", "#13c2c2", "#52c41a", "#eb2f96", "#f5222d", "#fa8c16", "#fadb14", "#fa541c", "#2f54eb", "#faad14", "#a0d911"] },
  { label: "深色", colors: ["#003eb3", "#391085", "#006d75", "#237804", "#9e1068", "#a8071a", "#ad4e00", "#ad8b00", "#ad2102", "#10239e", "#ad6800", "#5b8c00"] },
  { label: "淺色（背景用）", colors: ["#e6f4ff", "#f9f0ff", "#e6fffb", "#f6ffed", "#fff0f6", "#fff1f0", "#fff7e6", "#feffe6", "#fff2e8", "#f0f5ff", "#fffbe6", "#fcffe6"] },
  { label: "中性色", colors: ["#000000", "#262626", "#434343", "#595959", "#8c8c8c", "#bfbfbf", "#d9d9d9", "#f0f0f0", "#f5f5f5", "#fafafa", "#ffffff"] },
];

export function ColorInput({ value, onChange, readOnly = false, presets = COLOR_PRESETS }: { value: string; onChange: (v: string) => void; readOnly?: boolean; presets?: typeof COLOR_PRESETS }) {
  return (
    <ColorPicker
      value={value || null}
      allowClear
      showText={(c) => (value ? c.toHexString() : "預設")}
      presets={presets}
      disabled={readOnly}
      onChangeComplete={(c) => onChange(c.cleared ? "" : c.toHexString())}
      onClear={() => onChange("")}
      style={{ width: "100%", justifyContent: "flex-start" }}
    />
  );
}

export function IconInput({ value, onChange, readOnly = false }: { value: string; onChange: (v: string) => void; readOnly?: boolean }) {
  return (
    <Select
      showSearch
      allowClear
      value={value || undefined}
      placeholder="無圖示（可輸入搜尋）"
      disabled={readOnly}
      onChange={(v) => onChange(v || "")}
      style={{ width: "100%" }}
      optionFilterProp="value"
      popupMatchSelectWidth={false}
      options={ICON_NAMES.map((n) => ({
        value: n,
        label: (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Icon name={n} />
            {n.replace(/Outlined$/, "")}
          </span>
        ),
      }))}
    />
  );
}

export function PageInput({ value, onChange, readOnly }) {
  const { pages, pageId } = useNav();
  return (
    <Select
      allowClear
      value={value || undefined}
      placeholder="不連結"
      disabled={readOnly}
      onChange={(v) => onChange(v || "")}
      style={{ width: "100%" }}
      options={pages.map((p) => ({ value: p.id, label: p.id === pageId ? `${p.name}（本頁）` : p.name }))}
      notFoundContent="此專案還沒有其他頁面"
    />
  );
}

// ---------------------------------------------------------------- data model binding

export function EntityInput({ value, onChange, readOnly }) {
  const { entities } = useNav();
  const missing = value && !findEntity(entities, value);
  return (
    <>
      <Select
        allowClear
        value={value || undefined}
        placeholder={entities.length ? "不綁定（用元件自己的資料）" : "專案還沒有資料模型"}
        disabled={readOnly}
        onChange={(v) => onChange(v || "")}
        style={{ width: "100%" }}
        options={entities.map((e) => ({ value: e.key, label: `${e.name}（${e.key}）` }))}
        notFoundContent="在專案頁的「資料模型」新增"
      />
      {missing && <Typography.Text type="danger" style={{ fontSize: 12 }}>找不到資料模型「{value}」</Typography.Text>}
    </>
  );
}

export function EntityFieldsInput({ value, onChange, readOnly }) {
  const { entities } = useNav();
  const key = usePuckSel((s) => s.selectedItem?.props?.entity);
  const ent = findEntity(entities, key);
  const selected = String(value || "").split(/[,，\s]+/).filter(Boolean);
  if (!ent) return <Typography.Text type="secondary">先選擇資料模型</Typography.Text>;
  return (
    <Select
      mode="multiple"
      allowClear
      value={selected}
      placeholder="全部欄位"
      disabled={readOnly}
      onChange={(v) => onChange(ent.fields.map((f) => f.key).filter((k) => v.includes(k)).join(","))}
      style={{ width: "100%" }}
      options={ent.fields.map((f) => ({ value: f.key, label: f.label }))}
    />
  );
}

// ---------------------------------------------------------------- list editor (rows instead of "a|b" text)

const splitItems = (value, join) => {
  const s = String(value ?? "");
  if (!s.trim()) return [];
  return join === "\n" ? s.split("\n") : s.split(join.trim() ? new RegExp(`\\s*${join.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*`) : join);
};

export function ListInput({ value, onChange, readOnly, columns = ["項目"], sep = "|", join = "\n" }) {
  const parse = (v) => splitItems(v, join).map((line) => {
    if (columns.length === 1) return [line.trim()];
    const i = line.indexOf(sep);
    return i < 0 ? [line.trim(), ""] : [line.slice(0, i).trim(), line.slice(i + 1).trim()];
  });
  const [rows, setRows] = useState(() => parse(value));
  const lastEmitted = useRef(value);

  // Sync when the value changes from outside (undo, AI edit, another field).
  useEffect(() => {
    if (value !== lastEmitted.current) {
      setRows(parse(value));
      lastEmitted.current = value;
    }
  }, [value]);

  const emit = (next) => {
    setRows(next);
    const out = next.filter((r) => r.some((c) => c !== "")).map((r) => (columns.length === 1 ? r[0] : r[1] ? `${r[0]}${sep}${r[1]}` : r[0])).join(join);
    lastEmitted.current = out;
    onChange(out);
  };
  const set = (i, j, v) => emit(rows.map((r, k) => (k === i ? r.map((c, m) => (m === j ? v : c)) : r)));
  const move = (i, d) => {
    const next = [...rows];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    emit(next);
  };

  return (
    <div className="list-input">
      {columns.length > 1 && (
        <div className="list-input-head" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr)) 72px` }}>
          {columns.map((c) => <span key={c}>{c}</span>)}
        </div>
      )}
      {rows.map((r, i) => (
        <div key={i} className="list-input-row" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr)) 72px` }}>
          {columns.map((c, j) => (
            <Input key={j} size="small" value={r[j] ?? ""} placeholder={c} disabled={readOnly} onChange={(e) => set(i, j, e.target.value)} />
          ))}
          <span className="list-input-actions">
            <Button size="small" type="text" icon={<ArrowUpOutlined />} disabled={i === 0} onClick={() => move(i, -1)} aria-label="上移" />
            <Button size="small" type="text" icon={<ArrowDownOutlined />} disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label="下移" />
            <Button size="small" type="text" danger icon={<CloseOutlined />} onClick={() => emit(rows.filter((_, k) => k !== i))} aria-label="刪除" />
          </span>
        </div>
      ))}
      <Button size="small" type="dashed" block icon={<PlusOutlined />} disabled={readOnly} onClick={() => setRows([...rows, columns.map(() => "")])}>
        新增一筆
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------- table editor (spreadsheet grid ↔ CSV)

const csvCell = (v) => (/[",]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const toCsv = (grid) => grid.map((r) => r.map((c) => csvCell(c ?? "")).join(",")).join("\n");

function TableGridEditor({ grid, setGrid }) {
  const cols = Math.max(1, ...grid.map((r) => r.length));
  const norm = grid.map((r) => Array.from({ length: cols }, (_, j) => r[j] ?? ""));
  const set = (i, j, v) => setGrid(norm.map((r, a) => (a === i ? r.map((c, b) => (b === j ? v : c)) : r)));
  // Paste a block copied from Excel / Google Sheets (tab separated) starting at the focused cell.
  const onPaste = (i, j) => (e) => {
    const text = e.clipboardData.getData("text");
    if (!/[\t\n]/.test(text)) return;
    e.preventDefault();
    const block = text.replace(/\r/g, "").split("\n").filter((l, k, arr) => l !== "" || k < arr.length - 1).map((l) => l.split("\t"));
    const next = norm.map((r) => [...r]);
    block.forEach((row, a) => {
      while (next.length <= i + a) next.push(Array(cols).fill(""));
      row.forEach((v, b) => {
        while (next[i + a].length <= j + b) next.forEach((r) => r.push(""));
        next[i + a][j + b] = v.trim();
      });
    });
    setGrid(next);
  };
  return (
    <div style={{ overflow: "auto", maxHeight: "60vh" }}>
      <table className="grid-editor">
        <tbody>
          {norm.map((r, i) => (
            <tr key={i} className={i === 0 ? "grid-editor-head" : undefined}>
              <td className="grid-editor-rownum">{i === 0 ? "欄名" : i}</td>
              {r.map((c, j) => (
                <td key={j}>
                  <input value={c} onChange={(e) => set(i, j, e.target.value)} onPaste={onPaste(i, j)} placeholder={i === 0 ? `欄位 ${j + 1}` : ""} />
                </td>
              ))}
              <td>
                {i > 0 && <Button size="small" type="text" danger icon={<CloseOutlined />} onClick={() => setGrid(norm.filter((_, a) => a !== i))} aria-label="刪除此列" />}
              </td>
            </tr>
          ))}
          <tr>
            <td />
            {Array.from({ length: cols }, (_, j) => (
              <td key={j} style={{ textAlign: "center" }}>
                {cols > 1 && (
                  <Button size="small" type="text" danger onClick={() => setGrid(norm.map((r) => r.filter((_, b) => b !== j)))}>
                    刪除此欄
                  </Button>
                )}
              </td>
            ))}
            <td />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function TableInput({ value, onChange, readOnly }) {
  const [open, setOpen] = useState(false);
  const [grid, setGrid] = useState<string[][]>([]);
  const current = parseCsv(value);
  const rows = Math.max(current.length - 1, 0);
  const cols = current[0]?.length || 0;
  const start = () => {
    setGrid(current.length ? current : [["欄位 1", "欄位 2"], ["", ""]]);
    setOpen(true);
  };
  return (
    <>
      <div className="table-input-summary" onClick={readOnly ? undefined : start}>
        <div className="table-input-preview">
          {current.slice(0, 4).map((r, i) => (
            <div key={i} className={i === 0 ? "is-head" : undefined}>
              {r.slice(0, 4).map((c, j) => <span key={j}>{c}</span>)}
            </div>
          ))}
        </div>
        <Button size="small" type="primary" ghost icon={<TableOutlined />} block disabled={readOnly}>
          編輯表格（{cols} 欄 × {rows} 列）
        </Button>
      </div>
      <Modal
        title="編輯表格資料"
        open={open}
        width={880}
        okText="套用"
        cancelText="取消"
        onCancel={() => setOpen(false)}
        onOk={() => {
          onChange(toCsv(grid.filter((r, i) => i === 0 || r.some((c) => c))));
          setOpen(false);
        }}
      >
        <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
          第一列是欄位名稱。可以直接從 Excel / Google 試算表複製一整塊貼到任一格。
        </Typography.Paragraph>
        <TableGridEditor grid={grid} setGrid={setGrid} />
        <Space style={{ marginTop: 12 }}>
          <Button icon={<PlusOutlined />} onClick={() => setGrid([...grid, Array(Math.max(1, ...grid.map((r) => r.length))).fill("")])}>
            新增一列
          </Button>
          <Button icon={<PlusOutlined />} onClick={() => setGrid(grid.map((r, i) => [...r, i === 0 ? `欄位 ${r.length + 1}` : ""]))}>
            新增一欄
          </Button>
        </Space>
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- table column settings


const statusOption = (c) => ({
  value: c.value,
  label: (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <span style={{ width: 8, height: 8, borderRadius: "50%", background: c.hex }} />
      {c.label}
    </span>
  ),
});

/** Drops keys that are at their default so the stored config stays small and readable (also for AI). */
function cleanColumn(c) {
  const out = {};
  for (const [k, v] of Object.entries(c)) {
    if (k === "title" || !(v === undefined || v === null || v === "" || v === false || v === "auto" || (typeof v === "object" && !Object.keys(v).length))) out[k] = v;
  }
  return out;
}

export function ColumnsInput({ value, onChange, readOnly }) {
  const { entities } = useNav();
  const csv = usePuckSel((s) => s.selectedItem?.props?.csv);
  const legacyTag = usePuckSel((s) => s.selectedItem?.props?.tagColumn);
  const entity = usePuckSel((s) => s.selectedItem?.props?.entity);
  const entityFields = usePuckSel((s) => s.selectedItem?.props?.entityFields);
  const config = Array.isArray(value) ? value : [];
  const model = tableModel({ csv, tagColumn: legacyTag, entity, entityFields, columns: config }, entities);
  const header = model.header;
  const rows = model.cells;
  const cols = model.cols;
  const [open, setOpen] = useState<string | null>(null);

  if (!header.length) return <Typography.Text type="secondary">先在上方編輯表格資料，這裡會列出每個欄位。</Typography.Text>;

  const update = (title, patch) => {
    const cur = cleanColumn({ ...(config.find((c) => c.title === title) || { title }), ...patch });
    const next = header
      .map((h) => (h === title ? cur : config.find((c) => c.title === h)))
      .filter((c) => c && Object.keys(c).length > 1);
    onChange(next);
  };

  return (
    <div className="cols-input">
      {cols.map((c) => {
        const own = config.find((x) => x.title === c.title) || {};
        const isOpen = open === c.index;
        const filter = own.filter || (own.filterable ? "select" : "");
        const chips = [
          own.sortable && "可排序",
          filter === "select" && (own.toolbar ? "上方下拉篩選" : "下拉篩選"),
          filter === "search" && (own.toolbar ? "上方文字搜尋" : "文字搜尋"),
          own.fixed && `固定${own.fixed === "left" ? "左" : "右"}`,
          own.width && `寬 ${own.width}`,
          own.ellipsis && "截斷",
          c.type === "status" && own.statusStyle === "badge" && "圓點",
        ].filter(Boolean);
        const values = [...new Set(rows.map((r) => r[c.index]).filter(Boolean))];
        return (
          <div key={c.index} className={`cols-item${isOpen ? " is-open" : ""}`}>
            <div className="cols-row">
              <span className="cols-title" title={c.title}>{c.title || `欄位 ${c.index + 1}`}</span>
              <Select
                size="small"
                value={own.type || "auto"}
                disabled={readOnly}
                popupMatchSelectWidth={false}
                style={{ width: 132 }}
                onChange={(v) => update(c.title, { type: v })}
                options={[{ value: "auto", label: `自動：${COLUMN_TYPE_LABEL[c.inferred]}` }, ...COLUMN_TYPES.map(({ value: v, label }) => ({ value: v, label }))]}
              />
              <Button
                size="small"
                type={isOpen ? "primary" : "text"}
                icon={<SettingOutlined />}
                aria-label="更多欄位設定"
                onClick={() => setOpen(isOpen ? null : c.index)}
              />
            </div>
            {!isOpen && chips.length > 0 && <div className="cols-chips">{chips.join(" · ")}</div>}
            {isOpen && (
              <div className="cols-detail">
                <Space wrap size={[12, 4]}>
                  <Checkbox checked={!!own.sortable} disabled={readOnly} onChange={(e) => update(c.title, { sortable: e.target.checked })}>可排序</Checkbox>
                  <Checkbox checked={!!own.ellipsis} disabled={readOnly} onChange={(e) => update(c.title, { ellipsis: e.target.checked })}>太長顯示「…」</Checkbox>
                </Space>
                <div className="cols-field">
                  <span>篩選</span>
                  <Segmented
                    size="small"
                    value={filter}
                    disabled={readOnly}
                    onChange={(v) => update(c.title, { filter: v, filterable: undefined, ...(v ? {} : { toolbar: undefined }) })}
                    options={[{ label: "不篩選", value: "" }, { label: "下拉選項", value: "select" }, { label: "文字搜尋", value: "search" }]}
                  />
                </div>
                {filter && (
                  <div className="cols-field">
                    <span />
                    <Checkbox checked={!!own.toolbar} disabled={readOnly} onChange={(e) => update(c.title, { toolbar: e.target.checked })}>
                      放在表格上方（不放在欄位標題）
                    </Checkbox>
                  </div>
                )}
                <div className="cols-field">
                  <span>寬度</span>
                  <InputNumber size="small" min={40} max={800} step={10} placeholder="自動" value={own.width} disabled={readOnly} onChange={(v) => update(c.title, { width: v || undefined })} suffix="px" style={{ width: 110 }} />
                </div>
                <div className="cols-field">
                  <span>固定</span>
                  <Segmented size="small" value={own.fixed || ""} disabled={readOnly} onChange={(v) => update(c.title, { fixed: v })} options={[{ label: "不固定", value: "" }, { label: "左側", value: "left" }, { label: "右側", value: "right" }]} />
                </div>
                {c.type === "link" && (
                  <div className="cols-field">
                    <span>連到</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <PageInput value={own.linkTo} readOnly={readOnly} onChange={(v) => update(c.title, { linkTo: v })} />
                    </div>
                  </div>
                )}
                {c.type === "status" && (
                  <>
                    <div className="cols-field">
                      <span>樣式</span>
                      <Segmented size="small" value={own.statusStyle || "tag"} disabled={readOnly} onChange={(v) => update(c.title, { statusStyle: v === "tag" ? "" : v })} options={[{ label: "標籤", value: "tag" }, { label: "圓點＋文字", value: "badge" }]} />
                    </div>
                    <div className="cols-status">
                      {values.map((v) => (
                        <div key={v} className="cols-field">
                          <span title={v}>{v}</span>
                          <Select
                            size="small"
                            value={own.status?.[v] || statusColorOf(v)}
                            disabled={readOnly}
                            style={{ flex: 1, minWidth: 0 }}
                            popupMatchSelectWidth={false}
                            onChange={(color) => update(c.title, { status: { ...(own.status || {}), [v]: color } })}
                            options={STATUS_COLORS.map(statusOption)}
                          />
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- overlay picker (Button / Link → popup or drawer)

const ROOT_ZONE = "root:default-zone";

/** All Overlay components on the page, including ones nested in containers. */
function findOverlays(items: any[], out: any[] = []): any[] {
  for (const item of items || []) {
    if (!item?.props) continue;
    if (item.type === "Overlay") out.push(item);
    for (const v of Object.values(item.props)) if (Array.isArray(v) && v.some((x) => x?.type && x?.props)) findOverlays(v, out);
  }
  return out;
}

export function OverlayInput({ value, onChange, readOnly }) {
  const content = usePuckSel((s) => s.appState.data.content);
  const dispatch = usePuckSel((s) => s.dispatch);
  const getItemSelector = usePuckSel((s) => s.getSelectorForId);
  const buttonText = usePuckSel((s) => s.selectedItem?.props?.text);
  const overlays = findOverlays(content);
  const missing = value && !overlays.some((o) => o.props.id === value);
  const kindLabel = (k) => (k === "drawer" ? "側邊抽屜" : "彈窗");

  // Adds a new Overlay at the bottom of the page and links this button to it.
  const create = (kind) => {
    const id = `Overlay-${crypto.randomUUID()}`;
    const index = content.length;
    dispatch({ type: "insert", componentType: "Overlay", destinationIndex: index, destinationZone: ROOT_ZONE, id });
    dispatch({
      type: "replace",
      destinationIndex: index,
      destinationZone: ROOT_ZONE,
      data: { type: "Overlay", props: { title: buttonText || "彈窗標題", kind, width: kind === "drawer" ? 560 : 520, content: [], okText: "確定", cancelText: "取消", danger: false, okMessage: "", okLinkTo: "", id } },
    });
    onChange(id);
  };
  const goTo = () => {
    const itemSelector = getItemSelector?.(value);
    if (itemSelector) dispatch({ type: "setUi", ui: { itemSelector } });
  };

  return (
    <Space orientation="vertical" size={6} style={{ width: "100%" }}>
      <Select
        allowClear
        value={value || undefined}
        placeholder={overlays.length ? "不開啟" : "此頁還沒有彈窗，可用下方按鈕新增"}
        disabled={readOnly}
        status={missing ? "error" : undefined}
        onChange={(v) => onChange(v || "")}
        style={{ width: "100%" }}
        options={[
          ...(missing ? [{ value, label: "（已刪除的彈窗）" }] : []),
          ...overlays.map((o) => ({ value: o.props.id, label: `${kindLabel(o.props.kind)}：${o.props.title || "未命名"}` })),
        ]}
      />
      {missing && <Typography.Text type="danger" style={{ fontSize: 12 }}>這個彈窗已被刪除，請重新選擇。</Typography.Text>}
      {!readOnly && (
        <Space size={6} wrap>
          {value && !missing ? (
            <Button size="small" onClick={goTo}>編輯這個彈窗</Button>
          ) : (
            <>
              <Button size="small" icon={<PlusOutlined />} onClick={() => create("modal")}>新增彈窗</Button>
              <Button size="small" icon={<PlusOutlined />} onClick={() => create("drawer")}>新增側邊抽屜</Button>
            </>
          )}
        </Space>
      )}
    </Space>
  );
}

const WIDGETS = {
  color: { Input: ColorInput, icon: <BgColorsOutlined /> },
  icon: { Input: IconInput, icon: <SmileOutlined /> },
  page: { Input: PageInput, icon: <FileOutlined /> },
  list: { Input: ListInput, icon: <UnorderedListOutlined /> },
  table: { Input: TableInput, icon: <TableOutlined /> },
  columns: { Input: ColumnsInput, icon: <InsertRowRightOutlined /> },
  overlay: { Input: OverlayInput, icon: <BlockOutlined /> },
  entity: { Input: EntityInput, icon: <DatabaseOutlined /> },
  entityFields: { Input: EntityFieldsInput, icon: <DatabaseOutlined /> },
};

/** Turns catalog field definitions into Puck field definitions (recursing into array fields). */
export function toPuckFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([name, f]) => [name, toPuckField(f)]));
}

function toPuckField(f) {
  const w = WIDGETS[f.type];
  if (w) {
    const { Input } = w;
    return {
      type: "custom",
      label: f.label,
      render: ({ value, onChange, readOnly, field }) => (
        <FieldLabel label={field.label || f.label} icon={w.icon} el="div" readOnly={readOnly}>
          <Input value={value} onChange={onChange} readOnly={readOnly} columns={f.columns} sep={f.sep} join={f.join} />
        </FieldLabel>
      ),
    };
  }
  if (f.type === "array") {
    return {
      ...f,
      arrayFields: toPuckFields(f.arrayFields),
      getItemSummary: (item, i) => item?.label || item?.title || `項目 ${i + 1}`,
    };
  }
  return f;
}
