"""Puck Studio backend: REST API (/api/*) and the MCP endpoint (/mcp) for AI agents.

  cd api && uv run uvicorn app.main:app --reload --port 8000

The Next.js frontend (web/, port 5173) proxies /api/* and /mcp to this server, so browsers and
AI agents only ever need the frontend URL.

Env:
  STUDIO_DATA_DIR    where projects are stored (default api/data)
  STUDIO_PUBLIC_URL  base URL used in links handed to AI agents (default http://localhost:5173)
  STUDIO_SPEC_FILE   component catalog (default api/spec/catalog.json, made by `npm run gen:spec` in web/)
"""

from __future__ import annotations

import contextlib
import json
import logging
from typing import Any
from urllib.parse import quote

from fastapi import FastAPI, Query, Request
from fastapi.responses import JSONResponse, Response
from mcp.server.transport_security import TransportSecuritySettings

from . import diff, review, store, templates
from .mcp_tools import mcp
from .seed import seed_if_empty

log = logging.getLogger("puck-studio")

# Stateless Streamable HTTP with plain JSON responses: every POST /mcp is independent, so the
# server can restart (or run several copies) without breaking connected agents.
# Host checks are off because the studio is reached through the frontend proxy and team hostnames;
# like the rest of the studio it has no auth — run it on an intranet / VPN.
mcp_app = mcp.streamable_http_app(
    streamable_http_path="/mcp",
    json_response=True,
    stateless_http=True,
    transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
)


@contextlib.asynccontextmanager
async def lifespan(_: FastAPI):
    seed_if_empty()
    async with mcp.session_manager.run():
        yield


