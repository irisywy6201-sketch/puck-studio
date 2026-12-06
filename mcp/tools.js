// MCP server definition for Puck Studio.
//
// Every tool talks to the Studio HTTP API, so the same tools work:
//   - mounted inside the Studio server at POST /mcp  (Streamable HTTP, for the whole team)
//   - as a local stdio process (mcp/stdio.js) pointed at a Studio URL
//
// Edits made here go through the same versioning / conflict checks as edits in the browser,
// and show up in the editor and preview pages within a few seconds.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { components, root, categories, slotFieldsOf, DATA_FORMAT_HELP, SHELL_HELP } from "../shared/catalog.js";
import { ICON_NAMES } from "../shared/icons.js";
import { TEMPLATES } from "../shared/templates.js";

const INSTRUCTIONS = `Puck Studio stores UI prototypes (Ant Design components) for a team, grouped into projects and pages.
Typical workflow:
1. list_components once to learn which components and props exist.
2. list_projects / list_pages to find the page (or create_project / create_page).
3. get_page to read the current JSON and its version.
4. Make small edits with insert_component / update_component / remove_component,
   or replace the whole page with update_page (pass the baseVersion you read).
5. The sidebar/top menu is shared by the whole project: read it with get_project, change it with update_project_shell.
   New pages are added to the menu automatically (create_page addToMenu=false to skip, e.g. login pages).
   To make a prototype clickable, set "page" fields (Button.linkTo, Link.linkTo, Menu items, PageHeader.backTo, Table.rowLink) to page ids.
Every save creates a new version; teammates can undo with restore_version. After editing, give the user the previewUrl.
${DATA_FORMAT_HELP}
${SHELL_HELP}`;

const pageDataSchema = z
  .object({
    root: z.object({ props: z.record(z.string(), z.any()) }).partial().optional(),
    content: z.array(z.any()).describe("Top-level components: [{ type, props }]"),
  })
  .describe("Puck page data");

const componentSchema = z
  .object({ type: z.string(), props: z.record(z.string(), z.any()).optional() })
  .describe("A component: { type, props }. Slot props may contain nested components.");

const authorSchema = z.string().optional().describe('Who is making the change, shown in version history. Default "AI Agent".');

/** Find a component by id anywhere in the tree. Returns the array that holds it and its index. */
function locate(list, id) {
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (item?.props?.id === id) return { list, index: i, item };
    for (const slot of slotFieldsOf(item?.type)) {
      const found = locate(item.props[slot] || [], id);
      if (found) return found;
    }
  }
  return null;
}

/** Compact outline of a page, so agents can see the structure without reading every prop. */
function outline(list, depth = 0, lines = []) {
  for (const item of list) {
    const label = item.props.title || item.props.text || item.props.label || "";
    lines.push(`${"  ".repeat(depth)}- ${item.type} [${item.props.id}]${label ? ` "${label}"` : ""}`);
    for (const slot of slotFieldsOf(item.type)) {
      if (item.props[slot]?.length) {
        lines.push(`${"  ".repeat(depth + 1)}${slot}:`);
        outline(item.props[slot], depth + 2, lines);
      }
    }
  }
  return lines;
}

