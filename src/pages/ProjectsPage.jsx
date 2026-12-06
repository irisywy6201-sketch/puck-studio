import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { App, Button, Card, Empty, Form, Input, Modal, Popconfirm, Skeleton, Typography } from "antd";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import { api, fmtTime, getAuthor } from "../api.js";
import AuthorInput from "../components/AuthorInput.jsx";

export default function ProjectsPage() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [projects, setProjects] = useState(null);
  const [creating, setCreating] = useState(false);
  const [form] = Form.useForm();

  const load = () => api.listProjects().then(setProjects).catch((e) => message.error(e.message));
  useEffect(() => {
    load();
  }, []);

  const create = async () => {
    const values = await form.validateFields();
    const project = await api.createProject({ ...values, author: getAuthor() });
    setCreating(false);
    form.resetFields();
    navigate(`/p/${project.id}`);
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
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
            新增專案
          </Button>
        </div>
      </div>

      {!projects ? (
        <Skeleton active />
      ) : projects.length === 0 ? (
        <Empty description="還沒有專案" />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 16 }}>
          {projects.map((p) => (
            <Card
              key={p.id}
              hoverable
              title={<Link to={`/p/${p.id}`}>{p.name}</Link>}
              extra={
                <Popconfirm
                  title="刪除專案？"
                  description="專案內所有頁面和版本歷史都會刪除，無法復原。"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => api.deleteProject(p.id).then(load)}
                >
                  <Button type="text" size="small" icon={<DeleteOutlined />} aria-label="刪除專案" />
                </Popconfirm>
              }
              onClick={(e) => {
                if (e.target.closest("button, .ant-popover")) return;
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

      <Modal title="新增專案" open={creating} onOk={create} onCancel={() => setCreating(false)} okText="建立" destroyOnHidden>
        <Form form={form} layout="vertical" preserve={false}>
          <Form.Item name="name" label="名稱" rules={[{ required: true, message: "請輸入名稱" }]}>
            <Input autoFocus />
          </Form.Item>
          <Form.Item name="description" label="說明">
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
