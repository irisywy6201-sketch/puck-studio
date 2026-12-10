// Editing commands built on Puck's dispatch API. Used by keyboard shortcuts, the right-click menu
// and the outline panel. Each takes `getPuck` (from useGetPuck) so it always sees the latest state.

import { slotFieldsOf } from "../shared/catalog";

const ROOT_ZONE = "root:default-zone";
const newId = (type) => `${type}-${crypto.randomUUID()}`;

/** Deep copy of a component with fresh ids (including everything nested in its slots). */
function withFreshIds(item) {
  const props = { ...item.props, id: newId(item.type) };
  for (const slot of slotFieldsOf(item.type)) props[slot] = (props[slot] || []).map(withFreshIds);
  return { type: item.type, props };
}

/** Items of a zone ("root:default-zone" or "<parentId>:<slot>"). */
function zoneItems(puck, zone) {
  if (zone === ROOT_ZONE) return puck.appState.data.content;
  const i = zone.lastIndexOf(":");
  const parent = puck.getItemById(zone.slice(0, i));
  return parent?.props?.[zone.slice(i + 1)] || [];
}

const selection = (puck) => {
  const sel = puck.appState.ui.itemSelector;
  return sel && sel.zone !== undefined ? sel : null;
};

let clipboard: { type: string; props: any } | null = null; // shared across pages in this tab
try {
  clipboard = JSON.parse(sessionStorage.getItem("puck-studio:clipboard") || "null");
} catch {
  /* ignore */
}

export const actions = {
  select(getPuck, id) {
    const puck = getPuck();
    const itemSelector = id ? puck.getSelectorForId(id) : null;
    puck.dispatch({ type: "setUi", ui: { itemSelector } });
  },

  selectParent(getPuck) {
    const puck = getPuck();
    const id = puck.selectedItem?.props?.id;
    const parent = id && puck.getParentById(id);
    if (parent) actions.select(getPuck, parent.props.id);
  },

  duplicate(getPuck) {
    const puck = getPuck();
    const sel = selection(puck);
    if (sel) puck.dispatch({ type: "duplicate", sourceIndex: sel.index, sourceZone: sel.zone });
  },

  remove(getPuck) {
    const puck = getPuck();
    const sel = selection(puck);
    if (!sel) return;
    puck.dispatch({ type: "remove", index: sel.index, zone: sel.zone });
    puck.dispatch({ type: "setUi", ui: { itemSelector: null } });
  },

  move(getPuck, delta) {
    const puck = getPuck();
    const sel = selection(puck);
    if (!sel) return;
    const to = sel.index + delta;
    if (to < 0 || to >= zoneItems(puck, sel.zone).length) return;
    puck.dispatch({ type: "reorder", sourceIndex: sel.index, destinationIndex: to, destinationZone: sel.zone });
    puck.dispatch({ type: "setUi", ui: { itemSelector: { index: to, zone: sel.zone } } });
  },

  copy(getPuck) {
    const item = getPuck().selectedItem;
    if (!item) return false;
    clipboard = structuredClone({ type: item.type, props: item.props });
    try {
      sessionStorage.setItem("puck-studio:clipboard", JSON.stringify(clipboard));
    } catch {
      /* ignore */
    }
    return true;
  },

  canPaste: () => !!clipboard,

  /** Paste after the selected component (same container), or at the end of the page. */
  paste(getPuck) {
    if (!clipboard) return;
    const puck = getPuck();
    const sel = selection(puck);
    const zone = sel ? sel.zone : ROOT_ZONE;
    const index = sel ? sel.index + 1 : puck.appState.data.content.length;
    const item = withFreshIds(clipboard);
    puck.dispatch({ type: "insert", componentType: item.type, destinationIndex: index, destinationZone: zone, id: item.props.id });
    puck.dispatch({ type: "replace", destinationIndex: index, destinationZone: zone, data: item });
    puck.dispatch({ type: "setUi", ui: { itemSelector: { index, zone } } });
  },
};
