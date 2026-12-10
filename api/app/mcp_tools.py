"""MCP server for Puck Studio (Streamable HTTP, mounted by main.py at POST /mcp).

The tools call the same store functions as the REST API, so edits made by AI agents go through
the same validation, versioning and conflict checks as edits in the browser, and show up in the
editor and preview pages within a few seconds.
"""

from __future__ import annotations

import copy
import json
import os
from typing import Annotated, Any, Literal

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import BaseModel, Field

from . import diff, review, spec, store, templates

PUBLIC_URL = os.environ.get("STUDIO_PUBLIC_URL", "http://localhost:5173").rstrip("/")

INSTRUCTIONS = f"""Puck Studio stores UI prototypes (Ant Design components) for a team, grouped into projects and pages.
Typical workflow:
1. list_components once to learn which components and props exist.
2. list_projects / list_pages to find the page (or create_project / create_page).
3. get_page to read the current JSON and its version.
4. Make small edits with insert_component / update_component / remove_component,
   or replace the whole page with update_page (pass the baseVersion you read).
5. The sidebar/top menu is shared by the whole project: read it with get_project, change it with update_project_shell.
   New pages are added to the menu automatically (create_page addToMenu=false to skip, e.g. login pages).
   To make a prototype clickable, set "page" fields (Button.linkTo, Link.linkTo, Menu items, PageHeader.backTo, Table.rowLink) to page ids.
6. Data model: when several pages show the same kind of record (orders, complaints …), define it once with set_entity
   (fields + mock rows) and bind Table / Descriptions / Form to it (props entity + entityFields) instead of copying csv.
   Detail pages bound with record="url" show the row whose id is in ?id= (a bound Table with rowLink passes it).
7. Write what engineers must know (validation, permissions, API behaviour) in the specNote prop of the component it is about
   (root.props.specNote for the whole page). Set root.props.route to an English URL path (e.g. "orders") for the code export.
8. Before saying you are done, run review_project and fix the errors and warnings it reports (broken links, delete
   without confirmation, forms without required marks …), or tell the user why you left them.
Every save creates a new version; teammates can undo with restore_version, and diff_versions / project_changelog
summarize what changed. Reusable company page templates: list_templates, save_page_as_template, create_page(template=<id>).
After editing, give the user the previewUrl.
{spec.data_format_help()}
{spec.shell_help()}"""

mcp = MCPServer(name="puck-studio", version="0.2.0", instructions=INSTRUCTIONS)

READ = ToolAnnotations(readOnlyHint=True)

# ---------------------------------------------------------------- helpers


class ToolFailure(ToolError):
    """Raised inside a tool; the message is shown to the agent as an error result."""


def _call(fn, *args, **kwargs):
    """Run a store function, turning HTTP-style errors into readable tool errors."""
    try:
        return fn(*args, **kwargs)
    except store.HttpError as e:
        errors = e.extra.get("errors") if isinstance(e.extra, dict) else None
        details = "".join(f"\n- {x}" for x in errors) if errors else ""
        raise ToolFailure(f"{e.status} {e.message}{details}") from None


def _out(result: Any) -> str:
    return result if isinstance(result, str) else json.dumps(result, ensure_ascii=False, indent=2)


def _links(project_id: str, page_id: str) -> dict[str, str]:
    return {
        "previewUrl": f"{PUBLIC_URL}/p/{project_id}/{page_id}",
        "editUrl": f"{PUBLIC_URL}/p/{project_id}/{page_id}/edit",
    }


def _locate(items: list[Any], id_: str) -> tuple[list[Any], int, dict[str, Any]] | None:
    """Find a component by id anywhere in the tree. Returns the list that holds it, its index and the item."""
    for i, item in enumerate(items):
        if not isinstance(item, dict):
            continue
        props = item.get("props") or {}
        if props.get("id") == id_:
            return items, i, item
        for slot in spec.slot_fields_of(item.get("type")):
            found = _locate(props.get(slot) or [], id_)
            if found:
                return found
    return None


