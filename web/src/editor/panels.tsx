// Left-side panels of the editor: searchable component drawer and a content-aware outline.
import { createContext, useContext, useMemo, useState } from "react";
import { Puck, createUsePuck, useGetPuck } from "@puckeditor/core";
import { Empty, Input, Typography } from "antd";
import { CaretDownOutlined, CaretRightOutlined, SearchOutlined } from "@ant-design/icons";
import { categories, components as catalog, slotFieldsOf, summarize } from "../shared/catalog";
import { Icon } from "../puck/icons";
import { thumbs } from "../puck/thumbs";
import { actions } from "./actions";

const usePuckSel = createUsePuck();

// ---------------------------------------------------------------- search

export const SearchContext = createContext<{ query: string; setQuery: (q: string) => void }>({ query: "", setQuery: () => {} });

export function useSearchState() {
  const [query, setQuery] = useState("");
  return useMemo(() => ({ query, setQuery }), [query]);
}

const matches = (name, q) => {
  if (!q) return true;
  const def = catalog[name];
  const hay = `${name} ${def?.label} ${def?.keywords || ""} ${categories[def?.category]?.title || ""}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
};

/** Drawer card: mini visual preview + name. Hidden (via CSS :has) when it doesn't match the search. */
export function DrawerItem({ name }) {
  const { query } = useContext(SearchContext);
  const def = catalog[name];
  return (
    <div className="drawer-card" data-match={matches(name, query) ? "1" : "0"} title={def?.description}>
      <div className="drawer-thumb">{thumbs[name] || <Icon name={def?.icon || "AppstoreOutlined"} style={{ fontSize: 22, color: "#1677ff" }} />}</div>
      <div className="drawer-label">{def?.label || name}</div>
    </div>
  );
}

export function ComponentsPanel() {
  const { query, setQuery } = useContext(SearchContext);
  const count = Object.keys(catalog).filter((n) => matches(n, query)).length;
  return (
    <div className={`components-panel${query ? " is-searching" : ""}`}>
      <div className="components-search">
        <Input
          allowClear
          autoFocus
          prefix={<SearchOutlined />}
          placeholder="搜尋元件，例如：表格、按鈕、日期"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && <Typography.Text type="secondary" style={{ fontSize: 12 }}>找到 {count} 個元件</Typography.Text>}
      </div>
      {query && count === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="沒有符合的元件" /> : <Puck.Components />}
    </div>
  );
}

// ---------------------------------------------------------------- outline

function OutlineNode({ item, depth, selectedId, onSelect, onMenu, collapsed, toggle }) {
  const def = catalog[item.type];
  const id = item.props.id;
  const slots = slotFieldsOf(item.type).filter((s) => (item.props[s] || []).length);
  const hasChildren = slots.length > 0;
  const isCollapsed = collapsed[id];
  const summary = summarize(item);
  return (
    <>
      <div
        className={`outline-row${selectedId === id ? " is-selected" : ""}`}
        style={{ paddingLeft: 8 + depth * 14 }}
        onClick={() => onSelect(id)}
        onContextMenu={(e) => {
          e.preventDefault();
          onSelect(id);
          onMenu(e.clientX, e.clientY);
        }}
      >
        <span className="outline-caret" onClick={(e) => { e.stopPropagation(); toggle(id); }}>
          {hasChildren ? isCollapsed ? <CaretRightOutlined /> : <CaretDownOutlined /> : null}
        </span>
        <Icon name={def?.icon || "AppstoreOutlined"} className="outline-icon" />
        <span className="outline-type">{def?.label || item.type}</span>
        {summary && <span className="outline-summary">{summary}</span>}
      </div>
      {hasChildren && !isCollapsed &&
        slots.map((s) => (
          <div key={s}>
            {slots.length > 1 && (
              <div className="outline-slot" style={{ paddingLeft: 30 + depth * 14 }}>
                {def.fields[s].label}
              </div>
            )}
            {item.props[s].map((child) => (
              <OutlineNode key={child.props.id} item={child} depth={depth + 1} selectedId={selectedId} onSelect={onSelect} onMenu={onMenu} collapsed={collapsed} toggle={toggle} />
            ))}
          </div>
        ))}
    </>
  );
}

export const ContextMenuContext = createContext<{ openAt: (x: number, y: number) => void }>({ openAt: () => {} });

export function OutlinePanel() {
  const content = usePuckSel((s) => s.appState.data.content);
  const selectedId = usePuckSel((s) => s.selectedItem?.props?.id);
  const getPuck = useGetPuck();
  const { openAt } = useContext(ContextMenuContext);
  const [collapsed, setCollapsed] = useState({});
  const toggle = (id) => setCollapsed((c) => ({ ...c, [id]: !c[id] }));
  return (
    <div className="outline-panel">
      <div className="outline-header">
        <Typography.Text strong>大綱</Typography.Text>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>點選以選取，右鍵開啟更多操作</Typography.Text>
      </div>
      {content.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="頁面上還沒有元件" />
      ) : (
        content.map((item) => (
          <OutlineNode
            key={item.props.id}
            item={item}
            depth={0}
            selectedId={selectedId}
            onSelect={(id) => actions.select(getPuck, id)}
            onMenu={openAt}
            collapsed={collapsed}
            toggle={toggle}
          />
        ))
      )}
    </div>
  );
}
