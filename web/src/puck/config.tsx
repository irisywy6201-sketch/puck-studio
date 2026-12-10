// Puck config = component catalog (shared with the server/MCP) + Ant Design renderers + editor widgets.

import { Popover, Typography } from "antd";
import { categories, components, root } from "../shared/catalog";
import { toPuckFields } from "./fields";
import { useNav } from "./nav";
import { Root, renderers } from "./renderers";

const missing = Object.keys(components).filter((name) => !renderers[name]);
if (missing.length) console.error(`No renderer for catalog components: ${missing.join(", ")}`);

/** Numbered pin for a component's spec note (always in the editor; in preview when notes are switched on). */
function withSpecNote(Render) {
  return function Noted(props) {
    const nav = useNav();
    const n = props.specNote ? nav.notes[props.id] : undefined;
    const focus = !!nav.focusId && nav.focusId === props.id; // ?focus=<id> in preview (design review links)
    const pin = !!n && (nav.mode === "edit" || nav.showNotes);
    if (!pin && !focus) return <Render {...props} />;
    if (!pin)
      return (
        <div className="spec-note-host is-focus" data-note-id={props.id}>
          <Render {...props} />
        </div>
      );
    return (
      <div className={`spec-note-host${focus ? " is-focus" : ""}`} data-note-id={props.id}>
        <Render {...props} />
        <Popover
          title={`規格註記 #${n}`}
          content={<Typography.Paragraph style={{ margin: 0, maxWidth: 320, whiteSpace: "pre-wrap" }}>{props.specNote}</Typography.Paragraph>}
        >
          <span className="spec-note-pin" aria-label={`規格註記 ${n}`}>
            {n}
          </span>
        </Popover>
      </div>
    );
  };
}

export const config = {
  root: {
    fields: toPuckFields(root.fields),
    defaultProps: root.defaultProps,
    render: Root,
  },
  categories: Object.fromEntries(
    Object.entries(categories).map(([key, { title }]) => [
      key,
      { title, components: Object.keys(components).filter((name) => components[name].category === key) },
    ]),
  ),
  components: Object.fromEntries(
    Object.entries(components).map(([name, def]) => [
      name,
      {
        label: def.label,
        fields: toPuckFields(def.fields),
        defaultProps: def.defaultProps,
        render: withSpecNote(renderers[name]),
        ...(hasShowIf(def.fields) && { resolveFields: (data, { fields }) => visibleFields(def, fields, data.props) }),
      },
    ]),
  ),
};

// Fields with `showIf: { prop: value }` only appear when the component's prop matches.
// value may be a list (any of) or { not: value }. Missing props count as their default.
function hasShowIf(fields: Record<string, any>) {
  return Object.values(fields).some((f) => f.showIf);
}
export function showIfMatches(cond: Record<string, any> | undefined, props: Record<string, any>, defaults: Record<string, any> = {}) {
  if (!cond) return true;
  return Object.entries(cond).every(([k, v]) => {
    const pv = props?.[k] ?? defaults[k];
    if (Array.isArray(v)) return v.includes(pv);
    if (v && typeof v === "object" && "not" in v) return (pv ?? "") !== v.not;
    return pv === v;
  });
}
function visibleFields(def: any, fields: Record<string, any>, props: Record<string, any>) {
  return Object.fromEntries(Object.entries(fields).filter(([name]) => showIfMatches(def.fields[name]?.showIf, props, def.defaultProps)));
}
