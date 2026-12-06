// File-based storage for projects, pages and page version history.
//
// data/
//   projects/<projectId>/project.json
//   projects/<projectId>/pages/<pageId>.json          latest version of a page
//   projects/<projectId>/history/<pageId>/<n>.json    every saved version (n = 1, 2, 3 ...)
//
// Good enough for a team POC (one server process). To scale out, swap this module for a
// database implementation with the same exported functions.

import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { components, root as rootDef, slotFieldsOf, SHELL_DEFAULTS } from "../shared/catalog.js";
import { ICON_NAMES } from "../shared/icons.js";
import { TEMPLATES, templateData } from "../shared/templates.js";

/** Consecutive autosaves by the same person within this window share one history entry. */
const AUTOSAVE_COALESCE_MS = 10 * 60 * 1000;

const DATA_DIR = path.resolve(process.env.STUDIO_DATA_DIR || path.join(import.meta.dirname, "..", "data"));
const PROJECTS_DIR = path.join(DATA_DIR, "projects");

export class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
function checkId(id, what) {
  if (typeof id !== "string" || !ID_RE.test(id)) throw new HttpError(400, `Invalid ${what} id`);
  return id;
}

const shortId = () => randomUUID().replace(/-/g, "").slice(0, 10);
const now = () => new Date().toISOString();

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

const projectDir = (pid) => path.join(PROJECTS_DIR, checkId(pid, "project"));
const projectFile = (pid) => path.join(projectDir(pid), "project.json");
const pageFile = (pid, pageId) => path.join(projectDir(pid), "pages", `${checkId(pageId, "page")}.json`);
const historyDir = (pid, pageId) => path.join(projectDir(pid), "history", checkId(pageId, "page"));

// ---------------------------------------------------------------- page data validation

/**
 * Upgrades components from older catalog versions so old pages / AI output still validate.
 * - ModalPreview (removed: it used an internal antd API) → Overlay with the text as a Text component.
 * - Grid.columns 5 → 4 (layouts follow antd's 24-column Row/Col, 5 does not divide 24).
 */
export function migrateItem(item) {
  if (!item || typeof item !== "object") return item;
  if (item.type === "ModalPreview") {
    const p = item.props || {};
    const content = [...(p.content ? [{ type: "Text", props: { text: p.content } }] : []), ...(Array.isArray(p.content2) ? p.content2 : [])];
    return {
      type: "Overlay",
      props: { id: p.id, title: p.title, kind: "modal", width: 420, okText: p.okText ?? "確定", cancelText: p.cancelText ?? "取消", danger: !!p.danger, content },
    };
  }
  if (item.type === "Grid" && Number(item.props?.columns) === 5) return { ...item, props: { ...item.props, columns: 4 } };
  return item;
}

/**
 * Validates page data against the component catalog and normalizes it:
 * fills in missing ids and default props, so AI agents can send minimal JSON.
 */
export function normalizePageData(input) {
  const errors = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new HttpError(400, "Page data must be an object with `root` and `content`");
  }
  const seen = new Set();

  const normItem = (raw, where) => {
    const item = migrateItem(raw);
    if (!item || typeof item !== "object") {
      errors.push(`${where}: must be an object { type, props }`);
      return null;
    }
    const def = components[item.type];
    if (!def) {
      errors.push(`${where}: unknown component type "${item.type}". Allowed: ${Object.keys(components).join(", ")}`);
      return null;
    }
    const props = { ...def.defaultProps, ...(item.props || {}) };
    let id = typeof props.id === "string" && props.id ? props.id : `${item.type}-${randomUUID()}`;
    if (seen.has(id)) id = `${item.type}-${randomUUID()}`;
    seen.add(id);
    props.id = id;

    for (const slot of slotFieldsOf(item.type)) {
      const children = props[slot] ?? [];
      if (!Array.isArray(children)) {
        errors.push(`${where}.props.${slot}: slot must be an array of components`);
        props[slot] = [];
        continue;
      }
      const allow = def.fields[slot].allow;
      props[slot] = children
        .map((child, i) => {
          const childWhere = `${where}.props.${slot}[${i}]`;
          if (allow && child && !allow.includes(child.type)) {
            errors.push(`${childWhere}: "${child.type}" is not allowed in ${item.type}.${slot} (allowed: ${allow.join(", ")})`);
            return null;
          }
          return normItem(child, childWhere);
        })
        .filter(Boolean);
    }
    return { type: item.type, props };
  };

  const content = Array.isArray(input.content) ? input.content : [];
  if (input.content !== undefined && !Array.isArray(input.content)) errors.push("content: must be an array");

  const data = {
    root: { props: { ...rootDef.defaultProps, ...(input.root?.props || {}) } },
    content: content.map((c, i) => normItem(c, `content[${i}]`)).filter(Boolean),
    zones: input.zones && typeof input.zones === "object" ? input.zones : {},
  };

  if (errors.length) throw new HttpError(400, "Invalid page data", { errors });
  return data;
}

