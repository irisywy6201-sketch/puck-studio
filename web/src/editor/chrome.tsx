// Editor additions rendered inside Puck: right-click menu, keyboard shortcuts, header actions.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createUsePuck, useGetPuck } from "@puckeditor/core";
import { App, Button, Dropdown, Tooltip, Typography, type MenuProps } from "antd";
import {
  ArrowLeftOutlined, CheckCircleOutlined, CloudSyncOutlined, ExclamationCircleOutlined, EyeOutlined, LayoutOutlined,
  SaveOutlined, SelectOutlined,
} from "@ant-design/icons";
import { actions } from "./actions";
import { ContextMenuContext } from "./panels";

const usePuckSel = createUsePuck();
const isMac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform);
const MOD = isMac ? "⌘" : "Ctrl";

const isTyping = (el: any): boolean => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/** Finds the editor canvas iframe document (it can be re-created when the viewport changes). */
const canvasFrame = () => document.querySelector<HTMLIFrameElement>(".studio-editor iframe");

type Cmd = "copy" | "paste" | "duplicate" | "up" | "down" | "parent" | "delete";

export function EditorEnhancements({ children }: { children: ReactNode }) {
  const getPuck = useGetPuck();
  const { message } = App.useApp();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  // ?select=<componentId> (links from the design review): select that component once the editor is up.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("select");
    if (!id) return;
    const t = setTimeout(() => {
      try {
        actions.select(getPuck, id);
      } catch {
        /* component no longer exists */
      }
    }, 300);
    return () => clearTimeout(t);
  }, [getPuck]);

  const openAt = useCallback((x: number, y: number) => setMenu({ x, y }), []);
  const ctx = useMemo(() => ({ openAt }), [openAt]);

  const run = useCallback(
    (cmd: Cmd) => {
      if (cmd === "copy") actions.copy(getPuck) && message.success({ content: "已複製元件", key: "clip", duration: 1 });
      else if (cmd === "paste") actions.paste(getPuck);
      else if (cmd === "duplicate") actions.duplicate(getPuck);
      else if (cmd === "up") actions.move(getPuck, -1);
      else if (cmd === "down") actions.move(getPuck, 1);
      else if (cmd === "parent") actions.selectParent(getPuck);
      else if (cmd === "delete") actions.remove(getPuck);
      setMenu(null);
    },
    [getPuck],
  );

  // Keyboard shortcuts (host page + canvas iframe). Puck itself handles Delete/Backspace, undo/redo and Ctrl+I.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || isTyping((e.target as Element | null)?.ownerDocument?.activeElement)) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      let cmd: Cmd | null = null;
      if (mod && k === "c" && getPuck().selectedItem) cmd = "copy";
      else if (mod && k === "v" && actions.canPaste()) cmd = "paste";
      else if (mod && k === "d" && getPuck().selectedItem) cmd = "duplicate";
      else if (e.altKey && k === "arrowup") cmd = "up";
      else if (e.altKey && k === "arrowdown") cmd = "down";
      else if (k === "escape") return setMenu(null);
      if (!cmd) return;
      e.preventDefault();
      run(cmd);
    };
    const onContext = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.("[data-puck-component]");
      if (!el) return;
      e.preventDefault();
      actions.select(getPuck, el.getAttribute("data-puck-component"));
      // Translate iframe coordinates (the canvas is scaled) to host coordinates.
      const frame = canvasFrame();
      if (!frame?.contentWindow) return;
      const r = frame.getBoundingClientRect();
      const scale = r.width / frame.contentWindow.innerWidth;
      setMenu({ x: r.left + e.clientX * scale, y: r.top + e.clientY * scale });
    };
    const closeMenu = () => setMenu(null);

    let doc: Document | null = null;
    const attach = () => {
      const d = canvasFrame()?.contentDocument;
      if (!d || d === doc) return;
      if (doc) {
        doc.removeEventListener("keydown", onKey);
        doc.removeEventListener("contextmenu", onContext);
        doc.removeEventListener("pointerdown", closeMenu);
      }
      doc = d;
      d.addEventListener("keydown", onKey);
      d.addEventListener("contextmenu", onContext);
      d.addEventListener("pointerdown", closeMenu);
    };
    attach();
    const t = setInterval(attach, 1000);
    window.addEventListener("keydown", onKey);
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", onKey);
      const last = doc as Document | null;
      if (last) {
        last.removeEventListener("keydown", onKey);
        last.removeEventListener("contextmenu", onContext);
        last.removeEventListener("pointerdown", closeMenu);
      }
    };
  }, [run]);

  const hint = (t: string) => <span className="menu-shortcut">{t}</span>;
  const items: MenuProps["items"] = [
    { key: "copy", label: <span className="menu-row">複製{hint(`${MOD}+C`)}</span> },
    { key: "paste", label: <span className="menu-row">貼上到後面{hint(`${MOD}+V`)}</span>, disabled: !actions.canPaste() },
    { key: "duplicate", label: <span className="menu-row">建立副本{hint(`${MOD}+D`)}</span> },
    { type: "divider" },
    { key: "up", label: <span className="menu-row">上移{hint("Alt+↑")}</span> },
    { key: "down", label: <span className="menu-row">下移{hint("Alt+↓")}</span> },
    { key: "parent", label: <span className="menu-row">選取上層容器</span> },
    { type: "divider" },
    { key: "delete", danger: true, label: <span className="menu-row">刪除{hint("Delete")}</span> },
  ];

  return (
    <ContextMenuContext.Provider value={ctx}>
      {children}
      <Dropdown open={!!menu} onOpenChange={(o) => !o && setMenu(null)} menu={{ items, onClick: ({ key }) => run(key as Cmd) }} trigger={["contextMenu"]}>
        <div style={{ position: "fixed", left: menu?.x ?? -10, top: menu?.y ?? -10, width: 1, height: 1, pointerEvents: "none" }} />
      </Dropdown>
    </ContextMenuContext.Provider>
  );
}

