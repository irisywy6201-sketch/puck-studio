// Edits the project's data model (shared/entities.ts): entities such as 客訴 / 訂單, their typed fields
// and mock rows. Tables, detail lists and forms bind to them in the editor.
import { useEffect, useState } from "react";
import { App, Button, Checkbox, Drawer, Empty, Input, Popconfirm, Popover, Select, Space, Tag, Typography } from "antd";
import { ArrowDownOutlined, ArrowUpOutlined, DatabaseOutlined, DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import { api, type Entity, type EntityField, type Project } from "../lib/api";
import { IDENT_RE } from "../shared/entities";
import { COLUMN_TYPES, STATUS_COLORS, parseCsv, statusColorOf } from "../shared/table";
import { TableInput } from "../puck/fields";

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const toCsv = (rows: string[][]) => rows.map((r) => r.map((c) => csvCell(String(c ?? ""))).join(",")).join("\n");

/** Entity rows ⇄ CSV with the field labels as header (the spreadsheet editor works on CSV). */
const rowsToCsv = (e: Entity) => toCsv([e.fields.map((f) => f.label), ...e.rows.map((r) => e.fields.map((f) => r[f.key] ?? ""))]);
function csvToRows(e: Entity, csv: string) {
  const [header = [], ...rows] = parseCsv(csv);
  const keyAt = header.map((h) => e.fields.find((f) => f.label === h.trim())?.key);
  return rows.map((r) => Object.fromEntries(e.fields.map((f) => [f.key, r[keyAt.indexOf(f.key)] ?? ""])));
}

const nextName = (base: string, taken: string[]) => {
  let i = 1;
  while (taken.includes(`${base}${i}`)) i++;
  return `${base}${i}`;
};

function StatusOptions({ field, onChange }: { field: EntityField; onChange: (options: EntityField["options"]) => void }) {
  const options = field.options || [];
  const set = (i: number, patch: Partial<{ value: string; color: string }>) => onChange(options.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  return (
    <Space orientation="vertical" style={{ width: 300 }}>
      {options.map((o, i) => (
        <Space.Compact key={i} block>
          <Input value={o.value} placeholder="狀態值" onChange={(e) => set(i, { value: e.target.value })} />
          <Select
            value={o.color}
            style={{ width: 130 }}
            onChange={(color) => set(i, { color })}
            options={STATUS_COLORS.map((c) => ({ value: c.value, label: c.label.replace(/（.*/, "") }))}
          />
          <Button icon={<DeleteOutlined />} onClick={() => onChange(options.filter((_, j) => j !== i))} aria-label="刪除選項" />
        </Space.Compact>
      ))}
      <Button size="small" type="dashed" block icon={<PlusOutlined />} onClick={() => onChange([...options, { value: "", color: "default" }])}>
        新增狀態值
      </Button>
    </Space>
  );
}

function EntityEditor({ entity, onChange, onDelete, taken }: { entity: Entity; onChange: (e: Entity) => void; onDelete: () => void; taken: string[] }) {
  const setField = (i: number, patch: Partial<EntityField>) => {
    const fields = entity.fields.map((f, j) => (j === i ? { ...f, ...patch } : f));
    // Renaming a field key keeps its data.
    const oldKey = entity.fields[i].key;
    const rows = patch.key && patch.key !== oldKey ? entity.rows.map(({ [oldKey]: v, ...r }) => ({ ...r, [patch.key as string]: v ?? "" })) : entity.rows;
    onChange({ ...entity, fields, rows });
  };
  const move = (i: number, d: number) => {
    const fields = [...entity.fields];
    [fields[i], fields[i + d]] = [fields[i + d], fields[i]];
    onChange({ ...entity, fields });
  };
  const addField = () => {
    const key = nextName("field", entity.fields.map((f) => f.key));
    onChange({ ...entity, fields: [...entity.fields, { key, label: `欄位 ${entity.fields.length + 1}`, type: "text" }] });
  };
  const badKey = !IDENT_RE.test(entity.key) || taken.includes(entity.key);

  return (
    <Space orientation="vertical" size={20} style={{ width: "100%" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 12, alignItems: "end" }}>
        <div>
          <Typography.Text strong>名稱</Typography.Text>
          <Input value={entity.name} placeholder="例如：客訴" onChange={(e) => onChange({ ...entity, name: e.target.value })} />
        </div>
        <div>
          <Typography.Text strong>程式名稱（TypeScript 型別）</Typography.Text>
          <Input value={entity.key} status={badKey ? "error" : undefined} placeholder="例如：Complaint" onChange={(e) => onChange({ ...entity, key: e.target.value.trim() })} />
        </div>
        <Popconfirm title="刪除這個資料模型？" description="綁定它的表格、描述列表、表單會顯示「找不到資料模型」。" okButtonProps={{ danger: true }} onConfirm={onDelete}>
          <Button danger icon={<DeleteOutlined />}>刪除</Button>
        </Popconfirm>
      </div>
      {badKey && <Typography.Text type="danger">程式名稱要用英文字母開頭、只含英數字，且不能重複（例如 Complaint、SalesOrder）。</Typography.Text>}

      <div>
        <Typography.Title level={5} style={{ marginTop: 0 }}>
          欄位
          <Typography.Text type="secondary" style={{ fontSize: 12, fontWeight: 400, marginLeft: 8 }}>
            第一個欄位是這筆資料的編號（表格點列進詳情頁時用它找資料）
          </Typography.Text>
        </Typography.Title>
        <div className="entity-fields">
          <div className="entity-fields-head">
            <span>顯示名稱</span>
            <span>程式名稱</span>
            <span>型別</span>
            <span>必填</span>
            <span />
          </div>
          {entity.fields.map((f, i) => (
            <div key={i} className="entity-fields-row">
              <Input value={f.label} onChange={(e) => setField(i, { label: e.target.value })} />
              <Input value={f.key} status={IDENT_RE.test(f.key) ? undefined : "error"} onChange={(e) => setField(i, { key: e.target.value.trim() })} />
              <Space.Compact block>
                <Select
                  value={f.type}
                  style={{ width: "100%" }}
                  onChange={(type) => setField(i, { type })}
                  options={COLUMN_TYPES.map((t) => ({ value: t.value, label: t.label.replace(/（.*/, "") }))}
                />
                {f.type === "status" && (
                  <Popover trigger="click" title="狀態值與顏色" content={<StatusOptions field={f} onChange={(options) => setField(i, { options })} />}>
                    <Button>選項 {f.options?.length || 0}</Button>
                  </Popover>
                )}
              </Space.Compact>
              <Checkbox checked={!!f.required} onChange={(e) => setField(i, { required: e.target.checked })} />
              <Space size={0}>
                <Button size="small" type="text" icon={<ArrowUpOutlined />} disabled={i === 0} onClick={() => move(i, -1)} aria-label="上移" />
                <Button size="small" type="text" icon={<ArrowDownOutlined />} disabled={i === entity.fields.length - 1} onClick={() => move(i, 1)} aria-label="下移" />
                <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => onChange({ ...entity, fields: entity.fields.filter((_, j) => j !== i) })} aria-label="刪除欄位" />
              </Space>
            </div>
          ))}
        </div>
        <Button type="dashed" icon={<PlusOutlined />} onClick={addField} style={{ marginTop: 8 }}>
          新增欄位
        </Button>
      </div>

      <div>
        <Typography.Title level={5} style={{ marginTop: 0 }}>
          假資料（{entity.rows.length} 筆）
        </Typography.Title>
        {entity.fields.length ? (
          <TableInput value={rowsToCsv(entity)} onChange={(csv) => onChange({ ...entity, rows: csvToRows(entity, csv) })} readOnly={false} />
        ) : (
          <Typography.Text type="secondary">先新增欄位</Typography.Text>
        )}
        {entity.fields.some((f) => f.type === "status") && entity.rows.length > 0 && (
          <div style={{ marginTop: 8 }}>
            {entity.fields
              .filter((f) => f.type === "status")
              .map((f) => (
                <Space key={f.key} wrap size={4} style={{ marginRight: 12 }}>
                  <Typography.Text type="secondary">{f.label}：</Typography.Text>
                  {[...new Set(entity.rows.map((r) => r[f.key]).filter(Boolean))].map((v) => (
                    <Tag key={v} color={statusColorOf(v, Object.fromEntries((f.options || []).map((o) => [o.value, o.color])))}>
                      {v}
                    </Tag>
                  ))}
                </Space>
              ))}
          </div>
        )}
      </div>
    </Space>
  );
}

export default function EntitiesDrawer({ open, onClose, project, onSaved }: { open: boolean; onClose: () => void; project: Project; onSaved: (p: Project) => void }) {
  const { message } = App.useApp();
  const [entities, setEntities] = useState<Entity[]>([]);
  const [active, setActive] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setEntities(project.entities || []);
      setActive(0);
    }
  }, [open, project]);

  const add = () => {
    const key = nextName("Entity", entities.map((e) => e.key));
    setEntities([
      ...entities,
      { id: "", name: "新資料模型", key, fields: [{ key: "id", label: "編號", type: "link" }, { key: "name", label: "名稱", type: "text" }, { key: "status", label: "狀態", type: "status" }], rows: [] },
    ]);
    setActive(entities.length);
  };

  const save = async () => {
    setSaving(true);
    try {
      const saved = await api.updateProject(project.id, { entities });
      message.success("資料模型已儲存");
      onSaved(saved);
      onClose();
    } catch (e: any) {
      message.error(e.body?.errors?.join("；") || e.message);
    } finally {
      setSaving(false);
    }
  };

  const current = entities[active];
  return (
    <Drawer
      title="資料模型（整個專案共用）"
      open={open}
      onClose={onClose}
      size={1040}
      extra={
        <Space>
          <Button onClick={onClose}>取消</Button>
          <Button type="primary" loading={saving} onClick={save}>
            儲存
          </Button>
        </Space>
      }
    >
      <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
        先在這裡定義「客訴」「訂單」這類資料的欄位和假資料，再把表格、描述列表、表單「綁定」到它：欄位和資料只改這裡一次，所有頁面跟著變；匯出程式碼時也會產生對應的 TypeScript 型別。
      </Typography.Paragraph>
      <div className="entities-layout">
        <div className="entities-list">
          {entities.map((e, i) => (
            <button type="button" key={i} className={`entities-item${i === active ? " is-active" : ""}`} onClick={() => setActive(i)}>
              <DatabaseOutlined />
              <span>
                <b>{e.name || "（未命名）"}</b>
                <small>
                  {e.key} · {e.fields.length} 欄 · {e.rows.length} 筆
                </small>
              </span>
            </button>
          ))}
          <Button type="dashed" block icon={<PlusOutlined />} onClick={add}>
            新增資料模型
          </Button>
        </div>
        <div style={{ minWidth: 0 }}>
          {current ? (
            <EntityEditor
              key={active}
              entity={current}
              taken={entities.filter((_, i) => i !== active).map((e) => e.key)}
              onChange={(e) => setEntities(entities.map((x, i) => (i === active ? e : x)))}
              onDelete={() => {
                setEntities(entities.filter((_, i) => i !== active));
                setActive(0);
              }}
            />
          ) : (
            <Empty description="還沒有資料模型" />
          )}
        </div>
      </div>
    </Drawer>
  );
}
