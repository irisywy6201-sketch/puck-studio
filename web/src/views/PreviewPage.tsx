"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Render } from "@puckeditor/core";
import { Badge, Button, Drawer, Empty, Result, Spin, Tag, Typography } from "antd";
import { AppstoreOutlined, EditOutlined, PushpinOutlined } from "@ant-design/icons";
import { collectNotes, noteNumbers } from "../shared/notes";
import { api, fmtTime, type Page, type PageMeta, type Project } from "../lib/api";
import { config } from "../puck/config";
import { NavContext, type NavValue } from "../puck/nav";

const POLL_MS = 3000;

/** Read-only page view. Menu items and linked buttons navigate between pages.
 *  Auto-refreshes when someone (or an AI agent) saves a new version. */
export default function PreviewPage() {
  const { pid, pageId } = useParams<{ pid: string; pageId: string }>();
  const search = useSearchParams();
  const pinned = search.get("v"); // ?v=3 shows a specific old version (no auto-refresh)
  const recordId = search.get("id"); // ?id=SO-1: the record a bound detail page shows
  const focusId = search.get("focus"); // ?focus=<componentId>: outline and scroll to a component (design review)
  const [showNotes, setShowNotes] = useState(false);
  const router = useRouter();
  const navigate = (to: string) => router.push(to);
  const [page, setPage] = useState<Page | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [pages, setPages] = useState<PageMeta[]>([]);
  const [error, setError] = useState<string | null>(null);
  const versionRef = useRef(0);

  useEffect(() => {
    let alive = true;
    setError(null);
    const fetchPage = () => (pinned ? api.getVersion(pid, pageId, Number(pinned)) : api.getPage(pid, pageId));
    const first = (attempt = 0) =>
      Promise.all([fetchPage(), api.getProject(pid), api.listPages(pid)])
        .then(([p, proj, list]) => {
          if (!alive) return;
          versionRef.current = p.version;
          setPage(p);
          setProject(proj);
          setPages(list);
          document.title = `${p.name} · ${proj.name}`;
        })
        .catch((e) => {
          if (!alive) return;
          if (e.status !== 404 && attempt < 8) setTimeout(() => first(attempt + 1), 1000 + attempt * 500);
          else setError(e.message);
        });
    first();
    if (pinned) return () => (alive = false);

    const t = setInterval(async () => {
      try {
        const [meta, proj] = await Promise.all([api.getPageMeta(pid, pageId), api.getProject(pid)]);
        if (!alive) return;
        setProject((old) => (JSON.stringify(old?.shell) === JSON.stringify(proj.shell) ? old : proj));
        if (meta.version !== versionRef.current) {
          const p = await api.getPage(pid, pageId);
          if (!alive) return;
          versionRef.current = p.version;
          setPage(p);
        }
      } catch {
        /* ignore */
      }
    }, POLL_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [pid, pageId, pinned]);

  const nav = useMemo<NavValue>(
    () => ({
      mode: "preview",
      pid,
      pageId,
      pages,
      shell: project?.shell || null,
      entities: project?.entities || [],
      query: recordId ? { id: recordId } : ({} as Record<string, string>),
      notes: page ? noteNumbers(collectNotes(page.data).notes) : {},
      showNotes,
      focusId: focusId || undefined,
      go: (target, params) => {
        const qs = params && Object.keys(params).length ? `?${new URLSearchParams(params)}` : "";
        if (pages.some((p) => p.id === target)) navigate(`/p/${pid}/${target}${qs}`);
      },
      hint: () => {},
    }),
    [pid, pageId, pages, project, page, recordId, showNotes, focusId],
  );
  const spec = useMemo(() => collectNotes(page?.data), [page]);

  /** Scrolls to a component's pin and flashes it. */
  const focusNote = (id: string) => {
    const el = document.querySelector(`[data-note-id="${CSS.escape(id)}"]`) as HTMLElement | null;
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("is-flash");
    void el.offsetWidth;
    el.classList.add("is-flash");
  };

  useEffect(() => {
    if (!focusId || !page) return;
    const t = setTimeout(() => focusNote(focusId), 400);
    return () => clearTimeout(t);
  }, [focusId, !!page]);

  if (error) return <Result status="404" title="找不到頁面" subTitle={error} />;
  if (!page || !project) return <Spin fullscreen />;

  return (
    <NavContext.Provider value={nav}>
      <Render key={pageId} config={config} data={page.data} />
      {/* Compact pill so it doesn't cover the prototype; details appear on hover. */}
      <div className="preview-toolbar" tabIndex={0}>
        <div className="preview-toolbar-details">
          <Typography.Text strong>{page.name}</Typography.Text>
          <Tag color={pinned ? "orange" : "blue"} style={{ margin: 0 }}>
            {pinned ? `舊版本 v${page.version}` : `v${page.version}`}
          </Tag>
          <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
            {page.updatedBy} · {fmtTime(page.updatedAt)}
          </Typography.Text>
          <Button size="small" shape="round" icon={<AppstoreOutlined />} onClick={() => navigate(`/p/${pid}`)}>
            專案
          </Button>
        </div>
        {(spec.notes.length > 0 || spec.page) && (
          <Badge count={spec.notes.length} size="small" color="#fa8c16">
            <Button size="small" shape="round" type={showNotes ? "primary" : "default"} icon={<PushpinOutlined />} onClick={() => setShowNotes((v) => !v)}>
              規格
            </Button>
          </Badge>
        )}
        <Button size="small" shape="round" type="primary" icon={<EditOutlined />} onClick={() => navigate(`/p/${pid}/${pageId}/edit`)}>
          編輯
        </Button>
      </div>
      <Drawer title="規格註記" open={showNotes} onClose={() => setShowNotes(false)} mask={false} size={360} className="spec-notes-drawer">
        {spec.page && (
          <div className="spec-note-item is-page">
            <Typography.Text strong>頁面說明</Typography.Text>
            <Typography.Paragraph style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{spec.page}</Typography.Paragraph>
          </div>
        )}
        {spec.notes.map((n) => (
          <div key={n.id} className="spec-note-item" onClick={() => focusNote(n.id)}>
            <span className="spec-note-pin is-static">{n.n}</span>
            <div style={{ minWidth: 0 }}>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>{n.label}</Typography.Text>
              <Typography.Paragraph style={{ margin: 0, whiteSpace: "pre-wrap" }}>{n.note}</Typography.Paragraph>
            </div>
          </div>
        ))}
        {!spec.page && !spec.notes.length && <Empty description="這頁沒有規格註記" />}
      </Drawer>
    </NavContext.Provider>
  );
}
