"""File-based storage for projects, pages and page version history.

data/
  projects/<projectId>/project.json
  projects/<projectId>/pages/<pageId>.json          latest version of a page
  projects/<projectId>/history/<pageId>/<n>.json    every saved version (n = 1, 2, 3 ...)

Good enough for a team POC (one server process). To scale out, swap this module for a database
implementation with the same functions.
"""

from __future__ import annotations

import json
import logging
import os
import re
import shutil
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from . import spec

log = logging.getLogger("puck-studio.store")

# Consecutive autosaves by the same person within this window share one history entry.
AUTOSAVE_COALESCE = timedelta(minutes=10)

DATA_DIR = Path(os.environ.get("STUDIO_DATA_DIR") or spec.REPO_ROOT / "data").resolve()
PROJECTS_DIR = DATA_DIR / "projects"


class HttpError(Exception):
    def __init__(self, status: int, message: str, extra: dict[str, Any] | None = None):
        super().__init__(message)
        self.status = status
        self.message = message
        self.extra = extra or {}


ID_RE = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")


def _check_id(id_: Any, what: str) -> str:
    if not isinstance(id_, str) or not ID_RE.match(id_):
        raise HttpError(400, f"Invalid {what} id")
    return id_


def short_id() -> str:
    return uuid.uuid4().hex[:10]


def _iso(dt: datetime) -> str:
    """Same format as JavaScript's Date.toISOString(), so old and new timestamps sort together."""
    return dt.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def now() -> str:
    return _iso(datetime.now(timezone.utc))


