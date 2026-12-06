// Edits the project's shared app layout: sidebar / top menu, app name, theme color, menu items → pages.
import { useEffect, useState } from "react";
import { App, Button, Drawer, Empty, Input, Segmented, Select, Slider, Space, Typography } from "antd";
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import { api } from "../api.js";
import { ColorInput, IconInput } from "../puck/fields.jsx";
import { STYLE_PRESETS, tint } from "../puck/theme.js";

const THEME_PRESETS = [{ label: "主題色", colors: ["#1677ff", "#2f54eb", "#722ed1", "#eb2f96", "#f5222d", "#fa541c", "#fa8c16", "#faad14", "#52c41a", "#13c2c2", "#262626"] }];

/** Tiny drawing of a page in each visual style. */
function StyleSwatch({ kind, primary = "#1677ff" }) {
  const dark = kind === "dark";
  const modern = kind === "modern";
  const bg = dark ? "#0b1120" : modern ? "#f3f5f9" : "#f5f5f5";
  const cardBg = dark ? "#111a2e" : "#fff";
  const card = {
    background: cardBg,
    borderRadius: modern || dark ? 5 : 2,
    border: modern ? "1px solid transparent" : `1px solid ${dark ? "#24314d" : "#e5e5e5"}`,
    boxShadow: modern ? "0 1px 4px rgba(15,23,42,.12)" : "none",
    flex: 1,
    padding: 4,
  };
  return (
    <span className="style-swatch" style={{ background: bg }}>
      <span style={{ width: 16, background: dark ? "#0f172a" : modern ? "linear-gradient(180deg,#0f172a,#172340)" : "#fff", borderRight: modern || dark ? 0 : "1px solid #eee" }} />
      <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4, padding: 5 }}>
        <span style={{ display: "flex", gap: 4 }}>
          {[0, 1].map((i) => (
            <span key={i} style={card}>
              <span style={{ display: "block", width: 8, height: 8, borderRadius: 3, background: modern || dark ? tint(primary, 0.25) : "transparent", marginBottom: 2 }} />
              <span style={{ display: "block", height: 4, width: "70%", borderRadius: 2, background: dark ? "#cbd5e1" : "#334155" }} />
            </span>
          ))}
        </span>
        <span style={{ ...card, flex: "none", height: 16 }}>
          <span style={{ display: "block", height: 4, width: "40%", borderRadius: 2, background: primary }} />
        </span>
      </span>
    </span>
  );
}

const Label = ({ children }) => (
  <Typography.Text strong style={{ display: "block", marginBottom: 6 }}>
    {children}
  </Typography.Text>
);

