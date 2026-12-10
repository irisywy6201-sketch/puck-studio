// Data model ("資料模型"): project-level entities such as 客訴 or 訂單 with typed fields and mock rows.
// Tables, detail lists (Descriptions) and forms can bind to an entity instead of carrying their own
// copy of the data, so a field is defined once and every page follows. The code export turns them
// into TypeScript interfaces + mock data.

export type EntityFieldType = "text" | "number" | "money" | "percent" | "date" | "status" | "link" | "user" | "progress" | "twoline";

export type EntityField = {
  key: string; // code name, e.g. "severity"
  label: string; // display name, e.g. "嚴重度"
  type: EntityFieldType;
  /** status fields: allowed values and their color (success | processing | warning | error | default | purple ...) */
  options?: { value: string; color: string }[];
  required?: boolean;
};

export type Entity = {
  id: string;
  name: string; // display name, e.g. "客訴"
  key: string; // TypeScript type name, e.g. "Complaint"
  fields: EntityField[];
  rows: Record<string, string>[];
};

export const ENTITY_HELP = `Data model (project.entities): reusable records that tables, detail lists and forms bind to.
{ "name": "客訴", "key": "Complaint", "fields": [
    { "key": "no", "label": "客訴單號", "type": "link" },
    { "key": "severity", "label": "嚴重度", "type": "status", "options": [ { "value": "Critical", "color": "error" }, { "value": "Minor", "color": "default" } ], "required": true },
    { "key": "owner", "label": "負責人", "type": "user" } ],
  "rows": [ { "no": "CMP-001", "severity": "Critical", "owner": "王小明" } ] }
key = PascalCase type name; field keys = camelCase identifiers; the FIRST field is the record id (used in detail-page links).
Field types: text, number, money, percent, date, status, link, user, progress, twoline.
Binding: Table.entity / Descriptions.entity / Form.entity = the entity key (e.g. "Complaint"); entityFields = comma separated field keys
to show ("" = all). A Table bound to an entity ignores csv; its rowLink opens the detail page with ?id=<first field value>, and a
Descriptions with record "url" on that page shows that record. Form.entity adds one input per field (status → select, date → date picker,
number/money → number input; required fields are marked) before the Form's own child components.`;

export const findEntity = (entities: Entity[] | undefined, key?: string) => (key ? (entities || []).find((e) => e.key === key) : undefined);

/** Field keys from a comma separated list ("" = all fields), in the entity's field order. */
export function pickFields(entity: Entity, keys?: string): EntityField[] {
  const wanted = String(keys || "").split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
  return wanted.length ? entity.fields.filter((f) => wanted.includes(f.key)) : entity.fields;
}

/** The id (first field) of a row. */
export const rowId = (entity: Entity, row: Record<string, string>) => String(row?.[entity.fields[0]?.key] ?? "");

/** Status colors of a field as { value: color }. */
export const statusMap = (f: EntityField) => Object.fromEntries((f.options || []).map((o) => [o.value, o.color]));

/** A bound table as the same shape an unbound one has: header + rows of cells + column settings. */
export function entityTable(entity: Entity, keys?: string) {
  const fields = pickFields(entity, keys);
  return {
    fields,
    header: fields.map((f) => f.label),
    rows: entity.rows.map((r) => fields.map((f) => String(r[f.key] ?? ""))),
    ids: entity.rows.map((r) => rowId(entity, r)),
    columns: fields.map((f) => ({ title: f.label, type: f.type, ...(f.type === "status" && f.options?.length ? { status: statusMap(f) } : {}) })),
  };
}

/** The record a detail view shows: "url" = the ?id= value (first row if missing), or a 1-based row number. */
export function pickRecord(entity: Entity, record: string | number | undefined, urlId?: string | null) {
  if (record === "url" || record === undefined || record === "") {
    return entity.rows.find((r) => rowId(entity, r) === urlId) || entity.rows[0];
  }
  return entity.rows[Math.max((Number(record) || 1) - 1, 0)] || entity.rows[0];
}

/** Valid identifier for code: "Complaint", "ownerName". */
export const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
