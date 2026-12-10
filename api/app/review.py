"""Design review: rule-based checks of a whole project, the things a reviewer would point out before
a prototype goes to engineering. Deterministic (no AI), so the same project always gives the same
list; AI agents run it through the review_project MCP tool and fix what it reports.

Each issue: {severity: error|warning|info, rule, ruleLabel, pageId, pageName, componentId,
component, message}.
"""

from __future__ import annotations

import re
from typing import Any

from . import spec, store
from .diff import component_label

DANGER_RE = re.compile(r"刪除|移除|作廢|註銷|delete|remove", re.I)
INPUT_TYPES = {"Input", "InputNumber", "Password", "TextArea", "Select", "DatePicker", "TimePicker", "Checkbox", "Radio", "Switch", "Slider", "Rate", "Upload", "ColorPicker"}
DEFAULT_EMPTY_TEXTS = {"", "目前沒有資料", "暫無資料", "No data"}

RULES = {
    "broken-link": ("連結失效", "error"),
    "missing-entity": ("資料模型不存在", "error"),
    "delete-without-confirm": ("刪除沒有確認", "warning"),
    "unused-overlay": ("沒用到的彈窗", "warning"),
    "form-no-required": ("表單沒有必填標示", "warning"),
    "status-color": ("狀態顏色不一致", "warning"),
    "empty-state": ("缺少空狀態設計", "info"),
    "dead-button": ("按鈕沒有動作", "info"),
    "orphan-page": ("孤兒頁面", "info"),
}


def _walk(items: Any, visit, parents: tuple[dict[str, Any], ...] = ()) -> None:
    for item in items if isinstance(items, list) else []:
        if not isinstance(item, dict):
            continue
        visit(item, parents)
        props = item.get("props") or {}
        for s in spec.slot_fields_of(item.get("type")):
            _walk(props.get(s), visit, (*parents, item))


def _list_values(v: Any, join: str = ",") -> list[str]:
    return [x.strip() for x in str(v or "").split(join) if x.strip()]