def _outline(items: list[Any], depth: int = 0, lines: list[str] | None = None) -> list[str]:
    """Compact outline of a page, so agents can see the structure without reading every prop."""
    lines = [] if lines is None else lines
    for item in items:
        props = item["props"]
        label = props.get("title") or props.get("text") or props.get("label") or ""
        lines.append(f'{"  " * depth}- {item["type"]} [{props["id"]}]' + (f' "{label}"' if label else ""))
        for slot in spec.slot_fields_of(item["type"]):
            if props.get(slot):
                lines.append(f'{"  " * (depth + 1)}{slot}:')
                _outline(props[slot], depth + 2, lines)
    return lines


def _outline_text(page: dict[str, Any]) -> str:
    return "\n".join(_outline(page["data"]["content"]))


def _mutate_page(project_id: str, page_id: str, author: str | None, summary: str, mutate) -> str:
    """Read-modify-write helper for the fine-grained edit tools."""
    page = _call(store.get_page, project_id, page_id)
    data = copy.deepcopy(page["data"])
    mutate(data)
    saved = _call(
        store.save_page, project_id, page_id, data=data, base_version=page["version"], author=author or "AI Agent", summary=summary
    )
    return _out({"version": saved["version"], **_links(project_id, page_id), "outline": _outline_text(saved)})


# ---------------------------------------------------------------- schemas

Author = Annotated[str | None, Field(description='Who is making the change, shown in version history. Default "AI Agent".')]
PageData = Annotated[
    dict[str, Any],
    Field(description="Puck page data: { root: { props: {...} }, content: [{ type, props }] } — content holds the top-level components"),
]
Component = Annotated[
    dict[str, Any],
    Field(description="A component: { type, props }. Slot props may contain nested components."),
]
ThemePresetId = Literal[tuple(p["id"] for p in spec.theme_presets())]  # type: ignore[valid-type]
THEME_PRESETS_HELP = "; ".join(f'{p["id"]} = {p["label"]} ({p["style"]}, {p["primaryColor"]})' for p in spec.theme_presets())


class MenuItem(BaseModel):
    label: str
    icon: str | None = None
    pageId: str | None = None


class ShellPatch(BaseModel):
    layout: Literal["side", "top", "none"] | None = None
    themePreset: ThemePresetId | None = Field(  # type: ignore[valid-type]
        None,
        description=f"Company theme preset; fills in style, primaryColor, borderRadius and siderTheme. Prefer this over custom values. {THEME_PRESETS_HELP}",
    )
    appName: str | None = None
    logoIcon: str | None = None
    primaryColor: str | None = None
    borderRadius: float | None = None
    siderTheme: Literal["light", "dark"] | None = None
    style: Literal["modern", "classic", "dark"] | None = Field(
        None,
        description="Visual style of every page: modern (soft shadows, borderless cards), classic (Ant Design default), dark",
    )
    menu: list[MenuItem] | None = None


# ---------------------------------------------------------------- tools


@mcp.tool(
    description="List every component that can be placed on a page, with its props (fields), allowed values, defaults and the page JSON format. Call this before building or editing pages.",
    annotations=READ,
)
def list_components() -> str:
    root = spec.root_def()
    cats = spec.categories()
    return _out(
        {
            "format": spec.data_format_help(),
            "shell": spec.shell_help(),
            "iconNames": spec.icon_names(),
            "root": {"description": root.get("description"), "fields": root.get("fields"), "defaultProps": root.get("defaultProps")},
            "components": {
                name: {
                    "label": c.get("label"),
                    "category": (cats.get(c.get("category")) or {}).get("title"),
                    "description": c.get("description"),
                    "fields": c.get("fields"),
                    "defaultProps": c.get("defaultProps"),
                }
                for name, c in spec.components().items()
            },
        }
    )


@mcp.tool(description="List all prototype projects.", annotations=READ)
def list_projects() -> str:
    return _out(_call(store.list_projects))


