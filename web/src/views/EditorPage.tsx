"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Puck, type Data, type Viewports } from "@puckeditor/core";
import { App, Button, Input, Result, Spin } from "antd";
import { ApartmentOutlined, AppstoreAddOutlined, ColumnWidthOutlined } from "@ant-design/icons";
import { ApiError, api, fmtTime, getAuthor, type Page, type PageMeta, type Project, type Shell } from "../lib/api";
import { config } from "../puck/config";
import { NavContext, type NavValue } from "../puck/nav";
import ShellDrawer from "../components/ShellDrawer";
import { zhTW } from "../editor/dictionary";
import { ComponentsPanel, DrawerItem, OutlinePanel, SearchContext, useSearchState } from "../editor/panels";
import { EditorEnhancements, HeaderActions, SaveContext, type SaveStatus } from "../editor/chrome";
import { collectNotes, noteNumbers } from "../shared/notes";

const POLL_MS = 4000;
const AUTOSAVE_MS = 1200;

// Replace Puck's default Blocks / Outline panels (same names) with searchable / content-aware versions.
const PLUGINS = [
  { name: "blocks", label: "元件", icon: <AppstoreAddOutlined />, render: () => <ComponentsPanel /> },
  { name: "outline", label: "大綱", icon: <ApartmentOutlined />, render: () => <OutlinePanel /> },
];

const VIEWPORTS: Viewports = [
  { width: "100%", height: "auto", label: "符合畫布（不縮放）", icon: <ColumnWidthOutlined /> },
  { width: 1280, height: "auto", label: "桌機 1280", icon: "Monitor" },
  { width: 768, height: "auto", label: "平板 768", icon: "Tablet" },
  { width: 390, height: "auto", label: "手機 390", icon: "Smartphone" },
];

const OVERRIDES = {
  drawerItem: DrawerItem,
  headerActions: () => <HeaderActions />,
  puck: ({ children }: { children: React.ReactNode }) => <EditorEnhancements>{children}</EditorEnhancements>,
};

/** Comparable form of page data (ignores fields Puck may add that we don't store). */
const canon = (d: any) => JSON.stringify({ r: d?.root?.props ?? {}, c: d?.content ?? [] });

