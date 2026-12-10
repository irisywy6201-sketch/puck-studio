"""End-to-end checks of the REST API and the MCP endpoint against a temporary data directory."""

from __future__ import annotations

import json
import os
import tempfile

os.environ["STUDIO_DATA_DIR"] = tempfile.mkdtemp(prefix="puck-studio-test-")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import store  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:  # runs the lifespan: seeds the demo project
        yield c


def test_seeded_demo(client):
    projects = client.get("/api/projects").json()
    assert [p["name"] for p in projects] == ["範例專案"]
    demo = projects[0]
    assert demo["pageCount"] == 6
    pages = client.get(f"/api/projects/{demo['id']}/pages").json()
    assert [p["name"] for p in pages] == ["儀表板", "訂單管理", "使用者管理", "設定", "註冊流程", "訂單詳情"]
    page_ids = {p["id"] for p in pages}
    menu_ids = {m["pageId"] for m in client.get(f"/api/projects/{demo['id']}").json()["shell"]["menu"]}
    assert menu_ids <= page_ids and len(menu_ids) == 4


def test_theme_presets(client):
    shell = client.post("/api/projects", json={"name": "預設"}).json()["shell"]
    assert shell["themePreset"] == "standard" and shell["primaryColor"] == "#1677ff"

    project = client.post("/api/projects", json={"name": "深藍", "shell": {"themePreset": "navy"}}).json()
    assert project["shell"]["themePreset"] == "navy" and project["shell"]["siderTheme"] == "dark"
    url = f"/api/projects/{project['id']}"

    # picking a preset fills in its values; changing a value by hand makes the project custom
    shell = client.patch(url, json={"shell": {"themePreset": "monitor"}}).json()["shell"]
    assert (shell["themePreset"], shell["style"], shell["borderRadius"]) == ("monitor", "dark", 8)
    shell = client.patch(url, json={"shell": {"primaryColor": "#f5222d"}}).json()["shell"]
    assert shell["themePreset"] == "" and shell["style"] == "dark"
    shell = client.patch(url, json={"shell": {"themePreset": "nope"}}).json()["shell"]
    assert shell["themePreset"] == ""

    # a shell stored before presets existed: default preset only if its values match it
    old = {"style": "modern", "primaryColor": "#1677FF", "borderRadius": 6, "siderTheme": "dark"}
    assert store.normalize_shell(old)["themePreset"] == "standard"
    assert store.normalize_shell({**old, "primaryColor": "#f5222d"})["themePreset"] == ""

def test_page_lifecycle_and_conflicts(client):
    pid = client.post("/api/projects", json={"name": "T", "author": "me"}).json()["id"]
    page = client.post(f"/api/projects/{pid}/pages", json={"name": "列表", "template": "list"}).json()
    assert page["version"] == 1 and page["data"]["content"]
    url = f"/api/projects/{pid}/pages/{page['id']}"

    saved = client.put(url, json={"data": {"content": [{"type": "Text", "props": {"text": "hi"}}]}, "baseVersion": 1}).json()
    assert saved["version"] == 2 and saved["data"]["content"][0]["props"]["id"].startswith("Text-")

    stale = client.put(url, json={"data": {"content": []}, "baseVersion": 1})
    assert stale.status_code == 409 and stale.json()["current"]["version"] == 2

    bad = client.put(url, json={"data": {"content": [{"type": "Nope"}]}})
    assert bad.status_code == 400 and "unknown component" in bad.json()["errors"][0]

    assert client.get(url, params={"meta": 1}).json().get("data") is None
    assert [v["version"] for v in client.get(f"{url}/versions").json()] == [2, 1]
    restored = client.post(f"{url}/versions/1/restore", json={"author": "me"}).json()
    assert restored["version"] == 3 and restored["summary"] == "還原至 v1"

    # autosaves by the same person share one history entry
    client.put(url, json={"autosave": True, "author": "me"})
    client.put(url, json={"autosave": True, "author": "me"})
    assert [v["version"] for v in client.get(f"{url}/versions").json()] == [5, 3, 2, 1]

    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == 404
    assert client.get("/api/nope").json() == {"error": "Not found"}
    assert client.get("/api/projects/bad id!").status_code == 400


