// A Table component's props → columns + rows for runtime/DataTable.tsx. Data comes from the CSV or,
// when the table is bound to a data-model entity, from the entity. Shared by the studio renderer,
// the column-settings editor and the code export, so all three agree on columns and types.

import { entityTable, findEntity, type Entity } from "./entities.ts";
import { parseCsv, resolveColumns } from "./table.ts";

/** Entity column settings overridden by the component's own column settings (matched by title). */
export function mergeColumns(base: any[], explicit: any[] = []) {
  const byTitle = Object.fromEntries((Array.isArray(explicit) ? explicit : []).filter((c) => c?.title).map((c) => [c.title, c]));
  return base.map((b) => {
    const e = byTitle[b.title];
    if (!e) return b;
    const { type, ...rest } = e;
    return { ...b, ...rest, ...(type && type !== "auto" ? { type } : {}) };
  });
}

export type TableModel = {
  entity: Entity | undefined;
  /** resolved column settings (shared/table.ts resolveColumns) + dataIndex */
  cols: (ReturnType<typeof resolveColumns>[number] & { dataIndex: string; filter: string })[];
  header: string[];
  /** cell strings per row */
  cells: string[][];
  /** record id per row (entity tables only) */
  ids: string[];
};

export function tableModel(props: Record<string, any>, entities: Entity[] | undefined): TableModel {
  const entity = findEntity(entities, props.entity);
  let header: string[], cells: string[][], ids: string[], resolved, keys: string[];
  if (entity) {
    const t = entityTable(entity, props.entityFields);
    header = t.header;
    cells = t.rows;
    ids = t.ids;
    resolved = resolveColumns(header, cells, mergeColumns(t.columns, props.columns));
    keys = t.fields.map((f) => f.key);
  } else {
    [header = [], ...cells] = parseCsv(props.csv);
    ids = [];
    resolved = resolveColumns(header, cells, props.columns, props.tagColumn);
    keys = header.map((_, i) => `c${i}`);
  }
  const cols = resolved.map((c, i) => ({ ...c, dataIndex: keys[i], filter: c.filter || (c.filterable ? "select" : "") }));
  return { entity, cols, header, cells, ids };
}

/** Rows as objects keyed by dataIndex (+ key, and __id for entity rows). */
export function tableRows(m: TableModel) {
  return m.cells.map((r, i) => ({
    key: m.ids[i] || i,
    ...(m.ids[i] ? { __id: m.ids[i] } : {}),
    ...Object.fromEntries(m.cols.map((c, j) => [c.dataIndex, r[j] ?? ""])),
  }));
}

/** Column settings in DataTable's shape (drops studio-only keys such as linkTo / inferred). */
export function dataColumns(m: TableModel) {
  return m.cols.map((c) => {
    const out: Record<string, any> = { title: c.title, dataIndex: c.dataIndex, type: c.type };
    for (const k of ["width", "fixed", "ellipsis", "sortable", "toolbar", "statusStyle"]) if (c[k]) out[k] = c[k];
    if (c.filter) out.filter = c.filter;
    if (c.status && Object.keys(c.status).length) out.status = c.status;
    return out as { title: string; dataIndex: string; type: string; [k: string]: any };
  });
}

/** Row actions "編輯,刪除|已結案" → [{ name, when }]. */
export const splitActions = (t: unknown) =>
  String(t || "")
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const i = s.indexOf("|");
      return i < 0 ? { name: s, when: "" } : { name: s.slice(0, i).trim(), when: s.slice(i + 1).trim() };
    });
