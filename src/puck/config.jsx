// Puck config = component catalog (shared with the server/MCP) + Ant Design renderers + editor widgets.

import { categories, components, root } from "../../shared/catalog.js";
import { toPuckFields } from "./fields.jsx";
import { Root, renderers } from "./renderers.jsx";

const missing = Object.keys(components).filter((name) => !renderers[name]);
if (missing.length) console.error(`No renderer for catalog components: ${missing.join(", ")}`);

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
        render: renderers[name],
        ...(hasShowIf(def.fields) && { resolveFields: (data, { fields }) => visibleFields(def.fields, fields, data.props) }),
      },
    ]),
  ),
};

// Fields with `showIf: { prop: value }` only appear when the component's prop matches.
function hasShowIf(fields) {
  return Object.values(fields).some((f) => f.showIf);
}
function visibleFields(defs, fields, props) {
  return Object.fromEntries(
    Object.entries(fields).filter(([name]) => {
      const cond = defs[name]?.showIf;
      return !cond || Object.entries(cond).every(([k, v]) => (Array.isArray(v) ? v.includes(props?.[k]) : props?.[k] === v));
    }),
  );
}