export function createMcpServer({ apiUrl, publicUrl }) {
  const server = new McpServer({ name: "puck-studio", version: "0.1.0" }, { instructions: INSTRUCTIONS });

  async function api(method, path, body) {
    const res = await fetch(`${apiUrl}/api${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const details = json.errors ? `\n- ${json.errors.join("\n- ")}` : "";
      throw new Error(`${res.status} ${json.error || res.statusText}${details}`);
    }
    return json;
  }

  const links = (projectId, pageId) => ({
    previewUrl: `${publicUrl}/p/${projectId}/${pageId}`,
    editUrl: `${publicUrl}/p/${projectId}/${pageId}/edit`,
  });

  const tool = (name, description, inputSchema, handler, annotations = {}) =>
    server.registerTool(name, { description, inputSchema, annotations }, async (args) => {
      try {
        const result = await handler(args);
        return { content: [{ type: "text", text: typeof result === "string" ? result : JSON.stringify(result, null, 2) }] };
      } catch (e) {
        return { isError: true, content: [{ type: "text", text: String(e.message || e) }] };
      }
    });

  const read = { readOnlyHint: true };

  // Read-modify-write helper for the fine-grained edit tools.
  async function mutatePage({ projectId, pageId, author, summary }, mutate) {
    const page = await api("GET", `/projects/${projectId}/pages/${pageId}`);
    const data = structuredClone(page.data);
    mutate(data);
    const saved = await api("PUT", `/projects/${projectId}/pages/${pageId}`, {
      data,
      baseVersion: page.version,
      author: author || "AI Agent",
      summary,
    });
    return { version: saved.version, ...links(projectId, pageId), outline: outline(saved.data.content).join("\n") };
  }

  tool(
    "list_components",
    "List every component that can be placed on a page, with its props (fields), allowed values, defaults and the page JSON format. Call this before building or editing pages.",
    {},
    async () => ({
      format: DATA_FORMAT_HELP,
      shell: SHELL_HELP,
      iconNames: ICON_NAMES,
      root: { description: root.description, fields: root.fields, defaultProps: root.defaultProps },
      components: Object.fromEntries(
        Object.entries(components).map(([name, c]) => [
          name,
          {
            label: c.label,
            category: categories[c.category]?.title,
            description: c.description,
            fields: c.fields,
            defaultProps: c.defaultProps,
          },
        ]),
      ),
    }),
    read,
  );

  tool("list_projects", "List all prototype projects.", {}, async () => api("GET", "/projects"), read);

  tool(
    "create_project",
    "Create a new prototype project.",
    { name: z.string(), description: z.string().optional(), author: authorSchema },
    async ({ name, description, author }) => api("POST", "/projects", { name, description, author: author || "AI Agent" }),
  );

  tool(
    "get_project",
    "Read a project: name, description, the shared shell (layout, theme color, menu items → page ids) and its pages.",
    { projectId: z.string() },
    async ({ projectId }) => {
      const [project, pages] = await Promise.all([api("GET", `/projects/${projectId}`), api("GET", `/projects/${projectId}/pages`)]);
      return { ...project, pages: pages.map((p) => ({ id: p.id, name: p.name, version: p.version, ...links(projectId, p.id) })) };
    },
    read,
  );

  tool(
    "update_project_shell",
    "Change the project's shared layout: layout (side/top/none), style (modern/classic/dark), appName, logoIcon, primaryColor (hex), borderRadius, siderTheme (light/dark) and/or menu (full replacement list of { label, icon, pageId }). Only the given keys change.",
    {
      projectId: z.string(),
      shell: z
        .object({
          layout: z.enum(["side", "top", "none"]).optional(),
          appName: z.string().optional(),
          logoIcon: z.string().optional(),
          primaryColor: z.string().optional(),
          borderRadius: z.number().optional(),
          siderTheme: z.enum(["light", "dark"]).optional(),
          style: z.enum(["modern", "classic", "dark"]).optional().describe("Visual style of every page: modern (soft shadows, borderless cards), classic (Ant Design default), dark"),
          menu: z.array(z.object({ label: z.string(), icon: z.string().optional(), pageId: z.string().optional() })).optional(),
        })
        .describe("Shell keys to change"),
    },
    async ({ projectId, shell }) => (await api("PATCH", `/projects/${projectId}`, { shell })).shell,
  );

  tool(
    "list_pages",
    "List the pages in a project (metadata only: id, name, version, last editor).",
    { projectId: z.string() },
    async ({ projectId }) => {
      const pages = await api("GET", `/projects/${projectId}/pages`);
      return pages.map((p) => ({ ...p, ...links(projectId, p.id) }));
    },
    read,
  );

  tool(
    "create_page",
    `Create a page in a project: from a template (${Object.keys(TEMPLATES).join(", ")}), as a copy of another page (copyFrom), or with your own data. By default it is also added to the project menu.`,
    {
      projectId: z.string(),
      name: z.string(),
      data: pageDataSchema.optional(),
      template: z.enum(Object.keys(TEMPLATES)).optional().describe(Object.entries(TEMPLATES).map(([k, t]) => `${k} = ${t.label}（${t.description}）`).join("; ")),
      copyFrom: z.string().optional().describe("Page id to duplicate"),
      addToMenu: z.boolean().optional().describe("Add a menu item for this page (default true)"),
      menuIcon: z.string().optional().describe("Icon name for the menu item"),
      author: authorSchema,
    },
    async ({ projectId, name, data, template, copyFrom, addToMenu, menuIcon, author }) => {
      const page = await api("POST", `/projects/${projectId}/pages`, { name, data, template, copyFrom, addToMenu, menuIcon, author: author || "AI Agent" });
      return { id: page.id, version: page.version, ...links(projectId, page.id), outline: outline(page.data.content).join("\n") };
    },
  );

  tool(
    "get_page",
    "Read a page: full JSON data, current version and an outline of the component tree with ids.",
    { projectId: z.string(), pageId: z.string() },
    async ({ projectId, pageId }) => {
      const page = await api("GET", `/projects/${projectId}/pages/${pageId}`);
      return { ...page, ...links(projectId, pageId), outline: outline(page.data.content).join("\n") };
    },
    read,
  );

  tool(
    "update_page",
    "Replace a page's whole data. Pass baseVersion (from get_page); if someone saved in between, the call fails with 409 and you should re-read and retry.",
    {
      projectId: z.string(),
      pageId: z.string(),
      data: pageDataSchema,
      baseVersion: z.number().int(),
      name: z.string().optional().describe("Rename the page"),
      summary: z.string().optional().describe("Short description of the change for version history"),
      author: authorSchema,
    },
    async ({ projectId, pageId, data, baseVersion, name, summary, author }) => {
      const saved = await api("PUT", `/projects/${projectId}/pages/${pageId}`, {
        data,
        baseVersion,
        name,
        summary,
        author: author || "AI Agent",
      });
      return { version: saved.version, ...links(projectId, pageId), outline: outline(saved.data.content).join("\n") };
    },
  );

  tool(
    "update_component",
    "Change props of one component (found by id from get_page's outline). Only the given props change. To change the page settings (title, layout, menu) use componentId 'root'.",
    {
      projectId: z.string(),
      pageId: z.string(),
      componentId: z.string(),
      props: z.record(z.string(), z.any()),
      summary: z.string().optional(),
      author: authorSchema,
    },
    async ({ projectId, pageId, componentId, props, summary, author }) =>
      mutatePage({ projectId, pageId, author, summary: summary || `修改 ${componentId}` }, (data) => {
        if (componentId === "root") {
          data.root.props = { ...data.root.props, ...props };
          return;
        }
        const found = locate(data.content, componentId);
        if (!found) throw new Error(`Component ${componentId} not found`);
        found.item.props = { ...found.item.props, ...props, id: componentId };
      }),
  );

  tool(
    "insert_component",
    "Insert a component (it may contain nested children in its slot props). Without parentId it goes into the top level of the page; with parentId it goes into that component's slot.",
    {
      projectId: z.string(),
      pageId: z.string(),
      component: componentSchema,
      parentId: z.string().optional().describe("Id of the container component (Card, Grid, Section, Form, ...)"),
      slot: z.string().optional().describe("Slot name on the parent, e.g. content / items / fields. Defaults to the parent's first slot."),
      index: z.number().int().optional().describe("Position in the list; default = append at the end"),
      summary: z.string().optional(),
      author: authorSchema,
    },
    async ({ projectId, pageId, component, parentId, slot, index, summary, author }) =>
      mutatePage({ projectId, pageId, author, summary: summary || `新增 ${component.type}` }, (data) => {
        let list = data.content;
        if (parentId) {
          const parent = locate(data.content, parentId);
          if (!parent) throw new Error(`Parent ${parentId} not found`);
          const slots = slotFieldsOf(parent.item.type);
          const slotName = slot || slots[0];
          if (!slots.includes(slotName)) throw new Error(`${parent.item.type} has no slot "${slotName}" (slots: ${slots.join(", ") || "none"})`);
          parent.item.props[slotName] ||= [];
          list = parent.item.props[slotName];
        }
        list.splice(index ?? list.length, 0, component);
      }),
  );

  tool(
    "remove_component",
    "Remove a component (and everything inside it) by id.",
    { projectId: z.string(), pageId: z.string(), componentId: z.string(), summary: z.string().optional(), author: authorSchema },
    async ({ projectId, pageId, componentId, summary, author }) =>
      mutatePage({ projectId, pageId, author, summary: summary || `刪除 ${componentId}` }, (data) => {
        const found = locate(data.content, componentId);
        if (!found) throw new Error(`Component ${componentId} not found`);
        found.list.splice(found.index, 1);
      }),
  );

  tool(
    "list_versions",
    "List the saved versions of a page (who changed it, when, and the summary).",
    { projectId: z.string(), pageId: z.string() },
    async ({ projectId, pageId }) => api("GET", `/projects/${projectId}/pages/${pageId}/versions`),
    read,
  );

  tool(
    "restore_version",
    "Restore an older version of a page (saved as a new version, so nothing is lost).",
    { projectId: z.string(), pageId: z.string(), version: z.number().int(), author: authorSchema },
    async ({ projectId, pageId, version, author }) => {
      const saved = await api("POST", `/projects/${projectId}/pages/${pageId}/versions/${version}/restore`, {
        author: author || "AI Agent",
      });
      return { version: saved.version, ...links(projectId, pageId) };
    },
  );

  return server;
}