def test_migration_and_export_import(client):
    pid = client.post("/api/projects", json={"name": "Old"}).json()["id"]
    a = client.post(f"/api/projects/{pid}/pages", json={"name": "A"}).json()
    b = client.post(f"/api/projects/{pid}/pages", json={"name": "B"}).json()
    # write an old-format page directly
    path = store._page_file(pid, a["id"])
    old = json.loads(path.read_text(encoding="utf-8"))
    old.pop("schemaVersion")
    old["data"]["content"] = [
        {"type": "ModalPreview", "props": {"title": "確認", "content": "真的嗎"}},
        {"type": "Grid", "props": {"columns": 5, "items": [{"type": "Button", "props": {"linkTo": b["id"]}}]}},
    ]
    path.write_text(json.dumps(old), encoding="utf-8")
    upgraded = client.get(f"/api/projects/{pid}/pages/{a['id']}").json()
    assert upgraded["schemaVersion"] == 2
    assert [c["type"] for c in upgraded["data"]["content"]] == ["Overlay", "Grid"]
    assert upgraded["data"]["content"][1]["props"]["columns"] == 4

    bundle = client.get(f"/api/projects/{pid}/export", params={"download": 1})
    assert "attachment" in bundle.headers["content-disposition"]
    imported = client.post("/api/projects/import", params={"author": "me"}, json=bundle.json()).json()
    assert imported["name"] == "Old（匯入）" and imported["pageCount"] == 2
    new_pages = client.get(f"/api/projects/{imported['id']}/pages").json()
    assert [p["name"] for p in new_pages] == ["A", "B"]
    new_a = client.get(f"/api/projects/{imported['id']}/pages/{new_pages[0]['id']}").json()
    link = new_a["data"]["content"][1]["props"]["items"][0]["props"]["linkTo"]
    assert link == new_pages[1]["id"] != b["id"]

    assert client.post("/api/projects/import", json={"format": "x"}).status_code == 400
    newer = {**bundle.json(), "schemaVersion": 99}
    assert client.post("/api/projects/import", json=newer).status_code == 400


def _rpc(client, method, params=None, id_=1):
    r = client.post(
        "/mcp",
        json={"jsonrpc": "2.0", "id": id_, "method": method, "params": params or {}},
        headers={"accept": "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18"},
    )
    assert r.status_code == 200, r.text
    return r.json()