@mcp.tool(description=f"Create a new prototype project. themePreset picks the company theme (default standard): {THEME_PRESETS_HELP}")
def create_project(
    name: str,
    description: str | None = None,
    themePreset: ThemePresetId | None = None,  # type: ignore[valid-type]
    author: Author = None,
) -> str:
    shell = {"themePreset": themePreset} if themePreset else None
    return _out(_call(store.create_project, name, description or "", author or "AI Agent", shell))


@mcp.tool(
    description='Export a whole project (settings, menu and the latest version of every page) as one JSON object { format: "puck-studio/project", schemaVersion, project, pages }. Use it to back up a project, hand it to someone, or give an engineer the full spec. Pass it to import_project to make a copy.',
    annotations=READ,
)
def export_project(projectId: str) -> str:
    return _out(_call(store.export_project, projectId))


@mcp.tool(
    description="Create a NEW project from an object returned by export_project (or a .puck.json file's content). Page ids are regenerated and all links between pages are kept; older data formats are upgraded. Returns the new project.",
)
def import_project(
    bundle: Annotated[dict[str, Any], Field(description='The exported project object (format must be "puck-studio/project")')],
    name: Annotated[str | None, Field(description="Name for the new project (default: the exported name; a suffix is added if taken)")] = None,
    author: Author = None,
) -> str:
    project = _call(store.import_project, bundle, author=author or "AI Agent", name=name)
    pages = _call(store.list_pages, project["id"])
    return _out(
        {
            "id": project["id"],
            "name": project["name"],
            "pages": [{"id": p["id"], "name": p["name"], **_links(project["id"], p["id"])} for p in pages],
        }
    )


@mcp.tool(
    description="Read a project: name, description, the shared shell (layout, theme color, menu items → page ids) and its pages.",
    annotations=READ,
)
def get_project(projectId: str) -> str:
    project = _call(store.get_project, projectId)
    pages = _call(store.list_pages, projectId)
    return _out(
        {**project, "pages": [{"id": p["id"], "name": p["name"], "version": p["version"], **_links(projectId, p["id"])} for p in pages]}
    )


@mcp.tool(
    description="Change the project's shared layout: layout (side/top/none), themePreset (company theme; preferred over setting the look by hand), style (modern/classic/dark), appName, logoIcon, primaryColor (hex), borderRadius, siderTheme (light/dark) and/or menu (full replacement list of { label, icon, pageId }). Only the given keys change.",
)
def update_project_shell(projectId: str, shell: Annotated[ShellPatch, Field(description="Shell keys to change")]) -> str:
    return _out(_call(store.update_project, projectId, {"shell": shell.model_dump(exclude_none=True)})["shell"])


@mcp.tool(description="List the pages in a project (metadata only: id, name, version, last editor).", annotations=READ)
def list_pages(projectId: str) -> str:
    return _out([{**p, **_links(projectId, p["id"])} for p in _call(store.list_pages, projectId)])


@mcp.tool(
    description=f"Create a page in a project: from a template ({', '.join(spec.templates())} or a company template id), as a copy of another page (copyFrom), or with your own data. By default it is also added to the project menu.",
)
def create_page(
    projectId: str,
    name: str,
    data: Annotated[dict[str, Any] | None, Field(description="Puck page data: { root: { props }, content: [{ type, props }] }")] = None,
    template: Annotated[
        str | None,
        Field(
            description="Built-in template: "
            + "; ".join(f"{k} = {t['label']}（{t['description']}）" for k, t in spec.templates().items())
            + ". Or the id of a company template from list_templates."
        ),
    ] = None,
    copyFrom: Annotated[str | None, Field(description="Page id to duplicate")] = None,
    addToMenu: Annotated[bool | None, Field(description="Add a menu item for this page (default true)")] = None,
    menuIcon: Annotated[str | None, Field(description="Icon name for the menu item")] = None,
    author: Author = None,
) -> str:
    page = _call(
        store.create_page,
        projectId,
        name,
        data=data,
        template=template,
        copy_from=copyFrom,
        author=author or "AI Agent",
        add_to_menu=addToMenu is not False,
        menu_icon=menuIcon or "FileOutlined",
    )
    return _out({"id": page["id"], "version": page["version"], **_links(projectId, page["id"]), "outline": _outline_text(page)})