// ---------------------------------------------------------------- header

export type SaveStatus = "saved" | "dirty" | "saving" | "conflict" | "error";

export const SaveContext = createContext<{
  status: SaveStatus;
  savedAt: string | number | null;
  createVersion: (data: any) => void;
  navigate: () => void;
  openShell: () => void;
  previewHref: string;
}>({ status: "saved", savedAt: null, createVersion: () => {}, navigate: () => {}, openShell: () => {}, previewHref: "" });

const STATUS: Record<SaveStatus, { icon: ReactNode; text: string }> = {
  saved: { icon: <CheckCircleOutlined style={{ color: "#52c41a" }} />, text: "已自動儲存" },
  dirty: { icon: <CloudSyncOutlined />, text: "有未儲存的變更…" },
  saving: { icon: <CloudSyncOutlined spin />, text: "儲存中…" },
  conflict: { icon: <ExclamationCircleOutlined style={{ color: "#fa8c16" }} />, text: "與他人修改衝突，未自動儲存" },
  error: { icon: <ExclamationCircleOutlined style={{ color: "#ff4d4f" }} />, text: "儲存失敗，稍後重試" },
};

export function HeaderActions() {
  const { status, savedAt, createVersion, navigate, openShell, previewHref } = useContext(SaveContext);
  const getPuck = useGetPuck();
  const previewMode = usePuckSel((s) => s.appState.ui.previewMode);
  const dispatch = usePuckSel((s) => s.dispatch);
  const st = STATUS[status] || STATUS.saved;
  return (
    <>
      <Tooltip title={savedAt ? `最後儲存：${new Date(savedAt).toLocaleTimeString("zh-TW", { hour12: false })}` : undefined}>
        <Typography.Text type="secondary" className="save-status">
          {st.icon} {st.text}
        </Typography.Text>
      </Tooltip>
      <Button icon={<ArrowLeftOutlined />} onClick={navigate}>
        專案
      </Button>
      <Button icon={<LayoutOutlined />} onClick={openShell}>
        版型與選單
      </Button>
      <Tooltip title={`互動模式：可以在畫布上點頁籤、展開下拉選單（${MOD}+I）`}>
        <Button
          icon={<SelectOutlined />}
          type={previewMode === "interactive" ? "primary" : "default"}
          ghost={previewMode === "interactive"}
          onClick={() => dispatch({ type: "setUi", ui: { previewMode: previewMode === "edit" ? "interactive" : "edit" } })}
        >
          {previewMode === "interactive" ? "互動中" : "互動"}
        </Button>
      </Tooltip>
      <Button icon={<EyeOutlined />} href={previewHref} target="_blank">
        預覽
      </Button>
      <Tooltip title="所有修改都會自動儲存；建立版本會留下一個有名稱的版本，方便日後還原">
        <Button type="primary" icon={<SaveOutlined />} onClick={() => createVersion(getPuck().appState.data)}>
          建立版本
        </Button>
      </Tooltip>
    </>
  );
}
