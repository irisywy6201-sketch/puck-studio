"""Company page templates: a page saved from any project, reusable in every project.

data/templates/<templateId>.json = {id, name, description, data, entities, createdAt, createdBy,
sourceProject}. Links to other pages (linkTo, backTo, rowLink, okLinkTo, column linkTo) are cleared
when saving, because page ids belong to one project. Data-model entities the page binds to are
saved with the template and added to the target project when the template is used (if that project
has no entity with the same key).
"""

from __future__ import annotations

import copy
from typing import Any

from . import spec, store

TEMPLATES_DIR = store.DATA_DIR / "templates"
PAGE_LINK_FIELDS = {"linkTo", "backTo", "rowLink", "okLinkTo"}


def _file(tid: str):
    return TEMPLATES_DIR / f"{store._check_id(tid, 'template')}.json"


def _meta(t: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": t["id"],
        "name": t["name"],
        "description": t.get("description") or "",
        "createdAt": t.get("createdAt"),
        "createdBy": t.get("createdBy"),
        "sourceProject": t.get("sourceProject") or "",
        "entities": [e.get("name") or e.get("key") for e in t.get("entities") or []],
        "componentCount": _count(t.get("data")),
    }


def _count(data: Any) -> int:
    n = 0

    def walk(items: Any) -> None:
        nonlocal n
        for item in items if isinstance(items, list) else []:
            if isinstance(item, dict):
                n += 1
                for s in spec.slot_fields_of(item.get("type")):
                    walk((item.get("props") or {}).get(s))

    walk((data or {}).get("content"))
    return n


def strip_links(data: dict[str, Any]) -> dict[str, Any]:
    """Copy of page data with every link to another page removed."""
    out = copy.deepcopy(data)

    def clean_props(props: dict[str, Any]) -> None:
        for k in PAGE_LINK_FIELDS:
            if props.get(k):
                props[k] = ""
        cols = props.get("columns")
        if isinstance(cols, list):
            for c in cols:
                if isinstance(c, dict) and c.get("linkTo"):
                    c["linkTo"] = ""

    def walk(items: Any) -> None:
        for item in items if isinstance(items, list) else []:
            if not isinstance(item, dict):
                continue
            props = item.get("props") or {}
            clean_props(props)
            for s in spec.slot_fields_of(item.get("type")):
                walk(props.get(s))

    clean_props((out.get("root") or {}).get("props") or {})
    walk(out.get("content"))
    return out


def _entity_keys(data: dict[str, Any]) -> set[str]:
    keys: set[str] = set()

    def walk(items: Any) -> None:
        for item in items if isinstance(items, list) else []:
            if not isinstance(item, dict):
                continue
            props = item.get("props") or {}
            if isinstance(props.get("entity"), str) and props["entity"]:
                keys.add(props["entity"])
            for s in spec.slot_fields_of(item.get("type")):
                walk(props.get(s))

    walk(data.get("content"))
    return keys


def list_templates() -> list[dict[str, Any]]:
    if not TEMPLATES_DIR.exists():
        return []
    items = [t for f in TEMPLATES_DIR.glob("*.json") if (t := store._read_json(f))]
    return sorted((_meta(t) for t in items), key=lambda t: t.get("createdAt") or "", reverse=True)


def get_template(tid: str) -> dict[str, Any]:
    t = store._read_json(_file(tid))
    if not t:
        raise store.HttpError(404, f"Template {tid} not found")
    return t


def save_page_as_template(pid: str, page_id: str, name: Any = None, description: Any = "", author: str = "anonymous") -> dict[str, Any]:
    project = store.get_project(pid)
    page = store.get_page(pid, page_id)
    label = name if isinstance(name, str) and name.strip() else page["name"]
    data = strip_links(page["data"])
    used = _entity_keys(data)
    t = {
        "id": store.short_id(),
        "name": label.strip(),
        "description": description.strip() if isinstance(description, str) else "",
        "data": data,
        "entities": [e for e in project.get("entities") or [] if e.get("key") in used],
        "createdAt": store.now(),
        "createdBy": author,
        "sourceProject": project["name"],
    }
    store._write_json(_file(t["id"]), t)
    return _meta(t)


def delete_template(tid: str) -> None:
    get_template(tid)
    _file(tid).unlink(missing_ok=True)


def template_page_data(tid: str, page_name: str, pid: str) -> dict[str, Any]:
    """Page data for a new page made from a company template. Adds the template's entities to the
    project when it has none with the same key."""
    t = get_template(tid)
    data = copy.deepcopy(t["data"])
    root = (data.setdefault("root", {})).setdefault("props", {})
    root["title"] = page_name
    root["route"] = ""
    project = store.get_project(pid)
    have = {e.get("key") for e in project.get("entities") or []}
    missing = [e for e in t.get("entities") or [] if e.get("key") not in have]
    if missing:
        store.update_project(pid, {"entities": [*(project.get("entities") or []), *[{k: v for k, v in e.items() if k != "id"} for e in missing]]})
    return data