def test_mcp(client):
    init = _rpc(client, "initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "t", "version": "1"}})
    assert init["result"]["serverInfo"]["name"] == "puck-studio"
    tools = {t["name"] for t in _rpc(client, "tools/list")["result"]["tools"]}
    assert len(tools) == 23 and {"import_project", "update_page", "insert_component"} <= tools

    def call(tool, **args):
        res = _rpc(client, "tools/call", {"name": tool, "arguments": args})["result"]
        return res

    proj = json.loads(call("create_project", name="MCP 測試")["content"][0]["text"])
    page = json.loads(call("create_page", projectId=proj["id"], name="首頁", template="dashboard")["content"][0]["text"])
    assert page["previewUrl"].endswith(f"/p/{proj['id']}/{page['id']}")
    ins = json.loads(
        call("insert_component", projectId=proj["id"], pageId=page["id"], component={"type": "Text", "props": {"id": "t1", "text": "嗨"}})[
            "content"
        ][0]["text"]
    )
    assert '"嗨"' in ins["outline"]
    call("update_component", projectId=proj["id"], pageId=page["id"], componentId="t1", props={"text": "改了"})
    got = json.loads(call("get_page", projectId=proj["id"], pageId=page["id"])["content"][0]["text"])
    assert "改了" in got["outline"]
    stale = call("update_page", projectId=proj["id"], pageId=page["id"], data={"content": []}, baseVersion=1)
    assert stale.get("isError") and "409" in stale["content"][0]["text"]
    missing = call("remove_component", projectId=proj["id"], pageId=page["id"], componentId="nope")
    assert missing.get("isError")
    shell = json.loads(call("update_project_shell", projectId=proj["id"], shell={"style": "dark", "primaryColor": "#f5222d"})["content"][0]["text"])
    assert shell["style"] == "dark" and shell["primaryColor"] == "#f5222d" and len(shell["menu"]) == 1


# ---------------------------------------------------------------- data model, diff, templates, review

COMPLAINT = {
    "key": "Complaint",
    "name": "客訴",
    "fields": [
        {"key": "no", "label": "單號", "type": "link"},
        {"key": "severity", "label": "嚴重度", "type": "status", "required": True, "options": [{"value": "高", "color": "error"}]},
    ],
    "rows": [{"no": "C-1", "severity": "高"}, {"no": "C-2", "severity": "低", "extra": "dropped"}],
}


def _page(content, **root):
    return {"root": {"props": {"title": "T", **root}}, "content": content}


def _item(type_, id_, **props):
    return {"type": type_, "props": {"id": id_, **props}}


def test_entities(client):
    pid = client.post("/api/projects", json={"name": "資料模型"}).json()["id"]
    project = client.patch(f"/api/projects/{pid}", json={"entities": [COMPLAINT]}).json()
    e = project["entities"][0]
    assert e["key"] == "Complaint" and e["id"] and e["rows"][1] == {"no": "C-2", "severity": "低"}
    bad = client.patch(f"/api/projects/{pid}", json={"entities": [{**COMPLAINT, "key": "1bad"}]})
    assert bad.status_code == 400 and bad.json()["errors"]
    # upsert by key keeps id and position; delete by key
    again = store.set_entity(pid, {**COMPLAINT, "name": "客訴單"})
    assert again["entities"][0]["id"] == e["id"] and again["entities"][0]["name"] == "客訴單"
    assert store.delete_entity(pid, "Complaint")["entities"] == []
    # exported and imported with the project
    store.set_entity(pid, COMPLAINT)
    copy = store.import_project(store.export_project(pid))
    assert [x["key"] for x in copy["entities"]] == ["Complaint"]


def test_version_diff_and_changelog(client):
    pid = client.post("/api/projects", json={"name": "差異"}).json()["id"]
    v1 = _page([_item("Card", "card", title="訂單", content=[_item("Button", "btn", text="送出")]), _item("Text", "txt", text="說明")])
    page = client.post(f"/api/projects/{pid}/pages", json={"name": "頁", "data": v1}).json()
    url = f"/api/projects/{pid}/pages/{page['id']}"
    v2 = _page(
        [
            _item("Card", "card", title="訂單資訊", content=[]),
            _item("Button", "btn", text="送出"),  # moved out of the card
            _item("Table", "tbl", title="明細", csv="A,B\n1,2"),  # added
        ],
        route="orders",
    )
    client.put(url, json={"data": v2, "baseVersion": 1})
    d = client.get(f"{url}/diff").json()
    assert (d["from"], d["to"]) == (1, 2)
    kinds = {c["kind"] for c in d["changes"]}
    assert {"added", "removed", "moved", "changed", "page"} <= kinds
    assert any("訂單資訊" in c["text"] for c in d["changes"] if c["kind"] == "changed")
    assert any("說明" in c["text"] for c in d["changes"] if c["kind"] == "removed")
    v3 = _page([_item("Card", "card", title="訂單資訊", content=[]), _item("Button", "btn", text="送出"), _item("Table", "tbl", title="明細", csv="A,B,C\n1,2,3\n4,5,6")], route="orders")
    client.put(url, json={"data": v3, "baseVersion": 2})
    table_change = next(c["text"] for c in client.get(f"{url}/diff").json()["changes"] if c["kind"] == "changed")
    assert "新增欄位" in table_change and "1 → 2 筆" in table_change
    assert client.get(f"{url}/diff", params={"from": 1, "to": 1}).json()["changes"] == []
    log = client.get(f"/api/projects/{pid}/changelog").json()
    assert log["pages"][0]["from"] == 1 and "差異" in log["text"]
    assert client.get(f"/api/projects/{pid}/changelog", params={"since": "2999-01-01"}).json()["pages"] == []


def test_company_templates(client):
    a = client.post("/api/projects", json={"name": "來源"}).json()["id"]
    store.set_entity(a, COMPLAINT)
    other = client.post(f"/api/projects/{a}/pages", json={"name": "詳情"}).json()["id"]
    data = _page([_item("Table", "tbl", entity="Complaint", rowLink=other, columns=[{"title": "單號", "linkTo": other}]), _item("Button", "b", text="返回", linkTo=other)])
    page = client.post(f"/api/projects/{a}/pages", json={"name": "客訴列表", "data": data}).json()
    t = client.post(f"/api/projects/{a}/pages/{page['id']}/template", json={"name": "公司列表", "author": "me"}).json()
    assert t["name"] == "公司列表" and t["entities"] == ["客訴"]
    assert [x["id"] for x in client.get("/api/templates").json()] == [t["id"]]
    saved = client.get(f"/api/templates/{t['id']}").json()
    tbl, btn = saved["data"]["content"]
    assert tbl["props"]["rowLink"] == "" and tbl["props"]["columns"][0]["linkTo"] == "" and btn["props"]["linkTo"] == ""

    b = client.post("/api/projects", json={"name": "目標"}).json()["id"]
    made = client.post(f"/api/projects/{b}/pages", json={"name": "新列表", "template": t["id"]}).json()
    assert made["data"]["content"][0]["props"]["entity"] == "Complaint" and made["data"]["root"]["props"]["title"] == "新列表"
    assert [e["key"] for e in client.get(f"/api/projects/{b}").json()["entities"]] == ["Complaint"]
    assert client.post(f"/api/projects/{b}/pages", json={"name": "x", "template": "nope"}).status_code == 400
    assert client.delete(f"/api/templates/{t['id']}").status_code == 204
    assert client.get("/api/templates").json() == []


def test_design_review(client):
    pid = client.post("/api/projects", json={"name": "檢查"}).json()["id"]
    store.set_entity(pid, COMPLAINT)
    data = _page(
        [
            _item("Button", "del", text="刪除訂單"),  # delete without confirm + dead button
            _item("Button", "go", text="前往", linkTo="missing"),  # broken link
            _item("Table", "tbl", entity="Nope", search=True, columns=[{"title": "狀態", "status": {"高": "success"}}]),
            _item("Form", "form", fields=[_item("Input", "i1", label="名稱"), _item("Select", "i2", label="類型")]),
            _item("Overlay", "ov", title="沒人開", content=[]),
        ]
    )
    first = client.post(f"/api/projects/{pid}/pages", json={"name": "主頁", "data": data}).json()
    client.post(f"/api/projects/{pid}/pages", json={"name": "孤兒", "addToMenu": False})
    r = client.get(f"/api/projects/{pid}/review").json()
    rules = {i["rule"] for i in r["issues"]}
    assert rules >= {"delete-without-confirm", "dead-button", "broken-link", "missing-entity", "empty-state", "form-no-required", "unused-overlay", "status-color", "orphan-page"}
    assert r["issues"][0]["severity"] == "error"
    assert next(i for i in r["issues"] if i["rule"] == "delete-without-confirm")["componentId"] == "del"

    # fixing the page removes the issues
    fixed = _page(
        [
            _item("Button", "del", text="刪除訂單", opens="ov"),
            _item("Table", "tbl", entity="Complaint", search=True, emptyText="還沒有客訴", emptyAction="新增客訴"),
            _item("Form", "form", fields=[_item("Input", "i1", label="名稱", required=True), _item("Select", "i2", label="類型")]),
            _item("Overlay", "ov", title="確定刪除？", danger=True, content=[]),
        ]
    )
    client.put(f"/api/projects/{pid}/pages/{first['id']}", json={"data": fixed, "force": True})
    rules = {i["rule"] for i in client.get(f"/api/projects/{pid}/review").json()["issues"]}
    assert rules == {"orphan-page"}


def test_mcp_new_tools(client):
    pid = client.post("/api/projects", json={"name": "MCP 新工具"}).json()["id"]
    page = client.post(f"/api/projects/{pid}/pages", json={"name": "頁", "template": "list"}).json()

    def call(name, args):
        res = _rpc(client, "tools/call", {"name": name, "arguments": args})["result"]
        return res["content"][0]["text"], res.get("isError")

    text, err = call("set_entity", {"projectId": pid, "entity": COMPLAINT})
    assert not err and "Complaint" in text
    text, err = call("review_project", {"projectId": pid})
    assert not err and text.startswith("設計檢查")
    text, err = call("diff_versions", {"projectId": pid, "pageId": page["id"]})
    assert not err and "建立頁面" in text
    text, err = call("project_changelog", {"projectId": pid})
    assert not err and "MCP 新工具" in text
    text, err = call("save_page_as_template", {"projectId": pid, "pageId": page["id"], "name": "MCP 範本"})
    tid = json.loads(text)["id"]
    text, err = call("create_page", {"projectId": pid, "name": "從範本", "template": tid})
    assert not err, text
    text, err = call("delete_entity", {"projectId": pid, "key": "Complaint"})
    assert not err
    client.delete(f"/api/templates/{tid}")
