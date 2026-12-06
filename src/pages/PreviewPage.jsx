import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Render } from "@puckeditor/core";
import { Button, Result, Space, Spin, Tag, Typography } from "antd";
import { AppstoreOutlined, EditOutlined } from "@ant-design/icons";
import { api, fmtTime } from "../api.js";
import { config } from "../puck/config.jsx";
import { NavContext } from "../puck/nav.jsx";

const POLL_MS = 3000;

/** Read-only page view. Menu items and linked buttons navigate between pages.
 *  Auto-refreshes when someone (or an AI agent) saves a new version. */
export default function PreviewPage() {
  const { pid, pageId } = useParams();
  const [search] = useSearchParams();
  const pinned = search.get("v"); // ?v=3 shows a specific old version (no auto-refresh)
  const navigate = useNavigate();
  const [page, setPage] = useState(null);
  const [project, setProject] = useState(null);
  const [pages, setPages] = useState([]);
  const [error, setError] = useState(null);
  const versionRef = useRef(0);

  useEffect(() => {
    let alive = true;
    setError(null);
    const fetchPage = () => (pinned ? api.getVersion(pid, pageId, pinned) : api.getPage(pid, pageId));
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

  const nav = useMemo(
    () => ({
      mode: "preview",
      pid,
      pageId,
      pages,
      shell: project?.shell,
      go: (target) => {
        if (pages.some((p) => p.id === target)) navigate(`/p/${pid}/${target}`);
      },
      hint: () => {},
    }),
    [pid, pageId, pages, project],
  );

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
        <Button size="small" shape="round" type="primary" icon={<EditOutlined />} onClick={() => navigate(`/p/${pid}/${pageId}/edit`)}>
          編輯
        </Button>
      </div>
    </NavContext.Provider>
  );
}