export const emptyPageData = () => normalizePageData({ root: { props: {} }, content: [] });

// ---------------------------------------------------------------- project shell (shared layout + menu)

const HEX_RE = /^#[0-9a-fA-F]{3,8}$/;
const str = (v, fallback = "") => (typeof v === "string" ? v : fallback);
const iconName = (v) => (ICON_NAMES.includes(v) ? v : "");

export function normalizeShell(input = {}, base = SHELL_DEFAULTS) {
  const s = { ...SHELL_DEFAULTS, ...base, ...(input || {}) };
  return {
    layout: ["side", "top", "none"].includes(s.layout) ? s.layout : "side",
    style: ["modern", "classic", "dark"].includes(s.style) ? s.style : "modern",
    appName: str(s.appName, "My App"),
    logoIcon: iconName(s.logoIcon),
    primaryColor: HEX_RE.test(s.primaryColor) ? s.primaryColor : SHELL_DEFAULTS.primaryColor,
    borderRadius: Math.min(Math.max(Number(s.borderRadius) || 0, 0), 24),
    siderTheme: s.siderTheme === "dark" ? "dark" : "light",
    menu: (Array.isArray(s.menu) ? s.menu : [])
      .filter((m) => m && typeof m === "object")
      .map((m) => ({
        key: typeof m.key === "string" && m.key ? m.key : shortId(),
        label: str(m.label, "未命名"),
        icon: iconName(m.icon),
        pageId: typeof m.pageId === "string" && ID_RE.test(m.pageId) ? m.pageId : "",
      })),
  };
}

// ---------------------------------------------------------------- projects