app = FastAPI(title="Puck Studio API", version="0.2.0", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json")


@app.exception_handler(store.HttpError)
async def http_error(_: Request, e: store.HttpError) -> JSONResponse:
    return JSONResponse({"error": e.message, **e.extra}, status_code=e.status)


@app.exception_handler(Exception)
async def server_error(_: Request, e: Exception) -> JSONResponse:
    log.exception("Unhandled error")
    return JSONResponse({"error": str(e) or e.__class__.__name__}, status_code=500)


async def _body(req: Request) -> Any:
    raw = await req.body()
    if not raw.strip():
        return {}
    try:
        return json.loads(raw)
    except ValueError:
        raise store.HttpError(400, "Request body is not valid JSON") from None


def _obj(body: Any) -> dict[str, Any]:
    return body if isinstance(body, dict) else {}


def _author(body: Any) -> str:
    a = _obj(body).get("author")
    return a.strip() if isinstance(a, str) and a.strip() else "anonymous"


# ---------------------------------------------------------------- projects


@app.get("/api/projects")
def list_projects():
    return store.list_projects()


@app.post("/api/projects", status_code=201)
async def create_project(req: Request):
    body = _obj(await _body(req))
    shell = body.get("shell") if isinstance(body.get("shell"), dict) else None
    return store.create_project(body.get("name"), body.get("description") or "", _author(body), shell)


@app.post("/api/projects/import", status_code=201)
async def import_project(req: Request, author: str | None = None, name: str | None = None):
    """Body = an exported project object. Creates a new project; ?name= overrides its name."""
    return store.import_project(await _body(req), author=author or "anonymous", name=name)


@app.get("/api/projects/{pid}/export")
def export_project(pid: str, download: str | None = None):
    bundle = store.export_project(pid)
    headers = {}
    if download:
        headers["Content-Disposition"] = f"attachment; filename*=UTF-8''{quote(bundle['project']['name'] + '.puck.json')}"
    return JSONResponse(bundle, headers=headers)


@app.get("/api/projects/{pid}")
def get_project(pid: str):
    return store.get_project(pid)


@app.patch("/api/projects/{pid}")
async def update_project(pid: str, req: Request):
    return store.update_project(pid, _obj(await _body(req)))


@app.delete("/api/projects/{pid}", status_code=204)
def delete_project(pid: str):
    store.delete_project(pid)
    return Response(status_code=204)


# ---------------------------------------------------------------- pages


@app.get("/api/projects/{pid}/pages")
def list_pages(pid: str):
    return store.list_pages(pid)


@app.post("/api/projects/{pid}/pages", status_code=201)
async def create_page(pid: str, req: Request):
    body = _obj(await _body(req))
    return store.create_page(
        pid,
        body.get("name"),
        data=body.get("data"),
        template=body.get("template"),
        copy_from=body.get("copyFrom"),
        author=_author(body),
        add_to_menu=body.get("addToMenu") is not False,
        menu_icon=body.get("menuIcon") or "FileOutlined",
    )


@app.get("/api/projects/{pid}/pages/{page_id}")
def get_page(pid: str, page_id: str, meta: str | None = None):
    """?meta=1 returns version info only — used by the editor/preview to poll for changes cheaply."""
    return store.get_page_meta(pid, page_id) if meta else store.get_page(pid, page_id)


@app.put("/api/projects/{pid}/pages/{page_id}")
async def save_page(pid: str, page_id: str, req: Request):
    body = _obj(await _body(req))
    return store.save_page(
        pid,
        page_id,
        data=body.get("data"),
        name=body.get("name"),
        base_version=body.get("baseVersion"),
        summary=body.get("summary") or "",
        force=bool(body.get("force")),
        autosave=bool(body.get("autosave")),
        author=_author(body),
    )


@app.delete("/api/projects/{pid}/pages/{page_id}", status_code=204)
def delete_page(pid: str, page_id: str):
    store.delete_page(pid, page_id)
    return Response(status_code=204)


@app.get("/api/projects/{pid}/pages/{page_id}/versions")
def list_versions(pid: str, page_id: str):
    return store.list_versions(pid, page_id)


@app.get("/api/projects/{pid}/pages/{page_id}/versions/{version}")
def get_version(pid: str, page_id: str, version: str):
    return store.get_version(pid, page_id, version)


@app.post("/api/projects/{pid}/pages/{page_id}/versions/{version}/restore")
async def restore_version(pid: str, page_id: str, version: str, req: Request):
    return store.restore_version(pid, page_id, version, _author(await _body(req)))


@app.get("/api/projects/{pid}/pages/{page_id}/diff")
def diff_page(pid: str, page_id: str, from_: str | None = Query(None, alias="from"), to: str | None = None):
    """Human-readable changes between two versions (default: previous version → latest)."""
    return diff.diff_versions(pid, page_id, from_, to)


@app.get("/api/projects/{pid}/changelog")
def project_changelog(pid: str, since: str | None = None):
    """Changes of every page since an ISO time (default: whole history), plus a Markdown text."""
    return diff.changelog(pid, since)


@app.get("/api/projects/{pid}/review")
def review_project(pid: str):
    """Rule-based design review (broken links, delete without confirmation, missing empty states …)."""
    return review.review_project(pid)


@app.post("/api/projects/{pid}/pages/{page_id}/template", status_code=201)
async def save_page_as_template(pid: str, page_id: str, req: Request):
    body = _obj(await _body(req))
    return templates.save_page_as_template(pid, page_id, body.get("name"), body.get("description") or "", _author(body))


# ---------------------------------------------------------------- company templates


@app.get("/api/templates")
def list_templates():
    return templates.list_templates()


@app.get("/api/templates/{tid}")
def get_template(tid: str):
    return templates.get_template(tid)


@app.delete("/api/templates/{tid}", status_code=204)
def delete_template(tid: str):
    templates.delete_template(tid)
    return Response(status_code=204)


@app.api_route("/api/{rest:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"], include_in_schema=False)
def api_not_found(rest: str):
    return JSONResponse({"error": "Not found"}, status_code=404)


# ---------------------------------------------------------------- MCP

app.mount("/", mcp_app)