export default function EditorPage() {
  const { pid, pageId } = useParams<{ pid: string; pageId: string }>();
  const router = useRouter();
  const navigate = (to: string) => router.push(to);
  const { message, modal, notification } = App.useApp();
  const search = useSearchState();
  const [page, setPage] = useState<Page | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [pages, setPages] = useState<PageMeta[]>([]);
  const [shellOpen, setShellOpen] = useState(false);
  const [shellDraft, setShellDraft] = useState<Shell | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editorKey, setEditorKey] = useState(0); // bump to remount Puck with fresh data
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  // Spec note numbers of the page being edited (pins on the canvas); only replaced when they change.
  const [notes, setNotes] = useState<Record<string, number>>({});
  const updateNotes = (data) => {
    const next = noteNumbers(collectNotes(data).notes);
    setNotes((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
  };

  const versionRef = useRef(0); // server version the editor content is based on
  const notifiedRef = useRef(0);
  const lastSavedRef = useRef(""); // canon() of what the server has
  const pendingRef = useRef<Data | null>(null); // latest unsaved data
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const savingRef = useRef(false);
  const conflictRef = useRef(false);

  const load = useCallback(async (attempt = 0) => {
    try {
      const [p, proj, list] = await Promise.all([api.getPage(pid, pageId), api.getProject(pid), api.listPages(pid)]);
      versionRef.current = p.version;
      notifiedRef.current = p.version;
      lastSavedRef.current = canon(p.data);
      pendingRef.current = null;
      conflictRef.current = false;
      clearTimeout(timerRef.current);
      setStatus("saved");
      setSavedAt(Date.parse(p.updatedAt));
      setPage(p);
      setProject(proj);
      setPages(list);
      updateNotes(p.data);
      setEditorKey((k) => k + 1);
      notification.destroy("new-version");
    } catch (e: any) {
      // Server restarting / network blip: retry quietly. Only a real 404 means the page is gone.
      if (e.status !== 404 && attempt < 8) setTimeout(() => load(attempt + 1), 1000 + attempt * 500);
      else setError(e.status === 404 ? "找不到頁面" : `無法連線到伺服器（${e.message}）`);
    }
  }, [pid, pageId]);

  useEffect(() => {
    load();
  }, [load]);

  // ------------------------------------------------------------ saving

  const showConflict = (cur, data) => {
    const m = modal.confirm({
      title: "頁面已被其他人修改",
      content: `${cur.updatedBy} 在 ${fmtTime(cur.updatedAt)} 存了 v${cur.version}。你的修改還沒存進去，要怎麼處理？`,
      footer: (
        <div style={{ display: "flex", justifyContent: "flex-end", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
          <Button
            onClick={() => {
              m.destroy();
              load();
            }}
          >
            載入對方的版本（捨棄我的修改）
          </Button>
          <Button
            danger
            type="primary"
            onClick={() => {
              m.destroy();
              conflictRef.current = false;
              save(data, { force: true, autosave: false, summary: "覆蓋他人修改" });
            }}
          >
            用我的版本覆蓋
          </Button>
        </div>
      ),
    });
  };

  async function save(data, { force = false, autosave = true, summary = "" } = {}) {
    savingRef.current = true;
    setStatus("saving");
    try {
      const saved = await api.savePage(pid, pageId, {
        data,
        baseVersion: versionRef.current,
        author: getAuthor() || "anonymous",
        summary,
        force,
        autosave,
      });
      versionRef.current = saved.version;
      notifiedRef.current = saved.version;
      lastSavedRef.current = canon(data);
      if (pendingRef.current === data) pendingRef.current = null;
      setSavedAt(Date.now());
      setStatus(pendingRef.current ? "dirty" : "saved");
      notification.destroy("new-version");
      return saved;
    } catch (e: any) {
      if (e instanceof ApiError && e.status === 409) {
        conflictRef.current = true;
        setStatus("conflict");
        showConflict(e.body.current, data);
      } else {
        setStatus("error");
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(flush, 5000);
      }
      return null;
    } finally {
      savingRef.current = false;
    }
  }

  function flush() {
    const data = pendingRef.current;
    if (!data || conflictRef.current) return;
    if (savingRef.current) {
      timerRef.current = setTimeout(flush, 400);
      return;
    }
    save(data);
  }

  const onChange = (data) => {
    updateNotes(data);
    if (canon(data) === lastSavedRef.current) return;
    pendingRef.current = data;
    if (conflictRef.current) return;
    setStatus("dirty");
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flush, AUTOSAVE_MS);
  };

  const createVersion = (data) => {
    let summary = "";
    modal.confirm({
      title: "建立版本",
      content: (
        <>
          <p style={{ marginTop: 0 }}>修改都已自動儲存。建立版本會留下一個有名稱的版本，方便之後在版本歷史中找到或還原。</p>
          <Input placeholder="版本名稱，例如：給 PM 看的第一版" onChange={(e) => (summary = e.target.value)} autoFocus />
        </>
      ),
      okText: "建立",
      cancelText: "取消",
      onOk: async () => {
        clearTimeout(timerRef.current);
        const saved = await save(data, { autosave: false, summary: summary || "建立版本" });
        if (saved) message.success(`已建立版本 v${saved.version}`);
      },
    });
  };

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    const onUnload = (e) => {
      if (pendingRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      clearTimeout(timerRef.current);
    };
  }, []);

  // Watch for saves by teammates or AI agents while this editor is open.
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const meta = await api.getPageMeta(pid, pageId);
        if (meta.version <= versionRef.current || meta.version <= notifiedRef.current) return;
        notifiedRef.current = meta.version;
        if (!pendingRef.current && !savingRef.current) {
          // Nothing unsaved here: just pull in their changes.
          await load();
          message.info({ key: "remote", content: `已載入 ${meta.updatedBy} 的最新修改（${meta.summary || "沒有說明"}）` });
          return;
        }
        notification.info({
          key: "new-version",
          title: `${meta.updatedBy} 也修改了這頁`,
          description: `${fmtTime(meta.updatedAt)}：${meta.summary || "（沒有說明）"}。你有尚未儲存的修改，載入會捨棄它們。`,
          duration: 0,
          actions: (
            <Button type="primary" size="small" onClick={() => load()}>
              載入對方的版本
            </Button>
          ),
        });
      } catch {
        /* ignore transient errors */
      }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [pid, pageId, load]);

  // ------------------------------------------------------------ contexts

  const nav = useMemo<NavValue>(
    () => ({
      mode: "edit",
      pid,
      pageId,
      pages,
      shell: shellDraft || project?.shell || null,
      entities: project?.entities || [],
      query: {},
      notes,
      showNotes: true,
      go: () => {},
      hint: ({ pageId: target, message: text }) => {
        if (text) return message.info({ key: "nav-hint", content: text });
        const name = pages.find((p) => p.id === target)?.name;
        message.info({ key: "nav-hint", content: name ? `預覽時點擊會前往「${name}」` : "這個項目還沒有連結到頁面" });
      },
    }),
    [pid, pageId, pages, project, shellDraft, notes],
  );

  const saveCtx = useMemo(
    () => ({
      status,
      savedAt,
      createVersion,
      navigate: () => navigate(`/p/${pid}`),
      openShell: () => setShellOpen(true),
      previewHref: `/p/${pid}/${pageId}`,
    }),
    [status, savedAt, pid, pageId],
  );

  if (error)
    return (
      <Result
        status={error === "找不到頁面" ? "404" : "warning"}
        title={error === "找不到頁面" ? "找不到頁面" : "暫時無法載入"}
        subTitle={error === "找不到頁面" ? "這個頁面可能已被刪除。" : error}
        extra={<Button onClick={() => navigate(`/p/${pid}`)}>回專案</Button>}
      />
    );
  if (!page || !project) return <Spin fullscreen description="載入編輯器…" />;

  return (
    <NavContext.Provider value={nav}>
      <SearchContext.Provider value={search}>
        <SaveContext.Provider value={saveCtx}>
          <div className={`studio-editor${search.query ? " is-searching" : ""}`}>
            <Puck
              key={editorKey}
              config={config}
              data={page.data}
              onChange={onChange}
              headerTitle={page.name}
              dictionary={zhTW}
              plugins={PLUGINS}
              ui={{ leftSideBarWidth: 288, rightSideBarWidth: 340 }}
              iframe={{ enabled: true, syncHostStyles: true }}
              viewports={VIEWPORTS}
              overrides={OVERRIDES}
            />
          </div>
        </SaveContext.Provider>
      </SearchContext.Provider>
      <ShellDrawer
        open={shellOpen}
        onClose={() => {
          setShellOpen(false);
          setShellDraft(null);
        }}
        project={project}
        pages={pages}
        onDraftChange={setShellDraft}
        onSaved={setProject}
      />
    </NavContext.Provider>
  );
}