def _parse_iso(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def _read_json(file: Path) -> Any:
    try:
        return json.loads(file.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None


def _write_json(file: Path, value: Any) -> None:
    file.parent.mkdir(parents=True, exist_ok=True)
    tmp = file.with_name(f"{file.name}.{os.getpid()}.tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, file)


def _project_dir(pid: str) -> Path:
    return PROJECTS_DIR / _check_id(pid, "project")


def _project_file(pid: str) -> Path:
    return _project_dir(pid) / "project.json"


def _page_file(pid: str, page_id: str) -> Path:
    return _project_dir(pid) / "pages" / f"{_check_id(page_id, 'page')}.json"


def _history_dir(pid: str, page_id: str) -> Path:
    return _project_dir(pid) / "history" / _check_id(page_id, "page")


# ---------------------------------------------------------------- page data validation

# Page data format version. Bump it whenever migrate_item() learns a new upgrade, so pages saved
# with an older catalog are upgraded the next time they are read, and exported files say which
# format they use.  1 = original catalog · 2 = ModalPreview removed, Grid limited to 24-column spans.
SCHEMA_VERSION = 2


def migrate_item(item: Any) -> Any:
    """Upgrades components from older catalog versions so old pages / AI output still validate.

    - ModalPreview (removed: it used an internal antd API) → Overlay with the text as a Text component.
    - Grid.columns 5 → 4 (layouts follow antd's 24-column Row/Col, 5 does not divide 24).
    """
    if not isinstance(item, dict):
        return item
    if item.get("type") == "ModalPreview":
        p = item.get("props") or {}
        content = ([{"type": "Text", "props": {"text": p["content"]}}] if p.get("content") else []) + (
            p["content2"] if isinstance(p.get("content2"), list) else []
        )
        return {
            "type": "Overlay",
            "props": {
                "id": p.get("id"),
                "title": p.get("title"),
                "kind": "modal",
                "width": 420,
                "okText": p.get("okText") if p.get("okText") is not None else "確定",
                "cancelText": p.get("cancelText") if p.get("cancelText") is not None else "取消",
                "danger": bool(p.get("danger")),
                "content": content,
            },
        }
    if item.get("type") == "Grid":
        try:
            cols = float((item.get("props") or {}).get("columns"))
        except (TypeError, ValueError):
            cols = None
        if cols == 5:
            return {**item, "props": {**item["props"], "columns": 4}}
    return item


def normalize_page_data(input_: Any) -> dict[str, Any]:
    """Validates page data against the component catalog and normalizes it:
    fills in missing ids and default props, so AI agents can send minimal JSON."""
    errors: list[str] = []
    if not isinstance(input_, dict):
        raise HttpError(400, "Page data must be an object with `root` and `content`")
    seen: set[str] = set()
    comps = spec.components()

    def norm_item(raw: Any, where: str) -> dict[str, Any] | None:
        item = migrate_item(raw)
        if not isinstance(item, dict):
            errors.append(f"{where}: must be an object {{ type, props }}")
            return None
        type_ = item.get("type")
        d = comps.get(type_) if isinstance(type_, str) else None
        if not d:
            errors.append(f'{where}: unknown component type "{type_}". Allowed: {", ".join(comps)}')
            return None
        raw_props = item.get("props") if isinstance(item.get("props"), dict) else {}
        props = {**d.get("defaultProps", {}), **raw_props}
        id_ = props.get("id") if isinstance(props.get("id"), str) and props.get("id") else f"{type_}-{uuid.uuid4()}"
        if id_ in seen:
            id_ = f"{type_}-{uuid.uuid4()}"
        seen.add(id_)
        props["id"] = id_

        for slot in spec.slot_fields_of(type_):
            children = props.get(slot)
            if children is None:
                children = []
            if not isinstance(children, list):
                errors.append(f"{where}.props.{slot}: slot must be an array of components")
                props[slot] = []
                continue
            allow = d["fields"][slot].get("allow")
            out = []
            for i, child in enumerate(children):
                child_where = f"{where}.props.{slot}[{i}]"
                if allow and isinstance(child, dict) and child.get("type") not in allow:
                    errors.append(
                        f'{child_where}: "{child.get("type")}" is not allowed in {type_}.{slot} (allowed: {", ".join(allow)})'
                    )
                    continue
                n = norm_item(child, child_where)
                if n:
                    out.append(n)
            props[slot] = out
        return {"type": type_, "props": props}

    content = input_.get("content") if isinstance(input_.get("content"), list) else []
    if "content" in input_ and not isinstance(input_.get("content"), list):
        errors.append("content: must be an array")

    root_in = input_.get("root") if isinstance(input_.get("root"), dict) else {}
    root_props = root_in.get("props") if isinstance(root_in.get("props"), dict) else {}
    normalized_content = [n for i, c in enumerate(content) if (n := norm_item(c, f"content[{i}]"))]
    data = {
        "root": {"props": {**spec.root_def().get("defaultProps", {}), **root_props}},
        "content": normalized_content,
        "zones": input_["zones"] if isinstance(input_.get("zones"), dict) else {},
    }
    if errors:
        raise HttpError(400, "Invalid page data", {"errors": errors})
    return data


def empty_page_data() -> dict[str, Any]:
    return normalize_page_data({"root": {"props": {}}, "content": []})


# ---------------------------------------------------------------- project shell (shared layout + menu)

HEX_RE = re.compile(r"^#[0-9a-fA-F]{3,8}$")


def _str(v: Any, fallback: str = "") -> str:
    return v if isinstance(v, str) else fallback


def _icon_name(v: Any) -> str:
    return v if isinstance(v, str) and v in spec.icon_names() else ""


def _number(v: Any) -> float:
    if isinstance(v, bool):
        return float(v)
    try:
        n = float(v)
    except (TypeError, ValueError):
        return 0
    return 0 if n != n else n  # NaN → 0


THEME_KEYS = ("style", "primaryColor", "borderRadius", "siderTheme")


def normalize_shell(input_: Any = None, base: dict[str, Any] | None = None) -> dict[str, Any]:
    """Validated full shell. Theme presets (spec themePresets, defined in web/src/shared/themes.ts):
    an input themePreset fills in the four theme values (explicit values in the same input still win);
    themePreset stays set only while all four equal the preset's, otherwise it becomes "" (custom).
    Shells stored before presets existed get the default preset if their values happen to match it."""
    defaults = spec.shell_defaults()
    patch = dict(input_) if isinstance(input_, dict) else {}
    preset = spec.theme_preset(patch.get("themePreset"))
    if preset:
        patch = {**{k: preset[k] for k in THEME_KEYS}, **patch}
    s = {**defaults, **(base if base is not None else defaults), **patch}
    radius = min(max(_number(s.get("borderRadius")), 0), 24)
    menu_in = s.get("menu") if isinstance(s.get("menu"), list) else []
    out = {
        "layout": s.get("layout") if s.get("layout") in ("side", "top", "none") else "side",
        "style": s.get("style") if s.get("style") in ("modern", "classic", "dark") else "modern",
        "appName": _str(s.get("appName"), "My App"),
        "logoIcon": _icon_name(s.get("logoIcon")),
        "primaryColor": s["primaryColor"]
        if isinstance(s.get("primaryColor"), str) and HEX_RE.match(s["primaryColor"])
        else defaults["primaryColor"],
        "borderRadius": int(radius) if radius == int(radius) else radius,
        "siderTheme": "dark" if s.get("siderTheme") == "dark" else "light",
        "themePreset": "",
        "menu": [
            {
                "key": m["key"] if isinstance(m.get("key"), str) and m.get("key") else short_id(),
                "label": _str(m.get("label"), "未命名"),
                "icon": _icon_name(m.get("icon")),
                "pageId": m["pageId"] if isinstance(m.get("pageId"), str) and ID_RE.match(m["pageId"]) else "",
            }
            for m in menu_in
            if isinstance(m, dict)
        ],
    }
    preset = spec.theme_preset(s.get("themePreset"))
    if preset and all(str(out[k]).lower() == str(preset[k]).lower() for k in THEME_KEYS):
        out["themePreset"] = preset["id"]
    return out


# ---------------------------------------------------------------- data model (entities)

IDENT_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def normalize_entities(value: Any) -> list[dict[str, Any]]:
    """Validates the project data model (see web/src/shared/entities.ts). Unknown field types become
    "text"; row values are kept as strings and only for defined fields."""
    if value is None:
        return []
    if not isinstance(value, list):
        raise HttpError(400, "entities must be an array")
    types = set(spec.column_types())
    errors: list[str] = []
    out: list[dict[str, Any]] = []
    keys: set[str] = set()
    for i, e in enumerate(value):
        where = f"entities[{i}]"
        if not isinstance(e, dict):
            errors.append(f"{where}: must be an object")
            continue
        key = e.get("key")
        if not isinstance(key, str) or not IDENT_RE.match(key):
            errors.append(f'{where}.key: "{key}" must be a code identifier such as Complaint')
            continue
        if key in keys:
            errors.append(f"{where}.key: {key} is used twice")
            continue
        keys.add(key)
        fields: list[dict[str, Any]] = []
        field_keys: set[str] = set()
        for j, fd in enumerate(e.get("fields") if isinstance(e.get("fields"), list) else []):
            fw = f"{where}.fields[{j}]"
            fk = fd.get("key") if isinstance(fd, dict) else None
            if not isinstance(fk, str) or not IDENT_RE.match(fk):
                errors.append(f'{fw}.key: "{fk}" must be a code identifier such as ownerName')
                continue
            if fk in field_keys:
                errors.append(f"{fw}.key: {fk} is used twice")
                continue
            field_keys.add(fk)
            t = fd.get("type") if fd.get("type") in types else "text"
            field: dict[str, Any] = {"key": fk, "label": _str(fd.get("label")) or fk, "type": t}
            if t == "status" and isinstance(fd.get("options"), list):
                field["options"] = [
                    {"value": str(o["value"]), "color": _str(o.get("color")) or "default"}
                    for o in fd["options"]
                    if isinstance(o, dict) and o.get("value") not in (None, "")
                ]
            if fd.get("required"):
                field["required"] = True
            fields.append(field)
        rows = [
            {f["key"]: "" if r.get(f["key"]) is None else str(r.get(f["key"])) for f in fields}
            for r in (e.get("rows") if isinstance(e.get("rows"), list) else [])
            if isinstance(r, dict)
        ]
        out.append(
            {
                "id": e["id"] if isinstance(e.get("id"), str) and ID_RE.match(e["id"]) else short_id(),
                "name": _str(e.get("name")) or key,
                "key": key,
                "fields": fields,
                "rows": rows,
            }
        )
    if errors:
        raise HttpError(400, "Invalid data model", {"errors": errors})
    return out


def set_entity(pid: str, entity: Any) -> dict[str, Any]:
    """Creates or replaces (by key) one entity of the project's data model."""
    if not isinstance(entity, dict):
        raise HttpError(400, "entity must be an object")
    project = get_project(pid)
    current = project.get("entities") or []
    old = next((e for e in current if e.get("key") == entity.get("key")), None)
    if old:  # replace in place, keeping its id and position
        merged = [({**entity, "id": old["id"]} if e is old else e) for e in current]
    else:
        merged = [*current, entity]
    return update_project(pid, {"entities": merged})


def delete_entity(pid: str, key: str) -> dict[str, Any]:
    project = get_project(pid)
    current = project.get("entities") or []
    if not any(e.get("key") == key for e in current):
        raise HttpError(404, f"Entity {key} not found")
    return update_project(pid, {"entities": [e for e in current if e.get("key") != key]})


# ---------------------------------------------------------------- projects


def list_projects() -> list[dict[str, Any]]:
    if not PROJECTS_DIR.exists():
        return []
    out = []
    for d in PROJECTS_DIR.iterdir():
        if not ID_RE.match(d.name):
            continue
        project = _read_json(_project_file(d.name))
        if not project:
            continue
        out.append({**project, "shell": _stored_shell(project), "entities": project.get("entities") or [], "pageCount": len(list_pages(d.name))})
    return sorted(out, key=lambda p: p.get("updatedAt", ""), reverse=True)


def get_project(pid: str) -> dict[str, Any]:
    project = _read_json(_project_file(pid))
    if not project:
        raise HttpError(404, f"Project {pid} not found")
    return {**project, "shell": _stored_shell(project), "entities": project.get("entities") or []}


def _stored_shell(project: dict[str, Any]) -> dict[str, Any]:
    """The project's shell as stored, completed and upgraded (e.g. themePreset) for reading."""
    return normalize_shell(project.get("shell"), {**spec.shell_defaults(), "appName": project["name"]})


def create_project(
    name: Any, description: str = "", author: str = "anonymous", shell: Any = None, entities: Any = None
) -> dict[str, Any]:
    if not name or not isinstance(name, str):
        raise HttpError(400, "name is required")
    project = {
        "id": short_id(),
        "name": name,
        "description": description if isinstance(description, str) else "",
        "shell": normalize_shell(shell, {**spec.shell_defaults(), "appName": name}),
        "entities": normalize_entities(entities),
        "createdAt": now(),
        "createdBy": author,
        "updatedAt": now(),
    }
    _write_json(_project_file(project["id"]), project)
    return project


def update_project(pid: str, patch: dict[str, Any]) -> dict[str, Any]:
    project = get_project(pid)
    nxt = {**project, "updatedAt": now()}
    if isinstance(patch.get("name"), str) and patch["name"]:
        nxt["name"] = patch["name"]
    if isinstance(patch.get("description"), str):
        nxt["description"] = patch["description"]
    if isinstance(patch.get("shell"), dict):
        nxt["shell"] = normalize_shell(patch["shell"], project["shell"])
    if "entities" in patch:
        nxt["entities"] = normalize_entities(patch["entities"])
    _write_json(_project_file(pid), nxt)
    return nxt


def delete_project(pid: str) -> None:
    get_project(pid)
    shutil.rmtree(_project_dir(pid), ignore_errors=True)


def _touch_project(pid: str) -> None:
    project = get_project(pid)
    _write_json(_project_file(pid), {**project, "updatedAt": now()})


# ---------------------------------------------------------------- pages


def _page_meta(page: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in page.items() if k != "data"}


def list_pages(pid: str) -> list[dict[str, Any]]:
    get_project(pid)
    d = _project_dir(pid) / "pages"
    if not d.exists():
        return []
    pages = [p for f in d.glob("*.json") if (p := _read_json(f))]
    return sorted((_page_meta(p) for p in pages), key=lambda p: p.get("createdAt", ""))


def get_page(pid: str, page_id: str) -> dict[str, Any]:
    get_project(pid)
    page = _read_json(_page_file(pid, page_id))
    if not page:
        raise HttpError(404, f"Page {page_id} not found in project {pid}")
    return _upgrade_page(pid, page)


def _upgrade_page(pid: str, page: dict[str, Any]) -> dict[str, Any]:
    """Pages saved with an older data format are upgraded in place on first read (same version
    number: this is a format change, not an edit). If the old data cannot be upgraded it is
    returned as is."""
    if (page.get("schemaVersion") or 1) >= SCHEMA_VERSION:
        return page
    try:
        nxt = {**page, "data": normalize_page_data(page.get("data")), "schemaVersion": SCHEMA_VERSION}
        _write_json(_page_file(pid, page["id"]), nxt)
        return nxt
    except HttpError as e:
        log.warning("Could not upgrade page %s/%s: %s", pid, page.get("id"), e.message)
        return page


def get_page_meta(pid: str, page_id: str) -> dict[str, Any]:
    return _page_meta(get_page(pid, page_id))


def create_page(
    pid: str,
    name: Any,
    data: Any = None,
    template: str | None = None,
    copy_from: str | None = None,
    author: str = "anonymous",
    add_to_menu: bool = True,
    menu_icon: str = "FileOutlined",
) -> dict[str, Any]:
    project = get_project(pid)
    if not name or not isinstance(name, str):
        raise HttpError(400, "name is required")
    source = data
    if not source and copy_from:
        source = get_page(pid, copy_from)["data"]
    if not source and template and template not in spec.templates():
        from .templates import template_page_data  # company template (data/templates/)

        try:
            source = template_page_data(template, name, pid)
        except HttpError:
            names = ", ".join(spec.templates())
            raise HttpError(400, f'Unknown template "{template}". Built-in: {names}; company templates: GET /api/templates') from None
    if not source and template:
        if template not in spec.templates():
            raise HttpError(400, f'Unknown template "{template}". Available: {", ".join(spec.templates())}')
        source = spec.template_data(template, name)
    normalized = normalize_page_data(source) if source else empty_page_data()
    if not source:
        normalized["root"]["props"]["title"] = name
    t = now()
    page = {
        "id": short_id(),
        "projectId": pid,
        "name": name,
        "version": 1,
        "schemaVersion": SCHEMA_VERSION,
        "data": normalized,
        "createdAt": t,
        "createdBy": author,
        "updatedAt": t,
        "updatedBy": author,
        "summary": "建立頁面",
    }
    _write_json(_page_file(pid, page["id"]), page)
    _write_json(_history_dir(pid, page["id"]) / "1.json", page)
    project = get_project(pid)  # re-read: a company template may have added entities
    if add_to_menu:
        menu = [*project["shell"]["menu"], {"label": name, "icon": menu_icon, "pageId": page["id"]}]
        shell = normalize_shell({"menu": menu}, project["shell"])
        _write_json(_project_file(pid), {**project, "shell": shell, "updatedAt": now()})
    else:
        _touch_project(pid)
    return page


def save_page(
    pid: str,
    page_id: str,
    data: Any = None,
    name: Any = None,
    base_version: Any = None,
    author: str = "anonymous",
    summary: str = "",
    force: bool = False,
    autosave: bool = False,
) -> dict[str, Any]:
    """Saves a new version. `base_version` is optimistic locking: if someone else (a teammate or an
    AI agent) saved in between, the save is rejected with 409 instead of silently overwriting.
    Pass force=True to overwrite anyway."""
    current = get_page(pid, page_id)
    if not force and base_version is not None:
        try:
            base = int(base_version)
        except (TypeError, ValueError):
            base = None
        if base != current["version"]:
            raise HttpError(
                409,
                f"Page was changed by {current.get('updatedBy')} (now v{current['version']}, you edited v{base_version})",
                {"current": _page_meta(current)},
            )
    # Autosave: replace the previous autosave entry by the same author (within the window) instead of
    # adding a new history entry for every keystroke. The version number still increases, so conflict
    # detection keeps working; history simply skips the replaced numbers.
    coalesce = False
    if autosave and current.get("autosave") and current.get("updatedBy") == author:
        since = current.get("autosaveSince") or current.get("updatedAt")
        try:
            coalesce = datetime.now(timezone.utc) - _parse_iso(since) < AUTOSAVE_COALESCE
        except (TypeError, ValueError):
            coalesce = False
    nxt = {
        **current,
        "name": name if isinstance(name, str) and name else current["name"],
        "data": normalize_page_data(data) if data else current["data"],
        "schemaVersion": SCHEMA_VERSION,
        "version": current["version"] + 1,
        "updatedAt": now(),
        "updatedBy": author,
        "summary": "自動儲存" if autosave else (summary or ""),
        "autosave": bool(autosave),
    }
    if autosave:
        nxt["autosaveSince"] = current.get("autosaveSince") if coalesce else now()
    else:
        nxt.pop("autosaveSince", None)
    _write_json(_page_file(pid, page_id), nxt)
    _write_json(_history_dir(pid, page_id) / f"{nxt['version']}.json", nxt)
    if coalesce:
        (_history_dir(pid, page_id) / f"{current['version']}.json").unlink(missing_ok=True)
    _touch_project(pid)
    return nxt


def delete_page(pid: str, page_id: str) -> None:
    get_page(pid, page_id)
    _page_file(pid, page_id).unlink(missing_ok=True)
    shutil.rmtree(_history_dir(pid, page_id), ignore_errors=True)
    project = get_project(pid)
    menu = [m for m in project["shell"]["menu"] if m.get("pageId") != page_id]
    _write_json(_project_file(pid), {**project, "shell": {**project["shell"], "menu": menu}, "updatedAt": now()})


def list_versions(pid: str, page_id: str) -> list[dict[str, Any]]:
    get_page(pid, page_id)
    d = _history_dir(pid, page_id)
    if not d.exists():
        return []
    snaps = [s for f in d.glob("*.json") if (s := _read_json(f))]
    return sorted(
        (
            {"version": s["version"], "updatedAt": s.get("updatedAt"), "updatedBy": s.get("updatedBy"), "summary": s.get("summary", "")}
            for s in snaps
        ),
        key=lambda v: v["version"],
        reverse=True,
    )


def get_version(pid: str, page_id: str, version: Any) -> dict[str, Any]:
    get_page(pid, page_id)
    try:
        n = int(version)
    except (TypeError, ValueError):
        raise HttpError(404, f"Version {version} not found") from None
    snap = _read_json(_history_dir(pid, page_id) / f"{n}.json")
    if not snap:
        raise HttpError(404, f"Version {version} not found")
    return snap


def restore_version(pid: str, page_id: str, version: Any, author: str = "anonymous") -> dict[str, Any]:
    snap = get_version(pid, page_id, version)
    return save_page(pid, page_id, data=snap["data"], author=author, summary=f"還原至 v{snap['version']}", force=True)


# ---------------------------------------------------------------- export / import

EXPORT_FORMAT = "puck-studio/project"


def export_project(pid: str) -> dict[str, Any]:
    """One JSON object with the project settings and the latest version of every page (no history)."""
    project = get_project(pid)
    pages = []
    for meta in list_pages(pid):
        page = get_page(pid, meta["id"])
        pages.append({"id": page["id"], "name": page["name"], "data": page["data"]})
    return {
        "format": EXPORT_FORMAT,
        "schemaVersion": SCHEMA_VERSION,
        "exportedAt": now(),
        "project": {
            "name": project["name"],
            "description": project.get("description") or "",
            "shell": project["shell"],
            "entities": project.get("entities") or [],
        },
        "pages": pages,
    }


def import_project(bundle: Any, author: str = "anonymous", name: str | None = None) -> dict[str, Any]:
    """Creates a NEW project from an exported file. Page ids are regenerated and every reference to
    them (menu, linkTo, backTo, rowLink, okLinkTo, column links …) is rewritten, so importing the
    same file twice gives two independent copies. Older data formats are upgraded; nothing is
    written if any page is invalid."""
    if not isinstance(bundle, dict) or bundle.get("format") != EXPORT_FORMAT:
        raise HttpError(400, f'Not a Puck Studio project file (expected "format": "{EXPORT_FORMAT}")')
    try:
        file_version = float(bundle.get("schemaVersion") or 0)
    except (TypeError, ValueError):
        file_version = 0
    if file_version > SCHEMA_VERSION:
        raise HttpError(
            400,
            f"This file uses data format v{bundle.get('schemaVersion')}, newer than this server (v{SCHEMA_VERSION}). Update Puck Studio first.",
        )
    pages = bundle.get("pages") if isinstance(bundle.get("pages"), list) else []
    id_map = {str(p.get("id")): short_id() for p in pages if isinstance(p, dict)}

    def remap(v: Any) -> Any:
        if isinstance(v, str):
            return id_map.get(v, v)
        if isinstance(v, list):
            return [remap(x) for x in v]
        if isinstance(v, dict):
            return {k: remap(x) for k, x in v.items()}
        return v

    # Validate everything before writing anything.
    prepared = []
    for i, p in enumerate(pages):
        if not isinstance(p, dict) or not isinstance(p.get("name"), str) or not p["name"]:
            raise HttpError(400, f"pages[{i}]: name is required")
        try:
            prepared.append({"id": id_map[str(p.get("id"))], "name": p["name"], "data": normalize_page_data(remap(p.get("data")))})
        except HttpError as e:
            raise HttpError(400, f"pages[{i}]「{p['name']}」: {e.message}", e.extra) from None

    source = bundle.get("project") if isinstance(bundle.get("project"), dict) else {}
    entities = normalize_entities(remap(source.get("entities")))
    base_name = (name.strip() if isinstance(name, str) else "") or source.get("name") or "匯入的專案"
    taken = {p["name"] for p in list_projects()}
    project_name, n = base_name, 1
    while project_name in taken:
        project_name = f"{base_name}（匯入）" if n == 1 else f"{base_name}（匯入 {n}）"
        n += 1

    project = create_project(project_name, source.get("description") or "", author, remap(source.get("shell") or {}), entities)
    t0 = datetime.now(timezone.utc)
    for i, p in enumerate(prepared):
        at = _iso(t0 + timedelta(milliseconds=i))  # keep the original page order (pages sort by createdAt)
        page = {
            "id": p["id"],
            "projectId": project["id"],
            "name": p["name"],
            "version": 1,
            "schemaVersion": SCHEMA_VERSION,
            "data": p["data"],
            "createdAt": at,
            "createdBy": author,
            "updatedAt": at,
            "updatedBy": author,
            "summary": "從檔案匯入",
        }
        _write_json(_page_file(project["id"], page["id"]), page)
        _write_json(_history_dir(project["id"], page["id"]) / "1.json", page)
    return {**get_project(project["id"]), "pageCount": len(prepared)}