@mcp.tool(
    description="Read a page: full JSON data, current version and an outline of the component tree with ids.",
    annotations=READ,
)
def get_page(projectId: str, pageId: str) -> str:
    page = _call(store.get_page, projectId, pageId)
    return _out({**page, **_links(projectId, pageId), "outline": _outline_text(page)})


@mcp.tool(
    description="Replace a page's whole data. Pass baseVersion (from get_page); if someone saved in between, the call fails with 409 and you should re-read and retry.",
)
def update_page(
    projectId: str,
    pageId: str,
    data: PageData,
    baseVersion: int,
    name: Annotated[str | None, Field(description="Rename the page")] = None,
    summary: Annotated[str | None, Field(description="Short description of the change for version history")] = None,
    author: Author = None,
) -> str:
    saved = _call(
        store.save_page, projectId, pageId, data=data, name=name, base_version=baseVersion, author=author or "AI Agent", summary=summary or ""
    )
    return _out({"version": saved["version"], **_links(projectId, pageId), "outline": _outline_text(saved)})


@mcp.tool(
    description="Change props of one component (found by id from get_page's outline). Only the given props change. To change the page settings (title, layout, menu) use componentId 'root'.",
)
def update_component(
    projectId: str, pageId: str, componentId: str, props: dict[str, Any], summary: str | None = None, author: Author = None
) -> str:
    def mutate(data: dict[str, Any]) -> None:
        if componentId == "root":
            data["root"]["props"] = {**data["root"]["props"], **props}
            return
        found = _locate(data["content"], componentId)
        if not found:
            raise ToolFailure(f"Component {componentId} not found")
        item = found[2]
        item["props"] = {**item["props"], **props, "id": componentId}

    return _mutate_page(projectId, pageId, author, summary or f"修改 {componentId}", mutate)


@mcp.tool(
    description="Insert a component (it may contain nested children in its slot props). Without parentId it goes into the top level of the page; with parentId it goes into that component's slot.",
)
def insert_component(
    projectId: str,
    pageId: str,
    component: Component,
    parentId: Annotated[str | None, Field(description="Id of the container component (Card, Grid, Section, Form, ...)")] = None,
    slot: Annotated[str | None, Field(description="Slot name on the parent, e.g. content / items / fields. Defaults to the parent's first slot.")] = None,
    index: Annotated[int | None, Field(description="Position in the list; default = append at the end")] = None,
    summary: str | None = None,
    author: Author = None,
) -> str:
    def mutate(data: dict[str, Any]) -> None:
        target = data["content"]
        if parentId:
            found = _locate(data["content"], parentId)
            if not found:
                raise ToolFailure(f"Parent {parentId} not found")
            parent = found[2]
            slots = spec.slot_fields_of(parent["type"])
            slot_name = slot or (slots[0] if slots else None)
            if slot_name not in slots:
                raise ToolFailure(f'{parent["type"]} has no slot "{slot_name}" (slots: {", ".join(slots) or "none"})')
            if not isinstance(parent["props"].get(slot_name), list):
                parent["props"][slot_name] = []
            target = parent["props"][slot_name]
        target.insert(len(target) if index is None else index, component)

    return _mutate_page(projectId, pageId, author, summary or f"新增 {component.get('type')}", mutate)


@mcp.tool(description="Remove a component (and everything inside it) by id.")
def remove_component(projectId: str, pageId: str, componentId: str, summary: str | None = None, author: Author = None) -> str:
    def mutate(data: dict[str, Any]) -> None:
        found = _locate(data["content"], componentId)
        if not found:
            raise ToolFailure(f"Component {componentId} not found")
        lst, i, _ = found
        del lst[i]

    return _mutate_page(projectId, pageId, author, summary or f"刪除 {componentId}", mutate)


@mcp.tool(description="List the saved versions of a page (who changed it, when, and the summary).", annotations=READ)
def list_versions(projectId: str, pageId: str) -> str:
    return _out(_call(store.list_versions, projectId, pageId))


