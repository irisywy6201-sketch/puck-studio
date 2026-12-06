// Thin client for the Studio REST API.

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || `HTTP ${status}`);
    this.status = status;
    this.body = body;
  }
}

async function request(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return null;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, json);
  return json;
}

export const api = {
  listProjects: () => request("GET", "/projects"),
  getProject: (pid) => request("GET", `/projects/${pid}`),
  createProject: (body) => request("POST", "/projects", body),
  updateProject: (pid, body) => request("PATCH", `/projects/${pid}`, body),
  deleteProject: (pid) => request("DELETE", `/projects/${pid}`),

  listPages: (pid) => request("GET", `/projects/${pid}/pages`),
  getPage: (pid, pageId) => request("GET", `/projects/${pid}/pages/${pageId}`),
  getPageMeta: (pid, pageId) => request("GET", `/projects/${pid}/pages/${pageId}?meta=1`),
  createPage: (pid, body) => request("POST", `/projects/${pid}/pages`, body),
  savePage: (pid, pageId, body) => request("PUT", `/projects/${pid}/pages/${pageId}`, body),
  deletePage: (pid, pageId) => request("DELETE", `/projects/${pid}/pages/${pageId}`),

  listVersions: (pid, pageId) => request("GET", `/projects/${pid}/pages/${pageId}/versions`),
  getVersion: (pid, pageId, v) => request("GET", `/projects/${pid}/pages/${pageId}/versions/${v}`),
  restoreVersion: (pid, pageId, v, body) => request("POST", `/projects/${pid}/pages/${pageId}/versions/${v}/restore`, body),
};

// The display name shown in version history. No real auth in this POC.
const NAME_KEY = "puck-studio:author";
export function getAuthor() {
  try {
    return localStorage.getItem(NAME_KEY) || "";
  } catch {
    return "";
  }
}
export function setAuthor(name) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* ignore */
  }
}

export const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString("zh-TW", { hour12: false }) : "");
