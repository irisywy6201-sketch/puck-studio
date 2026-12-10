"""Human-readable changes between two versions of a page, and a project changelog.

Components are matched by props.id (stable across saves), so a moved component is reported as
moved, not as "removed + added". Field names come from the catalog labels, the same words the
editor shows, so the summary can be pasted into a release note or a chat message as is.
"""

from __future__ import annotations

import json
from typing import Any

from . import spec, store

MAX_VALUE = 40


# ---------------------------------------------------------------- helpers


def _fields(type_: str) -> dict[str, Any]:
    if type_ == "root":
        return spec.root_def().get("fields", {})
    return spec.components().get(type_, {}).get("fields", {})


def _type_label(type_: str) -> str:
    return spec.components().get(type_, {}).get("label") or type_


def _short(s: str) -> str:
    s = " ".join(str(s).split())
    return s if len(s) <= MAX_VALUE else s[: MAX_VALUE - 1] + "…"


def _fmt(field: dict[str, Any], v: Any) -> str:
    for o in field.get("options") or []:
        if o.get("value") == v:
            return str(o.get("label"))
    if v is True:
        return "是"
    if v is False:
        return "否"
    if v is None or v == "":
        return "（空）"
    if isinstance(v, (dict, list)):
        return _short(json.dumps(v, ensure_ascii=False))
    return f"「{_short(str(v))}」"


def component_label(item: dict[str, Any]) -> str:
    """表格「訂單列表」 — type label plus the short summary the outline panel shows."""
    summary = spec.summarize(item)
    label = _type_label(item.get("type", ""))
    return f"{label}「{summary}」" if summary else label