@mcp.tool(description="Restore an older version of a page (saved as a new version, so nothing is lost).")
def restore_version(projectId: str, pageId: str, version: int, author: Author = None) -> str:
    saved = _call(store.restore_version, projectId, pageId, version, author or "AI Agent")
    return _out({"version": saved["version"], **_links(projectId, pageId)})


# ---------------------------------------------------------------- data model


class EntityFieldIn(BaseModel):
    key: str = Field(description="Code identifier, e.g. customerName")
    label: str = Field(description="Label shown in tables and forms, e.g. 客戶")
    type: str = Field("text", description=f"One of: {', '.join(spec.column_types())}")
    required: bool | None = None
    options: list[dict[str, str]] | None = Field(None, description='status fields: [{ "value": "處理中", "color": "processing" }]')


class EntityIn(BaseModel):
    key: str = Field(description="Code identifier (becomes the TypeScript interface name), e.g. Complaint")
    name: str = Field(description="Display name, e.g. 客訴")
    fields: list[EntityFieldIn] = Field(description="The first field is the record id (used in ?id= links)")
    rows: list[dict[str, Any]] = Field(default_factory=list, description="Mock records: { fieldKey: value }")


@mcp.tool(description=f"Create or replace (by key) one entity of the project's data model. {spec.entity_help()}")
def set_entity(projectId: str, entity: EntityIn) -> str:
    project = _call(store.set_entity, projectId, entity.model_dump(exclude_none=True))
    return _out(
        {
            "entities": [
                {"key": e["key"], "name": e["name"], "fields": [f["key"] for f in e["fields"]], "rows": len(e["rows"])}
                for e in project["entities"]
            ]
        }
    )


@mcp.tool(description="Delete an entity from the project's data model (components bound to it will show an error until rebound).")
def delete_entity(projectId: str, key: str) -> str:
    project = _call(store.delete_entity, projectId, key)
    return _out({"entities": [e["key"] for e in project["entities"]]})


# ---------------------------------------------------------------- review, changes, templates


@mcp.tool(
    description="Rule-based design review of a whole project: broken links, missing data models, delete buttons without a confirmation dialog, unused overlays, forms without required marks, inconsistent status colors, missing empty states, buttons that do nothing, pages nobody can reach. Run it after editing and fix what it reports.",
    annotations=READ,
)
def review_project(projectId: str) -> str:
    return review.as_text(_call(review.review_project, projectId))


@mcp.tool(
    description="Human-readable list of what changed in a page between two versions (default: the previous version → the latest). Components are matched by id, so moves are reported as moves.",
    annotations=READ,
)
def diff_versions(projectId: str, pageId: str, fromVersion: int | None = None, toVersion: int | None = None) -> str:
    d = _call(diff.diff_versions, projectId, pageId, fromVersion, toVersion)
    head = f"{d['name']}: v{d['from']} → v{d['to']}" if d["from"] else f"{d['name']} v{d['to']}"
    return f"{head}\n{d['text']}"


@mcp.tool(
    description="Changelog of a whole project: every page changed since a time (ISO 8601, e.g. 2026-12-01 or 2026-12-01T09:00:00Z; default: the whole history), as Markdown. Use it for release notes or to tell the team what changed.",
    annotations=READ,
)
def project_changelog(projectId: str, since: str | None = None) -> str:
    return _call(diff.changelog, projectId, since)["text"]


@mcp.tool(description="List the company page templates (reusable in every project; use the id as create_page template).", annotations=READ)
def list_templates() -> str:
    return _out(_call(templates.list_templates))


@mcp.tool(
    description="Save a page as a company template so any project can start a page from it. Links to other pages are removed; data-model entities it uses are saved with it.",
)
def save_page_as_template(
    projectId: str, pageId: str, name: str | None = None, description: str | None = None, author: Author = None
) -> str:
    return _out(_call(templates.save_page_as_template, projectId, pageId, name, description or "", author or "AI Agent"))
