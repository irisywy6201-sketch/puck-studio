// Puck Studio server: REST API + MCP endpoint (+ the built frontend in production).
//
//   node server/index.js          production: serves dist/ and the API on PORT (default 3001)
//   node server/index.js --dev    development: API only; the Vite dev server (5173) proxies to it
//
// Env:
//   PORT               production port, default 3001
//   STUDIO_API_PORT    API port in --dev, default 3001
//   STUDIO_PUBLIC_URL  base URL used in links handed to AI agents
//                      (default http://localhost:5173 in --dev, http://localhost:PORT otherwise)
//   STUDIO_DATA_DIR    where projects are stored (default ./data)

import fs from "node:fs";
import path from "node:path";
import express from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import * as store from "./store.js";
import { seedIfEmpty } from "./seed.js";
import { createMcpServer } from "../mcp/tools.js";

const DEV = process.argv.includes("--dev");
// In dev, PORT may belong to the Vite dev server, so the API uses its own variable.
const PORT = Number((DEV ? process.env.STUDIO_API_PORT : process.env.PORT) || 3001);
const PUBLIC_URL = (process.env.STUDIO_PUBLIC_URL || (DEV ? "http://localhost:5173" : `http://localhost:${PORT}`)).replace(/\/$/, "");
const DIST = path.join(import.meta.dirname, "..", "dist");

const app = express();
app.use(express.json({ limit: "5mb" }));

const author = (req) => (typeof req.body?.author === "string" && req.body.author.trim()) || "anonymous";

// ---------------------------------------------------------------- REST API

const api = express.Router();

api.get("/projects", (req, res) => res.json(store.listProjects()));
api.post("/projects", (req, res) =>
  res.status(201).json(store.createProject({ name: req.body?.name, description: req.body?.description, author: author(req) })),
);
api.get("/projects/:pid", (req, res) => res.json(store.getProject(req.params.pid)));
api.patch("/projects/:pid", (req, res) => res.json(store.updateProject(req.params.pid, req.body || {})));
api.delete("/projects/:pid", (req, res) => {
  store.deleteProject(req.params.pid);
  res.status(204).end();
});

api.get("/projects/:pid/pages", (req, res) => res.json(store.listPages(req.params.pid)));
api.post("/projects/:pid/pages", (req, res) =>
  res.status(201).json(
    store.createPage(req.params.pid, {
      name: req.body?.name,
      data: req.body?.data,
      template: req.body?.template,
      copyFrom: req.body?.copyFrom,
      author: author(req),
      addToMenu: req.body?.addToMenu !== false,
      menuIcon: req.body?.menuIcon,
    }),
  ),
);
api.get("/projects/:pid/pages/:pageId", (req, res) => {
  const { pid, pageId } = req.params;
  // ?meta=1 returns version info only — used by the editor/preview to poll for changes cheaply.
  res.json(req.query.meta ? store.getPageMeta(pid, pageId) : store.getPage(pid, pageId));
});
api.put("/projects/:pid/pages/:pageId", (req, res) => {
  const { data, name, baseVersion, summary, force, autosave } = req.body || {};
  res.json(
    store.savePage(req.params.pid, req.params.pageId, { data, name, baseVersion, summary, force: !!force, autosave: !!autosave, author: author(req) }),
  );
});
api.delete("/projects/:pid/pages/:pageId", (req, res) => {
  store.deletePage(req.params.pid, req.params.pageId);
  res.status(204).end();
});

api.get("/projects/:pid/pages/:pageId/versions", (req, res) => res.json(store.listVersions(req.params.pid, req.params.pageId)));
api.get("/projects/:pid/pages/:pageId/versions/:version", (req, res) =>
  res.json(store.getVersion(req.params.pid, req.params.pageId, req.params.version)),
);
api.post("/projects/:pid/pages/:pageId/versions/:version/restore", (req, res) =>
  res.json(store.restoreVersion(req.params.pid, req.params.pageId, req.params.version, author(req))),
);

api.use((req, res) => res.status(404).json({ error: "Not found" }));
api.use((err, req, res, _next) => {
  const status = err.status || (err.type === "entity.parse.failed" ? 400 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: err.message, ...(err.extra || {}) });
});

app.use("/api", api);

// ---------------------------------------------------------------- MCP (Streamable HTTP, stateless)

const apiUrl = `http://127.0.0.1:${PORT}`;

app.post("/mcp", async (req, res) => {
  const server = createMcpServer({ apiUrl, publicUrl: PUBLIC_URL });
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => {
    transport.close();
    server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (e) {
    console.error("MCP error", e);
    if (!res.headersSent) res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal error" }, id: null });
  }
});
app.all("/mcp", (req, res) =>
  res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed (stateless server: use POST)" }, id: null }),
);

// ---------------------------------------------------------------- frontend (production)

if (!DEV && fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get("/{*splat}", (req, res) => res.sendFile(path.join(DIST, "index.html")));
} else if (!DEV) {
  console.warn("dist/ not found — run `npm run build` first, or use `npm run dev`.");
}

seedIfEmpty();

app.listen(PORT, () => {
  console.log(`Puck Studio API on http://localhost:${PORT}${DEV ? " (dev, UI at " + PUBLIC_URL + ")" : ""}`);
  console.log(`MCP endpoint:      ${DEV ? PUBLIC_URL : `http://localhost:${PORT}`}/mcp`);
});
