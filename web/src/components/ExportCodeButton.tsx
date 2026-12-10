"use client";
// "匯出程式碼": turns the whole project into a Next.js + Ant Design app (zip download).
// Deterministic and rule-based: web/src/codegen/generate.ts, the same generator as `npm run export:code`.
import { useState } from "react";
import { Alert, App, Button, Modal, Table, Typography } from "antd";
import { CodeOutlined } from "@ant-design/icons";
import { api } from "../lib/api";
import type { ExportResult } from "../codegen/generate";

type Done = { result: ExportResult; fileName: string; url: string };

export default function ExportCodeButton({ pid, disabled }: { pid: string; disabled?: boolean }) {
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);

  const run = async () => {
    setBusy(true);
    try {
      // Loaded on demand: the generator embeds the runtime sources (~100 KB).
      const [{ generateProject }, { RUNTIME }, { zip }] = await Promise.all([
        import("../codegen/generate"),
        import("../codegen/runtime.gen"),
        import("../codegen/zip"),
      ]);
      const bundle = await api.exportProject(pid);
      const result = generateProject(bundle, RUNTIME);
      const folder = (bundle.project.name as string).replace(/[\\/:*?"<>|\s]+/g, "-") + "-nextjs";
      const bytes = zip(result.files, folder);
      if (done) URL.revokeObjectURL(done.url);
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/zip" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${folder}.zip`;
      a.click();
      setDone({ result, fileName: `${folder}.zip`, url });
    } catch (e) {
      message.error(`匯出失敗：${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button icon={<CodeOutlined />} loading={busy} disabled={disabled} onClick={run}>
        匯出程式碼
      </Button>
      <Modal
        open={!!done}
        title="已匯出 Next.js 專案"
        width={720}
        onCancel={() => setDone(null)}
        footer={
          <Button type="primary" onClick={() => setDone(null)}>
            關閉
          </Button>
        }
      >
        {done && (
          <>
            <Typography.Paragraph>
              已下載 <a href={done.url} download={done.fileName}>{done.fileName}</a>（{Object.keys(done.result.files).length} 個檔案）。解壓後執行
              <Typography.Text code>npm install</Typography.Text>、<Typography.Text code>npm run dev</Typography.Text>，細節見專案內 README.md；頁面規格整理在
              SPEC.md，程式碼中以 <Typography.Text code>TODO(規格)</Typography.Text> 標示。
            </Typography.Paragraph>
            <Typography.Paragraph type="secondary">
              單向匯出：<Typography.Text code>*.gen.ts</Typography.Text> 每次匯出都會重新產生（欄位、假資料、資料模型型別），其他檔案是起點，交給工程師自由修改。要讓網址好讀，可在頁面設定填「網址路徑」。
            </Typography.Paragraph>
            {done.result.warnings.length > 0 && (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 12 }}
                title={`${done.result.warnings.length} 個需要注意的地方`}
                description={
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {done.result.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                }
              />
            )}
            <Table
              size="small"
              rowKey="id"
              pagination={false}
              dataSource={done.result.pages}
              columns={[
                { title: "頁面", dataIndex: "name" },
                { title: "網址", dataIndex: "route", render: (r: string) => <Typography.Text code>{r}</Typography.Text> },
                { title: "元件", dataIndex: "component", render: (c: string) => <Typography.Text type="secondary">src/views/{c}.tsx</Typography.Text> },
                { title: "規格", dataIndex: "notes", width: 60, render: (n: unknown[], p) => n.length + (p.pageNote ? 1 : 0) || "" },
              ]}
            />
          </>
        )}
      </Modal>
    </>
  );
}