export function listProjects() {
  if (!fs.existsSync(PROJECTS_DIR)) return [];
  return fs
    .readdirSync(PROJECTS_DIR)
    .filter((id) => ID_RE.test(id))
    .map((id) => {
      const project = readJson(projectFile(id));
      if (!project) return null;
      return { ...project, pageCount: listPages(id).length };
    })
    .filter(Boolean)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getProject(pid) {
  const project = readJson(projectFile(pid));
  if (!project) throw new HttpError(404, `Project ${pid} not found`);
  return { ...project, shell: normalizeShell(project.shell, { ...SHELL_DEFAULTS, appName: project.name }) };
}

export function createProject({ name, description = "", author = "anonymous", shell }) {
  if (!name || typeof name !== "string") throw new HttpError(400, "name is required");
  const project = {
    id: shortId(),
    name,
    description,
    shell: normalizeShell(shell, { ...SHELL_DEFAULTS, appName: name }),
    createdAt: now(),
    createdBy: author,
    updatedAt: now(),
  };
  writeJson(projectFile(project.id), project);
  return project;
}

export function updateProject(pid, patch) {
  const project = getProject(pid);
  const next = { ...project, updatedAt: now() };
  if (typeof patch.name === "string" && patch.name) next.name = patch.name;
  if (typeof patch.description === "string") next.description = patch.description;
  if (patch.shell && typeof patch.shell === "object") next.shell = normalizeShell(patch.shell, project.shell);
  writeJson(projectFile(pid), next);
  return next;
}

export function deleteProject(pid) {
  getProject(pid);
  fs.rmSync(projectDir(pid), { recursive: true, force: true });
}

const touchProject = (pid) => {
  const project = getProject(pid);
  writeJson(projectFile(pid), { ...project, updatedAt: now() });
};

// ---------------------------------------------------------------- pages

const pageMeta = ({ data, ...meta }) => meta;

export function listPages(pid) {
  getProject(pid);
  const dir = path.join(projectDir(pid), "pages");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => readJson(path.join(dir, f)))
    .filter(Boolean)
    .map(pageMeta)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function getPage(pid, pageId) {
  getProject(pid);
  const page = readJson(pageFile(pid, pageId));
  if (!page) throw new HttpError(404, `Page ${pageId} not found in project ${pid}`);
  return page;
}

export function getPageMeta(pid, pageId) {
  return pageMeta(getPage(pid, pageId));
}

export function createPage(pid, { name, data, template, copyFrom, author = "anonymous", addToMenu = true, menuIcon = "FileOutlined" }) {
  const project = getProject(pid);
  if (!name || typeof name !== "string") throw new HttpError(400, "name is required");
  let source = data;
  if (!source && copyFrom) source = getPage(pid, copyFrom).data;
  if (!source && template) {
    if (!TEMPLATES[template]) throw new HttpError(400, `Unknown template "${template}". Available: ${Object.keys(TEMPLATES).join(", ")}`);
    source = templateData(template, name);
  }
  const normalized = source ? normalizePageData(source) : emptyPageData();
  if (!source) normalized.root.props.title = name;
  const page = {
    id: shortId(),
    projectId: pid,
    name,
    version: 1,
    data: normalized,
    createdAt: now(),
    createdBy: author,
    updatedAt: now(),
    updatedBy: author,
    summary: "建立頁面",
  };
  writeJson(pageFile(pid, page.id), page);
  writeJson(path.join(historyDir(pid, page.id), "1.json"), page);
  if (addToMenu) {
    const shell = normalizeShell({ menu: [...project.shell.menu, { label: name, icon: menuIcon, pageId: page.id }] }, project.shell);
    writeJson(projectFile(pid), { ...project, shell, updatedAt: now() });
  } else touchProject(pid);
  return page;
}

/**
 * Saves a new version. `baseVersion` is optimistic locking: if someone else (a teammate or an
 * AI agent) saved in between, the save is rejected with 409 instead of silently overwriting.
 * Pass force=true to overwrite anyway.
 */
export function savePage(pid, pageId, { data, name, baseVersion, author = "anonymous", summary = "", force = false, autosave = false }) {
  const current = getPage(pid, pageId);
  if (!force && baseVersion !== undefined && baseVersion !== null && Number(baseVersion) !== current.version) {
    throw new HttpError(409, `Page was changed by ${current.updatedBy} (now v${current.version}, you edited v${baseVersion})`, {
      current: pageMeta(current),
    });
  }
  // Autosave: replace the previous autosave entry by the same author (within the window) instead of
  // adding a new history entry for every keystroke. The version number still increases, so conflict
  // detection keeps working; history simply skips the replaced numbers.
  const coalesce =
    autosave && current.autosave && current.updatedBy === author && Date.now() - Date.parse(current.autosaveSince || current.updatedAt) < AUTOSAVE_COALESCE_MS;
  const next = {
    ...current,
    name: typeof name === "string" && name ? name : current.name,
    data: data ? normalizePageData(data) : current.data,
    version: current.version + 1,
    updatedAt: now(),
    updatedBy: author,
    summary: autosave ? "自動儲存" : summary,
    autosave: !!autosave,
    autosaveSince: autosave ? (coalesce ? current.autosaveSince : now()) : undefined,
  };
  writeJson(pageFile(pid, pageId), next);
  writeJson(path.join(historyDir(pid, pageId), `${next.version}.json`), next);
  if (coalesce) fs.rmSync(path.join(historyDir(pid, pageId), `${current.version}.json`), { force: true });
  touchProject(pid);
  return next;
}

export function deletePage(pid, pageId) {
  getPage(pid, pageId);
  fs.rmSync(pageFile(pid, pageId), { force: true });
  fs.rmSync(historyDir(pid, pageId), { recursive: true, force: true });
  const project = getProject(pid);
  const menu = project.shell.menu.filter((m) => m.pageId !== pageId);
  writeJson(projectFile(pid), { ...project, shell: { ...project.shell, menu }, updatedAt: now() });
}

export function listVersions(pid, pageId) {
  getPage(pid, pageId);
  const dir = historyDir(pid, pageId);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .map((f) => readJson(path.join(dir, f)))
    .filter(Boolean)
    .map(({ version, updatedAt, updatedBy, summary }) => ({ version, updatedAt, updatedBy, summary }))
    .sort((a, b) => b.version - a.version);
}

export function getVersion(pid, pageId, version) {
  getPage(pid, pageId);
  const snap = readJson(path.join(historyDir(pid, pageId), `${Number(version)}.json`));
  if (!snap) throw new HttpError(404, `Version ${version} not found`);
  return snap;
}

export function restoreVersion(pid, pageId, version, author) {
  const snap = getVersion(pid, pageId, version);
  return savePage(pid, pageId, { data: snap.data, author, summary: `還原至 v${snap.version}`, force: true });
}
