"""The component catalog, shared with the frontend.

The catalog is written in TypeScript (web/src/shared/) and exported to api/spec/catalog.json by
`npm run gen:spec` in web/. The file is committed, so the backend builds and runs without web/. Everything the backend needs to know about components — which ones exist,
their slot fields, defaults, descriptions for AI agents, page templates — comes from that file,
so the editor, the API validation and the MCP tools never disagree.
"""

from __future__ import annotations

import copy
import json
import os
from functools import lru_cache
from pathlib import Path
from typing import Any

API_ROOT = Path(__file__).resolve().parents[1]
SPEC_FILE = Path(os.environ.get("STUDIO_SPEC_FILE", API_ROOT / "spec" / "catalog.json"))


@lru_cache(maxsize=1)
def spec() -> dict[str, Any]:
    if not SPEC_FILE.exists():
        raise RuntimeError(f"{SPEC_FILE} not found — run `npm run gen:spec` in web/ first.")
    return json.loads(SPEC_FILE.read_text(encoding="utf-8"))


def components() -> dict[str, Any]:
    return spec()["components"]


def root_def() -> dict[str, Any]:
    return spec()["root"]


def categories() -> dict[str, Any]:
    return spec()["categories"]


def shell_defaults() -> dict[str, Any]:
    return spec()["shellDefaults"]


def theme_presets() -> list[dict[str, Any]]:
    return spec()["themePresets"]


def theme_preset(preset_id: Any) -> dict[str, Any] | None:
    return next((p for p in theme_presets() if p["id"] == preset_id), None)


def column_types() -> list[str]:
    return spec()["columnTypes"]


def entity_help() -> str:
    return spec()["help"]["entities"]


def icon_names() -> list[str]:
    return spec()["iconNames"]


def templates() -> dict[str, Any]:
    return spec()["templates"]


def data_format_help() -> str:
    return spec()["help"]["dataFormat"]


def shell_help() -> str:
    return spec()["help"]["shell"]


def slot_fields_of(type_: str | None) -> list[str]:
    """Names of the fields of a component that hold child components."""
    fields = components().get(type_ or "", {}).get("fields", {})
    return [name for name, f in fields.items() if f.get("type") == "slot"]


def template_data(key: str, name: str) -> dict[str, Any]:
    """Page data of a template with the page name filled in."""
    t = templates().get(key) or templates()["blank"]
    placeholder = spec()["templateNamePlaceholder"]

    def fill(v: Any) -> Any:
        if isinstance(v, str):
            return v.replace(placeholder, name)
        if isinstance(v, list):
            return [fill(x) for x in v]
        if isinstance(v, dict):
            return {k: fill(x) for k, x in v.items()}
        return v

    return fill(copy.deepcopy(t["data"]))


def summarize(item: dict[str, Any] | None) -> str:
    """Short label of a component for outlines (same rule as the editor's outline panel)."""
    p = (item or {}).get("props") or {}
    for key in ("title", "text", "label", "placeholder", "tabs", "items", "path", "csv"):
        v = p.get(key)
        if isinstance(v, str) and v.strip():
            return " ".join(v.split("\n")[0].split())[:24]
    return ""
