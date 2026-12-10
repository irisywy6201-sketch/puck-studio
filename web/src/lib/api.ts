// Thin client for the Studio REST API (served by the FastAPI backend in api/, proxied by Next.js).

import type { Data } from "@puckeditor/core";
import type { Entity } from "../shared/entities";

export type { Entity, EntityField } from "../shared/entities";

export type Shell = {
  layout: "side" | "top" | "none";
  /** Company theme preset id (shared/themes.ts); "" = custom values. */
  themePreset: string;
  style: "modern" | "classic" | "dark";
  appName: string;
  logoIcon: string;
  primaryColor: string;
  borderRadius: number;
  siderTheme: "light" | "dark";
  menu: { key: string; label: string; icon: string; pageId: string }[];
};

export type Project = {
  id: string;
  name: string;
  description: string;
  shell: Shell;
  /** Data model (shared/entities.ts). */
  entities: Entity[];
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  pageCount?: number;
};

export type PageMeta = {
  id: string;
  projectId: string;
  name: string;
  version: number;
  schemaVersion?: number;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  summary: string;
  autosave?: boolean;
};

export type Page = PageMeta & { data: Data };

export type VersionInfo = { version: number; updatedAt: string; updatedBy: string; summary: string };

export class ApiError extends Error {
  status: number;
  body: any;
  constructor(status: number, body: any) {
    super(body?.error || `HTTP ${status}`);
    this.status = status;
    this.body = body;
  }
}

// The Python API can start a few seconds after Next.js (e.g. right after a reboot, while uv syncs), and
// the dev proxy answers 500 meanwhile. Reads are retried for ~15 s so pages don't get stuck loading.
const RETRY_DELAYS = [500, 1000, 1500, 2000, 3000, 3000, 4000];

async function request<T = any>(method: string, path: string, body?: unknown, attempt = 0): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    if (method !== "GET" || attempt >= RETRY_DELAYS.length) throw new ApiError(0, { error: `無法連線到伺服器（${(e as Error).message}）` });
    await new Promise((r) => setTimeout(r, RETRY_DELAYS[attempt]));
    return request<T>(method, path, body, attempt + 1);
  }
  if (method === "GET" && res.status >= 500 && attempt < RETRY_DELAYS.length) {
    await new Promise((r) => setTimeout(r, RETRY_DELAYS[attempt]));
    return request<T>(method, path, body, attempt + 1);
  }
  if (res.status === 204) return null as T;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, json);
  return json;
}

export const api = {
  listProjects: () => request<Project[]>("GET", "/projects"),
  getProject: (pid: string) => request<Project>("GET", `/projects/${pid}`),
  createProject: (body: { name: string; description?: string; author?: string; shell?: Partial<Shell> }) => request<Project>("POST", "/projects", body),
  updateProject: (pid: string, body: { name?: string; description?: string; shell?: Partial<Shell>; entities?: Entity[] }) =>
    request<Project>("PATCH", `/projects/${pid}`, body),
  deleteProject: (pid: string) => request<null>("DELETE", `/projects/${pid}`),
  exportProject: (pid: string) => request("GET", `/projects/${pid}/export`),
  importProject: (bundle: unknown, author?: string) =>
    request<Project>("POST", `/projects/import?${new URLSearchParams({ author: author || "anonymous" })}`, bundle),

  listPages: (pid: string) => request<PageMeta[]>("GET", `/projects/${pid}/pages`),
  getPage: (pid: string, pageId: string) => request<Page>("GET", `/projects/${pid}/pages/${pageId}`),
  getPageMeta: (pid: string, pageId: string) => request<PageMeta>("GET", `/projects/${pid}/pages/${pageId}?meta=1`),
  createPage: (
    pid: string,
    body: { name: string; data?: Data; template?: string; copyFrom?: string; author?: string; addToMenu?: boolean; menuIcon?: string },
  ) => request<Page>("POST", `/projects/${pid}/pages`, body),
  savePage: (
    pid: string,
    pageId: string,
    body: { data?: Data; name?: string; baseVersion?: number; author?: string; summary?: string; force?: boolean; autosave?: boolean },
  ) => request<Page>("PUT", `/projects/${pid}/pages/${pageId}`, body),
  deletePage: (pid: string, pageId: string) => request<null>("DELETE", `/projects/${pid}/pages/${pageId}`),

  listVersions: (pid: string, pageId: string) => request<VersionInfo[]>("GET", `/projects/${pid}/pages/${pageId}/versions`),
  getVersion: (pid: string, pageId: string, v: number) => request<Page>("GET", `/projects/${pid}/pages/${pageId}/versions/${v}`),
  restoreVersion: (pid: string, pageId: string, v: number, body: { author?: string }) =>
    request<Page>("POST", `/projects/${pid}/pages/${pageId}/versions/${v}/restore`, body),
  diffPage: (pid: string, pageId: string, from?: number, to?: number) =>
    request<PageDiff>(
      "GET",
      `/projects/${pid}/pages/${pageId}/diff?${new URLSearchParams({ ...(from ? { from: String(from) } : {}), ...(to ? { to: String(to) } : {}) })}`,
    ),
  changelog: (pid: string, since?: string) =>
    request<Changelog>("GET", `/projects/${pid}/changelog${since ? `?${new URLSearchParams({ since })}` : ""}`),
  review: (pid: string) => request<ReviewResult>("GET", `/projects/${pid}/review`),

  listTemplates: () => request<CompanyTemplate[]>("GET", "/templates"),
  saveAsTemplate: (pid: string, pageId: string, body: { name?: string; description?: string; author?: string }) =>
    request<CompanyTemplate>("POST", `/projects/${pid}/pages/${pageId}/template`, body),
  deleteTemplate: (tid: string) => request<null>("DELETE", `/templates/${tid}`),
};

export type Change = { kind: "added" | "removed" | "moved" | "changed" | "reordered" | "page"; id?: string; type?: string; text: string };
export type PageDiff = { pageId: string; name: string; from: number | null; to: number; changes: Change[]; text: string };
export type Changelog = {
  projectId: string;
  since: string | null;
  pages: (PageDiff & { authors: string[]; updatedAt: string; isNew: boolean })[];
  text: string;
};
export type ReviewIssue = {
  severity: "error" | "warning" | "info";
  rule: string;
  ruleLabel: string;
  pageId: string | null;
  pageName: string | null;
  componentId: string | null;
  component: string | null;
  message: string;
};
export type ReviewResult = {
  projectId: string;
  pageCount: number;
  counts: Record<"error" | "warning" | "info", number>;
  issues: ReviewIssue[];
  rules: { rule: string; label: string; severity: string }[];
};
export type CompanyTemplate = {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  createdBy: string;
  sourceProject: string;
  entities: string[];
  componentCount: number;
};

// The display name shown in version history. No real auth in this POC.
const NAME_KEY = "puck-studio:author";
export function getAuthor(): string {
  try {
    return localStorage.getItem(NAME_KEY) || "";
  } catch {
    return "";
  }
}
export function setAuthor(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* ignore */
  }
}

export const fmtTime = (iso?: string) => (iso ? new Date(iso).toLocaleString("zh-TW", { hour12: false }) : "");
