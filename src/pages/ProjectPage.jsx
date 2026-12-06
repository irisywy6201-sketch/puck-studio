import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { App, Breadcrumb, Button, Checkbox, Drawer, Form, Input, List, Modal, Popconfirm, Segmented, Select, Space, Table, Tag, Tooltip, Typography } from "antd";
import { CopyOutlined, DeleteOutlined, EditOutlined, EyeOutlined, HistoryOutlined, LayoutOutlined, PlusOutlined, RobotOutlined } from "@ant-design/icons";
import { api, fmtTime, getAuthor } from "../api.js";
import AuthorInput from "../components/AuthorInput.jsx";
import ShellDrawer from "../components/ShellDrawer.jsx";
import TemplatePicker from "../components/TemplatePicker.jsx";

const isAgent = (name) => /agent|ai\b|claude|mcp/i.test(name || "");
const Who = ({ name }) =>
  isAgent(name) ? (
    <Tag icon={<RobotOutlined />} color="purple">
      {name}
    </Tag>
  ) : (
    <span>{name}</span>
  );

export default function ProjectPage() {
  const { pid } = useParams();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [pages, setPages] = useState(null);
  const [creating, setCreating] = useState(false);
  const [history, setHistory] = useState(null); // { page, versions }
  const [shellOpen, setShellOpen] = useState(false);
  const [form] = Form.useForm();

  const load = () =>
    Promise.all([api.getProject(pid), api.listPages(pid)])
      .then(([p, list]) => {
        setProject(p);
        setPages(list);
      })
      .catch((e) => message.error(e.message));

  useEffect(() => {
    load();
    const t = setInterval(() => api.listPages(pid).then(setPages).catch(() => {}), 5000);
    return () => clearInterval(t);
  }, [pid]);

  const create = async () => {
    const { name, addToMenu, source = "template", template = "blank", copyFrom } = await form.validateFields();
    const page = await api.createPage(pid, {
      name,
      addToMenu,
      ...(source === "copy" ? { copyFrom } : { template }),
      author: getAuthor(),
    });
    setCreating(false);
    navigate(`/p/${pid}/${page.id}/edit`);
  };

  const duplicate = async (p) => {
    const copy = await api.createPage(pid, { name: `${p.name}（副本）`, copyFrom: p.id, addToMenu: false, author: getAuthor() });
    message.success(`已建立「${copy.name}」`);
    load();
  };

  const openHistory = async (page) => setHistory({ page, versions: await api.listVersions(pid, page.id) });

  const restore = async (v) => {
    await api.restoreVersion(pid, history.page.id, v, { author: getAuthor() });
    message.success(`已還原至 v${v}（存成新版本）`);
    await openHistory(history.page);
    load();
  };

  return (
    <div className="studio-shell">
      <Breadcrumb items={[{ title: <Link to="/">所有專案</Link> }, { title: project?.name || "…" }]} style={{ marginBottom: 16 }} />
      <div className="studio-topbar">
        <div style={{ minWidth: 0 }}>
          <Typography.Title
            level={2}
            style={{ margin: 0 }}
            editable={project ? { onChange: (name) => name && api.updateProject(pid, { name }).then(setProject), triggerType: ["icon"] } : false}
          >
            {project?.name}
          </Typography.Title>
          <Typography.Paragraph
            type="secondary"
            style={{ margin: 0 }}
            editable={project ? { onChange: (description) => api.updateProject(pid, { description }).then(setProject) } : false}
          >
            {project?.description || "（沒有說明）"}
          </Typography.Paragraph>
        </div>
        <Space wrap>
          <AuthorInput />
          <Button icon={<LayoutOutlined />} onClick={() => setShellOpen(true)} disabled={!project}>
            版型與選單
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
            新增頁面
          </Button>
        </Space>
      </div>

      <Table
        rowKey="id"
        loading={!pages}
        dataSource={pages || []}
        pagination={false}
        scroll={{ x: 640 }}
        columns={[
          { title: "頁面", dataIndex: "name", render: (name, p) => <Link to={`/p/${pid}/${p.id}`}>{name}</Link> },
          { title: "版本", dataIndex: "version", width: 80, render: (v) => `v${v}` },
          {
            title: "最後修改",
            render: (_, p) => (
              <Space size={4} wrap>
                <Who name={p.updatedBy} />
                <Typography.Text type="secondary">{fmtTime(p.updatedAt)}</Typography.Text>
              </Space>
            ),
          },
          {
            title: "",
            width: 260,
            render: (_, p) => (
              <Space size={0}>
                <Button type="link" icon={<EyeOutlined />} onClick={() => navigate(`/p/${pid}/${p.id}`)}>
                  預覽
                </Button>
                <Button type="link" icon={<EditOutlined />} onClick={() => navigate(`/p/${pid}/${p.id}/edit`)}>
                  編輯
                </Button>
                <Tooltip title="建立副本">
                  <Button type="text" icon={<CopyOutlined />} aria-label="建立副本" onClick={() => duplicate(p)} />
                </Tooltip>
                <Tooltip title="版本歷史">
                  <Button type="text" icon={<HistoryOutlined />} aria-label="版本歷史" onClick={() => openHistory(p)} />
                </Tooltip>
                <Popconfirm
                  title="刪除頁面？"
                  description="頁面和它的版本歷史都會刪除。"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => api.deletePage(pid, p.id).then(load)}
                >
                  <Button type="text" icon={<DeleteOutlined />} aria-label="刪除頁面" />
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal title="新增頁面" open={creating} onOk={create} onCancel={() => setCreating(false)} okText="建立並編輯" width={720} destroyOnHidden>
        <Form
          form={form}
          layout="vertical"
          preserve={false}
          initialValues={{ source: "template", template: "list", addToMenu: true }}
          onValuesChange={(changed) => {
            // A login page normally shouldn't appear in the app menu.
            if (changed.template) form.setFieldValue("addToMenu", changed.template !== "login");
          }}
        >
          <Form.Item name="name" label="頁面名稱" rules={[{ required: true, message: "請輸入名稱" }]}>
            <Input autoFocus placeholder="例如：訂單列表" />
          </Form.Item>
          <Form.Item name="source" label="從哪裡開始">
            <Segmented
              options={[
                { label: "使用範本", value: "template" },
                { label: "複製現有頁面", value: "copy", disabled: !pages?.length },
              ]}
            />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(a, b) => a.source !== b.source}>
            {({ getFieldValue }) =>
              getFieldValue("source") === "copy" ? (
                <Form.Item name="copyFrom" label="要複製的頁面" rules={[{ required: true, message: "請選擇頁面" }]}>
                  <Select placeholder="選擇頁面" options={(pages || []).map((p) => ({ value: p.id, label: p.name }))} />
                </Form.Item>
              ) : (
                <Form.Item name="template">
                  <TemplatePicker />
                </Form.Item>
              )
            }
          </Form.Item>
          <Form.Item name="addToMenu" valuePropName="checked" style={{ marginBottom: 0 }}>
            <Checkbox>加入專案選單（側邊 / 頂部選單會多一個項目連到這頁）</Checkbox>
          </Form.Item>
        </Form>
      </Modal>

      {project && (
        <ShellDrawer open={shellOpen} onClose={() => setShellOpen(false)} project={project} pages={pages || []} onSaved={setProject} />
      )}

      <Drawer title={`版本歷史 — ${history?.page.name || ""}`} open={!!history} onClose={() => setHistory(null)} size={420}>
        <List
          dataSource={history?.versions || []}
          renderItem={(v, i) => (
            <List.Item
              actions={[
                <a key="view" href={`/p/${pid}/${history.page.id}?v=${v.version}`} target="_blank" rel="noreferrer">
                  查看
                </a>,
                i === 0 ? (
                  <Tag key="cur">目前</Tag>
                ) : (
                  <Popconfirm key="restore" title={`還原至 v${v.version}？`} description="會存成一個新版本，不會遺失現有內容。" onConfirm={() => restore(v.version)}>
                    <a>還原</a>
                  </Popconfirm>
                ),
              ]}
            >
              <List.Item.Meta
                title={
                  <Space size={4} wrap>
                    <b>v{v.version}</b>
                    <Who name={v.updatedBy} />
                  </Space>
                }
                description={
                  <>
                    <div>{v.summary || "（沒有說明）"}</div>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {fmtTime(v.updatedAt)}
                    </Typography.Text>
                  </>
                }
              />
            </List.Item>
          )}
        />
      </Drawer>
    </div>
  );
}
