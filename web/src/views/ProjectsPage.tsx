"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { App, Button, Card, Empty, Form, Input, Modal, Popconfirm, Result, Skeleton, Tooltip, Typography, Upload } from "antd";
import { DeleteOutlined, DownloadOutlined, PlusOutlined, UploadOutlined } from "@ant-design/icons";
import { api, fmtTime, getAuthor, type PageMeta, type Project, type VersionInfo } from "../lib/api";
import AuthorInput from "../components/AuthorInput";
import ThemePresetPicker from "../components/ThemePresetPicker";
import { DEFAULT_THEME_PRESET } from "../shared/themes";

/** Saves a JSON object as a file download. */
function downloadJson(obj, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const safeFileName = (s) => String(s || "project").replace(/[\\/:*?"<>|]/g, "_");

export default function ProjectsPage() {
  const { message, modal } = App.useApp();
  const router = useRouter();
  const navigate = (to: string) => router.push(to);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [form] = Form.useForm();

  const [loadError, setLoadError] = useState<string | null>(null);
  const load = () => {
    setLoadError(null);
    return api.listProjects().then(setProjects).catch((e) => setLoadError(e.message));
  };
  useEffect(() => {
    load();
  }, []);

  const create = async () => {
    const values = await form.validateFields();
    const { themePreset, ...rest } = values;
    const project = await api.createProject({ ...rest, shell: { themePreset }, author: getAuthor() });
    setCreating(false);
    form.resetFields();
    navigate(`/p/${project.id}`);
  };

  const exportOne = async (p) => {
    try {
      const bundle = await api.exportProject(p.id);
      downloadJson(bundle, `${safeFileName(p.name)}.puck.json`);
      message.success(`已匯出「${p.name}」（${bundle.pages.length} 個頁面）`);
    } catch (e: any) {
      message.error(e.message);
    }
  };

  const importFile = async (file) => {
    setImporting(true);
    try {
      let bundle;
      try {
        bundle = JSON.parse(await file.text());
      } catch {
        throw new Error("檔案不是有效的 JSON");
      }
      const project = await api.importProject(bundle, getAuthor());
      message.success(`已匯入為「${project.name}」（${project.pageCount} 個頁面）`);
      navigate(`/p/${project.id}`);
    } catch (e: any) {
      const errors = e.body?.errors;
      modal.error({
        title: "匯入失敗",
        content: (
          <div>
            <p style={{ marginTop: 0 }}>{e.message}</p>
            {errors?.length > 0 && (
              <ul style={{ paddingLeft: 18, maxHeight: 240, overflow: "auto" }}>
                {errors.slice(0, 20).map((x) => <li key={x}>{x}</li>)}
              </ul>
            )}
          </div>
        ),
      });
    } finally {
      setImporting(false);
    }
    return Upload.LIST_IGNORE;
  };

  return (
    <div className="studio-shell">
      <div className="studio-topbar">
        <div>
          <Typography.Title level={2} style={{ margin: 0 }}>
            Puck Studio
          </Typography.Title>
          <Typography.Text type="secondary">團隊共用的 UI prototype（Ant Design 元件）</Typography.Text>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <AuthorInput />
          <Upload accept=".json,application/json" showUploadList={false} beforeUpload={importFile}>
            <Tooltip title="選擇匯出的 .puck.json 檔，會建立一個新專案">
              <Button icon={<UploadOutlined />} loading={importing}>
                匯入專案
              </Button>
            </Tooltip>
          </Upload>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
            新增專案
          </Button>
        </div>
      </div>

      {loadError && !projects ? (
        <Result
          status="warning"
          title="暫時無法載入專案"
          subTitle={`${loadError}。後端（port 8000）可能還在啟動，請稍候再試。`}
          extra={
            <Button type="primary" onClick={load}>
              重新載入
            </Button>
          }
        />
      ) : !projects ? (
        <Skeleton active />
      ) : projects.length === 0 ? (
        <Empty description="還沒有專案" />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 16 }}>
          {projects.map((p) => (
            <Card
              key={p.id}
              hoverable
              title={<Link href={`/p/${p.id}`}>{p.name}</Link>}
              extra={
                <>
                  <Tooltip title="匯出成 JSON 檔（備份、交給其他人匯入）">
                    <Button type="text" size="small" icon={<DownloadOutlined />} aria-label="匯出專案" onClick={() => exportOne(p)} />
                  </Tooltip>
                  <Popconfirm
                    title="刪除專案？"
                    description="專案內所有頁面和版本歷史都會刪除，無法復原。"
                    okButtonProps={{ danger: true }}
                    onConfirm={() => api.deleteProject(p.id).then(load)}
                  >
                    <Button type="text" size="small" icon={<DeleteOutlined />} aria-label="刪除專案" />
                  </Popconfirm>
                </>
              }
              onClick={(e) => {
                if ((e.target as Element).closest("button, .ant-popover")) return;
                navigate(`/p/${p.id}`);
              }}
            >
              <Typography.Paragraph type="secondary" ellipsis={{ rows: 2 }} style={{ minHeight: 44 }}>
                {p.description || "（沒有說明）"}
              </Typography.Paragraph>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {p.pageCount} 個頁面 · 更新於 {fmtTime(p.updatedAt)}
              </Typography.Text>
            </Card>
          ))}
        </div>
      )}

      <Modal title="新增專案" width={640} open={creating} onOk={create} onCancel={() => setCreating(false)} okText="建立" destroyOnHidden>
        <Form form={form} layout="vertical" preserve={false}>
          <Form.Item name="name" label="名稱" rules={[{ required: true, message: "請輸入名稱" }]}>
            <Input autoFocus />
          </Form.Item>
          <Form.Item name="description" label="說明">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="themePreset" label="主題" initialValue={DEFAULT_THEME_PRESET} extra="之後可以在專案的「版型與選單」更換">
            <ThemePresetPicker onChange={() => {}} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