export default function ShellDrawer({ open, onClose, project, pages, onSaved, onDraftChange }) {
  const { message } = App.useApp();
  const [shell, setShell] = useState(project?.shell);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setShell(project?.shell);
  }, [open, project]);

  const update = (patch) => {
    const next = { ...shell, ...patch };
    setShell(next);
    onDraftChange?.(next);
  };
  const setItem = (i, patch) => update({ menu: shell.menu.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const move = (i, d) => {
    const menu = [...shell.menu];
    [menu[i], menu[i + d]] = [menu[i + d], menu[i]];
    update({ menu });
  };

  const save = async () => {
    setSaving(true);
    try {
      const saved = await api.updateProject(project.id, { shell });
      message.success("版型與選單已儲存");
      onSaved?.(saved);
      onClose();
    } catch (e) {
      message.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const cancel = () => {
    onDraftChange?.(null);
    onClose();
  };

  if (!shell) return null;
  const inMenu = new Set(shell.menu.map((m) => m.pageId));

  return (
    <Drawer
      title="版型與選單（整個專案共用）"
      open={open}
      onClose={cancel}
      size={460}
      mask={false}
      extra={
        <Space>
          <Button onClick={cancel}>取消</Button>
          <Button type="primary" loading={saving} onClick={save}>
            儲存
          </Button>
        </Space>
      }
    >
      <Space orientation="vertical" size={20} style={{ width: "100%" }}>
        <div>
          <Label>視覺風格</Label>
          <div className="style-picker">
            {STYLE_PRESETS.map((s) => (
              <button
                type="button"
                key={s.value}
                className={`style-option${(shell.style || "modern") === s.value ? " is-active" : ""}`}
                onClick={() => update({ style: s.value })}
              >
                <StyleSwatch kind={s.value} primary={shell.primaryColor} />
                <span className="style-option-name">{s.label}</span>
                <span className="style-option-desc">{s.description}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label>版型</Label>
          <Segmented
            block
            value={shell.layout}
            onChange={(layout) => update({ layout })}
            options={[
              { label: "側邊選單", value: "side" },
              { label: "頂部選單", value: "top" },
              { label: "無（空白頁）", value: "none" },
            ]}
          />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            個別頁面（例如登入頁）可以在「頁面設定」把「顯示專案版型」設成隱藏。
          </Typography.Text>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div>
            <Label>系統名稱</Label>
            <Input value={shell.appName} onChange={(e) => update({ appName: e.target.value })} />
          </div>
          <div>
            <Label>Logo 圖示</Label>
            <IconInput value={shell.logoIcon} onChange={(logoIcon) => update({ logoIcon })} />
          </div>
          <div>
            <Label>主題色（按鈕、選中狀態）</Label>
            <ColorInput value={shell.primaryColor} onChange={(primaryColor) => update({ primaryColor: primaryColor || "#1677ff" })} presets={THEME_PRESETS} />
          </div>
          <div>
            <Label>選單底色</Label>
            <Segmented block value={shell.siderTheme} onChange={(siderTheme) => update({ siderTheme })} options={[{ label: "淺色", value: "light" }, { label: "深色", value: "dark" }]} />
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <Label>圓角：{shell.borderRadius}px</Label>
            <Slider min={0} max={16} value={shell.borderRadius} onChange={(borderRadius) => update({ borderRadius })} />
          </div>
        </div>

        <div>
          <Label>選單項目（點擊後前往的頁面）</Label>
          {shell.menu.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="還沒有選單項目" />}
          <Space orientation="vertical" style={{ width: "100%" }}>
            {shell.menu.map((m, i) => (
              <div key={m.key} style={{ display: "grid", gridTemplateColumns: "110px 1fr", gap: 6, padding: 8, border: "1px solid #f0f0f0", borderRadius: 6 }}>
                <IconInput value={m.icon} onChange={(icon) => setItem(i, { icon })} />
                <Input value={m.label} placeholder="名稱" onChange={(e) => setItem(i, { label: e.target.value })} />
                <div style={{ gridColumn: "1 / -1", display: "flex", gap: 6 }}>
                  <Select
                    style={{ flex: 1 }}
                    value={m.pageId || undefined}
                    placeholder="選擇頁面"
                    allowClear
                    onChange={(pageId) => setItem(i, { pageId: pageId || "" })}
                    options={pages.map((p) => ({ value: p.id, label: p.name }))}
                  />
                  <Button icon={<ArrowUpOutlined />} disabled={i === 0} onClick={() => move(i, -1)} aria-label="上移" />
                  <Button icon={<ArrowDownOutlined />} disabled={i === shell.menu.length - 1} onClick={() => move(i, 1)} aria-label="下移" />
                  <Button danger icon={<DeleteOutlined />} onClick={() => update({ menu: shell.menu.filter((_, j) => j !== i) })} aria-label="刪除" />
                </div>
              </div>
            ))}
          </Space>
          <Space wrap style={{ marginTop: 8 }}>
            <Button icon={<PlusOutlined />} onClick={() => update({ menu: [...shell.menu, { key: `k${Date.now()}`, label: "新項目", icon: "FileOutlined", pageId: "" }] })}>
              新增項目
            </Button>
            {pages
              .filter((p) => !inMenu.has(p.id))
              .map((p) => (
                <Button key={p.id} type="dashed" size="small" onClick={() => update({ menu: [...shell.menu, { key: `k${Date.now()}`, label: p.name, icon: "FileOutlined", pageId: p.id }] })}>
                  + {p.name}
                </Button>
              ))}
          </Space>
        </div>
      </Space>
    </Drawer>
  );
}