def _flatten(data: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """id → {item, parent id, slot, index}. Root content has parent "root"."""
    out: dict[str, dict[str, Any]] = {}

    def walk(items: Any, parent: str, slot: str) -> None:
        for i, item in enumerate(items if isinstance(items, list) else []):
            if not isinstance(item, dict):
                continue
            props = item.get("props") or {}
            cid = str(props.get("id") or f"{parent}/{slot}/{i}")
            out[cid] = {"item": item, "parent": parent, "slot": slot, "index": i}
            for s in spec.slot_fields_of(item.get("type")):
                walk(props.get(s), cid, s)

    walk((data or {}).get("content"), "root", "content")
    return out


def _container_label(flat: dict[str, dict[str, Any]], parent: str, slot: str) -> str:
    if parent == "root":
        return "頁面"
    node = flat.get(parent)
    if not node:
        return "頁面"
    item = node["item"]
    field = _fields(item.get("type", "")).get(slot, {})
    where = component_label(item)
    # Tabs / Columns: name the tab or column the slot belongs to.
    if item.get("type") == "Tabs" and slot.startswith("tab"):
        tabs = str((item.get("props") or {}).get("tabs") or "").split("\n")
        n = int(slot[3:] or 1) - 1
        if 0 <= n < len(tabs) and tabs[n].strip():
            return f"{where} 的「{tabs[n].strip()}」分頁"
    if field.get("label") and len(spec.slot_fields_of(item.get("type"))) > 1:
        return f"{where} 的 {field['label']}"
    return where


def _split_list(field: dict[str, Any], v: Any) -> list[str]:
    if isinstance(v, list):
        return [json.dumps(x, ensure_ascii=False) if isinstance(x, (dict, list)) else str(x) for x in v]
    text = str(v or "")
    join = field.get("join") or "\n"
    return [x.strip() for x in text.split(join) if x.strip()]


def _csv_rows(v: Any) -> list[str]:
    return [line for line in str(v or "").replace("\r\n", "\n").split("\n") if line.strip()]


def _describe_prop(name: str, field: dict[str, Any], old: Any, new: Any) -> str:
    label = field.get("label") or name
    ftype = field.get("type")
    if ftype == "table":  # csv: header + rows
        o, n = _csv_rows(old), _csv_rows(new)
        parts = []
        oh = o[0].split(",") if o else []
        nh = n[0].split(",") if n else []
        added = [h for h in nh if h not in oh]
        removed = [h for h in oh if h not in nh]
        if added:
            parts.append("新增欄位 " + "、".join(f"「{h}」" for h in added))
        if removed:
            parts.append("移除欄位 " + "、".join(f"「{h}」" for h in removed))
        if len(o) != len(n):
            parts.append(f"資料 {max(len(o) - 1, 0)} → {max(len(n) - 1, 0)} 筆")
        if not parts:
            parts.append("修改資料內容")
        return f"{label}：{'，'.join(parts)}"
    if ftype == "list" or (isinstance(old, list) or isinstance(new, list)) and ftype not in ("columns",):
        o, n = _split_list(field, old), _split_list(field, new)
        added = [x for x in n if x not in o]
        removed = [x for x in o if x not in n]
        parts = []
        if added:
            parts.append("新增 " + "、".join(f"「{_short(x.split('|')[0])}」" for x in added[:5]) + (" 等" if len(added) > 5 else ""))
        if removed:
            parts.append("移除 " + "、".join(f"「{_short(x.split('|')[0])}」" for x in removed[:5]) + (" 等" if len(removed) > 5 else ""))
        if not parts:
            parts.append("調整順序" if sorted(o) == sorted(n) else "修改內容")
        return f"{label}：{'，'.join(parts)}"
    if ftype == "columns":
        return f"{label}：修改欄位設定"
    if ftype == "page":
        def page_name(x: Any) -> str:
            return f"頁面 {x}" if x else "（無）"
        return f"{label}：{page_name(old)} → {page_name(new)}"
    if ftype == "textarea" or (isinstance(new, str) and len(new) > MAX_VALUE) or name == "specNote":
        if not old:
            return f"{label}：新增 {_fmt(field, new)}"
        if not new:
            return f"{label}：清除"
        return f"{label}：改為 {_fmt(field, new)}"
    return f"{label}：{_fmt(field, old)} → {_fmt(field, new)}"


def _prop_changes(type_: str, old: dict[str, Any], new: dict[str, Any]) -> list[str]:
    fields = _fields(type_)
    slots = set(spec.slot_fields_of(type_)) if type_ != "root" else set()
    out = []
    for name in list(dict.fromkeys([*fields.keys(), *old.keys(), *new.keys()])):
        if name in ("id",) or name in slots:
            continue
        a, b = old.get(name), new.get(name)
        if a == b or (a in (None, "") and b in (None, "")):
            continue
        out.append(_describe_prop(name, fields.get(name, {}), a, b))
    return out


# ---------------------------------------------------------------- page diff


def diff_data(old: dict[str, Any] | None, new: dict[str, Any], old_name: str | None = None, new_name: str | None = None) -> list[dict[str, Any]]:
    """List of changes: {kind: added|removed|moved|changed|reordered|page, id?, type?, text}."""
    changes: list[dict[str, Any]] = []
    if old_name is not None and new_name is not None and old_name != new_name:
        changes.append({"kind": "page", "text": f"頁面名稱：「{old_name}」→「{new_name}」"})
    old = old or {"root": {"props": {}}, "content": []}
    for t in _prop_changes("root", (old.get("root") or {}).get("props") or {}, (new.get("root") or {}).get("props") or {}):
        changes.append({"kind": "page", "text": f"頁面設定 {t}"})

    a, b = _flatten(old), _flatten(new)
    for cid, node in b.items():
        if cid in a:
            continue
        # Children of an added component are part of that addition.
        if node["parent"] in b and node["parent"] not in a:
            continue
        item = node["item"]
        changes.append(
            {
                "kind": "added",
                "id": cid,
                "type": item.get("type"),
                "text": f"新增 {component_label(item)}（在 {_container_label(b, node['parent'], node['slot'])}）",
            }
        )
    for cid, node in a.items():
        if cid in b or (node["parent"] in a and node["parent"] not in b):
            continue
        item = node["item"]
        changes.append(
            {
                "kind": "removed",
                "id": cid,
                "type": item.get("type"),
                "text": f"刪除 {component_label(item)}（原在 {_container_label(a, node['parent'], node['slot'])}）",
            }
        )
    reordered: set[tuple[str, str]] = set()
    for cid, nb in b.items():
        na = a.get(cid)
        if not na:
            continue
        item = nb["item"]
        if (na["parent"], na["slot"]) != (nb["parent"], nb["slot"]):
            changes.append(
                {
                    "kind": "moved",
                    "id": cid,
                    "type": item.get("type"),
                    "text": f"移動 {component_label(item)}：{_container_label(a, na['parent'], na['slot'])} → {_container_label(b, nb['parent'], nb['slot'])}",
                }
            )
        else:
            reordered.add((nb["parent"], nb["slot"]))
        props_changes = _prop_changes(item.get("type", ""), (na["item"].get("props") or {}), (item.get("props") or {}))
        for t in props_changes:
            changes.append({"kind": "changed", "id": cid, "type": item.get("type"), "text": f"{component_label(item)} {t}"})

    # Order changes among components that stayed in the same container.
    for parent, slot in sorted(reordered):
        def order(flat: dict[str, dict[str, Any]], p: str = parent, s: str = slot) -> list[str]:
            kept = [k for k, v in flat.items() if v["parent"] == p and v["slot"] == s and k in a and k in b]
            return sorted(kept, key=lambda k: flat[k]["index"])

        if order(a) != order(b):
            changes.append({"kind": "reordered", "text": f"調整 {_container_label(b, parent, slot)} 內的元件順序"})
    return changes


def as_text(changes: list[dict[str, Any]]) -> str:
    return "\n".join(f"- {c['text']}" for c in changes) if changes else "（沒有內容變更）"


def diff_versions(pid: str, page_id: str, from_version: Any = None, to_version: Any = None) -> dict[str, Any]:
    """Changes from `from_version` to `to_version` (default: the previous version → the latest)."""
    page = store.get_page(pid, page_id)
    to_snap = page if to_version in (None, "", "latest") else store.get_version(pid, page_id, to_version)
    if from_version in (None, ""):
        older = [v["version"] for v in store.list_versions(pid, page_id) if v["version"] < to_snap["version"]]
        from_snap = store.get_version(pid, page_id, max(older)) if older else None
    else:
        from_snap = store.get_version(pid, page_id, from_version)
    changes = diff_data(
        from_snap["data"] if from_snap else None,
        to_snap["data"],
        from_snap["name"] if from_snap else None,
        to_snap["name"],
    )
    if not from_snap:
        changes.insert(0, {"kind": "page", "text": "建立頁面"})
    return {
        "pageId": page_id,
        "name": to_snap["name"],
        "from": from_snap["version"] if from_snap else None,
        "to": to_snap["version"],
        "changes": changes,
        "text": as_text(changes),
    }


# ---------------------------------------------------------------- project changelog


def changelog(pid: str, since: str | None = None) -> dict[str, Any]:
    """Every page changed since `since` (ISO time; default: all history), compared with the last
    version saved before that time. Pages created after `since` are listed as new."""
    project = store.get_project(pid)
    pages = []
    for meta in store.list_pages(pid):
        versions = store.list_versions(pid, meta["id"])
        if not versions:
            continue
        if since:
            before = [v for v in versions if (v.get("updatedAt") or "") < since]
            after = [v for v in versions if (v.get("updatedAt") or "") >= since]
        else:
            before, after = [], versions
        if not after:
            continue
        if since:
            base = max(v["version"] for v in before) if before else None
        else:
            base = min(v["version"] for v in versions)
        if base is None:
            d = _created(pid, meta["id"])
        elif base == meta.get("version"):
            continue
        else:
            d = diff_versions(pid, meta["id"], base, None)
        if not d["changes"]:
            continue
        d["authors"] = sorted({v.get("updatedBy") or "anonymous" for v in after})
        d["updatedAt"] = max(v.get("updatedAt") or "" for v in after)
        d["isNew"] = base is None
        pages.append(d)
    pages.sort(key=lambda d: d["updatedAt"], reverse=True)
    lines = [f"# {project['name']} 變更紀錄" + (f"（{since[:10]} 起）" if since else "")]
    for d in pages:
        tag = "新頁面" if d["isNew"] else f"v{d['from']} → v{d['to']}"
        lines.append(f"\n## {d['name']}（{tag}，{'、'.join(d['authors'])}）")
        lines.append(d["text"])
    if not pages:
        lines.append("\n（這段期間沒有頁面變更）")
    return {"projectId": pid, "since": since, "pages": pages, "text": "\n".join(lines)}


def _created(pid: str, page_id: str) -> dict[str, Any]:
    page = store.get_page(pid, page_id)
    changes = [{"kind": "page", "text": "建立頁面"}]
    n = len(_flatten(page["data"]))
    if n:
        changes.append({"kind": "page", "text": f"目前共 {n} 個元件"})
    return {"pageId": page_id, "name": page["name"], "from": None, "to": page["version"], "changes": changes, "text": as_text(changes)}