def review_project(pid: str) -> dict[str, Any]:
    project = store.get_project(pid)
    metas = store.list_pages(pid)
    pages = [store.get_page(pid, m["id"]) for m in metas]
    page_ids = {p["id"] for p in pages}
    page_names = {p["id"]: p["name"] for p in pages}
    entities = {e["key"]: e for e in project.get("entities") or []}
    issues: list[dict[str, Any]] = []
    linked: set[str] = set()  # pages something links to
    status_uses: dict[str, dict[str, list[str]]] = {}  # word → color → where

    def add(rule: str, page: dict[str, Any] | None, item: dict[str, Any] | None, message: str) -> None:
        label, severity = RULES[rule]
        issues.append(
            {
                "severity": severity,
                "rule": rule,
                "ruleLabel": label,
                "pageId": page["id"] if page else None,
                "pageName": page["name"] if page else None,
                "componentId": ((item or {}).get("props") or {}).get("id"),
                "component": component_label(item) if item else None,
                "message": message,
            }
        )

    def use_status(word: str, color: str, where: str) -> None:
        if word and color:
            status_uses.setdefault(word, {}).setdefault(color, []).append(where)

    # Menu
    for m in project["shell"].get("menu") or []:
        pg = m.get("pageId")
        if pg:
            if pg in page_ids:
                linked.add(pg)
            else:
                add("broken-link", None, None, f"選單「{m.get('label')}」連到已刪除的頁面（{pg}）")

    for e in entities.values():
        for f in e.get("fields") or []:
            for o in f.get("options") or []:
                use_status(o.get("value"), o.get("color"), f"資料模型「{e['name']}」.{f['label']}")

    for page in pages:
        data = page["data"]
        overlays: dict[str, dict[str, Any]] = {}
        opened: set[str] = set()

        def check_link(item: dict[str, Any] | None, field_label: str, target: Any, page=page) -> None:
            if not target:
                return
            if target in page_ids:
                if target != page["id"]:
                    linked.add(target)
            else:
                add("broken-link", page, item, f"{field_label}連到不存在的頁面（{target}）")

        root = (data.get("root") or {}).get("props") or {}

        def visit(item: dict[str, Any], parents: tuple[dict[str, Any], ...], page=page) -> None:
            t = item.get("type")
            p = item.get("props") or {}
            for key, label in (("linkTo", "連結"), ("backTo", "返回"), ("rowLink", "點擊列"), ("okLinkTo", "確定後")):
                check_link(item, label, p.get(key))
            if p.get("opens"):
                opened.add(p["opens"])
            if t == "Overlay":
                overlays[p.get("id")] = item
            if p.get("entity") and p["entity"] not in entities:
                add("missing-entity", page, item, f"綁定的資料模型「{p['entity']}」已不存在，畫面會顯示錯誤")

            if t == "Table":
                for c in p.get("columns") or []:
                    if isinstance(c, dict):
                        check_link(item, f"欄位「{c.get('title')}」", c.get("linkTo"))
                        for word, color in (c.get("status") or {}).items():
                            use_status(word, color, f"{page['name']}／{component_label(item)}")
                cols = [c for c in p.get("columns") or [] if isinstance(c, dict)]
                is_list = p.get("search") or p.get("pagination") or p.get("rowLink") or any(c.get("filter") for c in cols)
                if is_list and str(p.get("emptyText") or "").strip() in DEFAULT_EMPTY_TEXTS and not p.get("emptyAction"):
                    add("empty-state", page, item, "沒有設計空狀態：建議寫明「沒有資料時」的說明文字，並提供引導按鈕（例如「新增第一筆」）")

            if t == "Tag" and p.get("text") and p.get("color") and p.get("color") != "default":
                use_status(str(p["text"]), str(p["color"]), f"{page['name']}／標籤")

            if t in ("Button", "Link"):
                text = str(p.get("text") or "")
                in_overlay = any(x.get("type") == "Overlay" for x in parents)
                if DANGER_RE.search(text) and not p.get("opens") and not in_overlay:
                    add("delete-without-confirm", page, item, f"「{text}」會直接執行：建議連到一個確認彈窗（危險樣式），說明影響範圍")
                if not p.get("opens") and not p.get("linkTo") and not in_overlay and not any(x.get("type") == "Form" for x in parents):
                    add("dead-button", page, item, f"「{text or '（無文字）'}」點了沒有反應：設定「點擊後開啟」彈窗或「連結到」頁面，或在規格註記說明行為")

            if t == "Form":
                inputs: list[dict[str, Any]] = []
                _walk(p.get("fields"), lambda it, _ps: inputs.append(it) if it.get("type") in INPUT_TYPES else None)
                entity = entities.get(p.get("entity") or "")
                entity_fields = []
                if entity:
                    keys = _list_values(p.get("entityFields"))
                    entity_fields = [f for f in entity.get("fields") or [] if not keys or f["key"] in keys]
                has_required = any((it.get("props") or {}).get("required") is True for it in inputs) or any(f.get("required") for f in entity_fields)
                if len(inputs) + len(entity_fields) >= 2 and not has_required:
                    add("form-no-required", page, item, "表單沒有任何必填欄位：工程師無法判斷驗證規則，請標示必填（必填欄位會顯示紅色星號）")

        _walk(data.get("content"), visit)
        check_link(None, "頁面", root.get("backTo"))
        for oid, item in overlays.items():
            if oid not in opened:
                add("unused-overlay", page, item, "沒有任何按鈕或連結會開啟這個彈窗：設定某個按鈕的「點擊後開啟」，或刪除它")
        for oid in opened:
            if oid not in overlays:
                add("broken-link", page, None, f"有按鈕要開啟的彈窗已不存在（{oid}）")

    for word, colors in status_uses.items():
        if len(colors) > 1:
            detail = "；".join(f"{c}：{'、'.join(sorted(set(w))[:3])}" for c, w in colors.items())
            add("status-color", None, None, f"狀態「{word}」在不同地方用了不同顏色（{detail}）")

    first = pages[0]["id"] if pages else None
    for page in pages:
        if page["id"] not in linked and page["id"] != first:
            add("orphan-page", page, None, "不在選單上，也沒有其他頁面連到這裡：使用者到不了這頁")

    order = {"error": 0, "warning": 1, "info": 2}
    page_order = {p["id"]: i for i, p in enumerate(pages)}
    issues.sort(key=lambda i: (order[i["severity"]], page_order.get(i["pageId"], -1)))
    counts = {s: sum(1 for i in issues if i["severity"] == s) for s in order}
    return {
        "projectId": pid,
        "pageCount": len(pages),
        "counts": counts,
        "issues": issues,
        "rules": [{"rule": k, "label": v[0], "severity": v[1]} for k, v in RULES.items()],
        "pageNames": page_names,
    }


def as_text(result: dict[str, Any]) -> str:
    c = result["counts"]
    lines = [f"設計檢查：{c['error']} 個錯誤、{c['warning']} 個警告、{c['info']} 個建議"]
    for i in result["issues"]:
        where = " / ".join(x for x in (i["pageName"], i["component"]) if x)
        cid = f" [id {i['componentId']}]" if i["componentId"] else ""
        page = f" (page {i['pageId']})" if i["pageId"] else ""
        lines.append(f"- [{i['severity']}] {i['ruleLabel']}｜{where or '專案'}{cid}{page}：{i['message']}")
    return "\n".join(lines)
