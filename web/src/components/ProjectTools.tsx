"use client";
// Project-level tools on the project page: change summaries (version diff / changelog) and the
// rule-based design review. Both are computed by the backend (api/app/diff.py, api/app/review.py),
// the same code AI agents call through MCP.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Alert, App, Badge, Button, Drawer, Empty, Modal, Segmented, Space, Spin, Tag, Typography } from "antd";
import { AuditOutlined, CopyOutlined, DiffOutlined, EditOutlined, EyeOutlined } from "@ant-design/icons";
import { api, fmtTime, type Change, type Changelog, type ReviewIssue, type ReviewResult } from "../lib/api";

const KIND: Record<Change["kind"], { label: string; color: string }> = {
  added: { label: "新增", color: "green" },
  removed: { label: "刪除", color: "red" },
  moved: { label: "移動", color: "blue" },
  changed: { label: "修改", color: "gold" },
  reordered: { label: "順序", color: "cyan" },
  page: { label: "頁面", color: "purple" },
};

export function ChangeList({ changes }: { changes: Change[] }) {
  if (!changes.length) return <Typography.Text type="secondary">（沒有內容變更）</Typography.Text>;
  return (
    <ul className="change-list">
      {changes.map((c, i) => (
        <li key={i}>
          <Tag color={KIND[c.kind]?.color} variant="filled">
            {KIND[c.kind]?.label || c.kind}
          </Tag>
          <span>{c.text}</span>
        </li>
      ))}
    </ul>
  );
}

function useCopy() {
  const { message } = App.useApp();
  return (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => message.success("已複製，可以貼到 Slack / Teams / 會議記錄"),
      () => message.error("無法複製，請手動選取文字"),
    );
}

/** Inline "變更" of one version (vs the previous one), used in the version history drawer. */
export function VersionDiff({ pid, pageId, version }: { pid: string; pageId: string; version: number }) {
  const [diff, setDiff] = useState<{ from: number | null; changes: Change[]; text: string } | null>(null);
  const copy = useCopy();
  useEffect(() => {
    api.diffPage(pid, pageId, undefined, version).then(setDiff).catch(() => setDiff({ from: null, changes: [], text: "" }));
  }, [pid, pageId, version]);
  if (!diff) return <Spin size="small" />;
  return (
    <div className="version-diff">
      <Space size={4} style={{ marginBottom: 4 }}>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {diff.from ? `與 v${diff.from} 相比` : "第一個版本"}
        </Typography.Text>
        {diff.changes.length > 0 && (
          <Button size="small" type="link" icon={<CopyOutlined />} onClick={() => copy(diff.text)}>
            複製
          </Button>
        )}
      </Space>
      <ChangeList changes={diff.changes} />
    </div>
  );
}

const RANGES = [
  { label: "今天", value: "1" },
  { label: "7 天", value: "7" },
  { label: "30 天", value: "30" },
  { label: "全部", value: "all" },
];

function sinceOf(range: string) {
  if (range === "all") return undefined;
  const d = new Date();
  if (range === "1") d.setHours(0, 0, 0, 0);
  else d.setDate(d.getDate() - Number(range));
  return d.toISOString();
}

export function ChangelogButton({ pid, disabled }: { pid: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState("7");
  const [log, setLog] = useState<Changelog | null>(null);
  const copy = useCopy();
  useEffect(() => {
    if (!open) return;
    setLog(null);
    api.changelog(pid, sinceOf(range)).then(setLog);
  }, [open, range, pid]);

  return (
    <>
      <Button icon={<DiffOutlined />} disabled={disabled} onClick={() => setOpen(true)}>
        變更紀錄
      </Button>
      <Modal
        open={open}
        onCancel={() => setOpen(false)}
        title="專案變更紀錄"
        width={760}
        footer={
          <Space>
            <Button icon={<CopyOutlined />} disabled={!log?.pages.length} onClick={() => log && copy(log.text)}>
              複製 Markdown
            </Button>
            <Button type="primary" onClick={() => setOpen(false)}>
              關閉
            </Button>
          </Space>
        }
      >
        <Segmented options={RANGES} value={range} onChange={(v) => setRange(String(v))} style={{ marginBottom: 16 }} />
        {!log ? (
          <Spin />
        ) : !log.pages.length ? (
          <Empty description="這段期間沒有頁面變更" />
        ) : (
          <div className="changelog">
            {log.pages.map((p) => (
              <section key={p.pageId}>
                <Space size={6} wrap>
                  <Typography.Text strong>
                    <Link href={`/p/${pid}/${p.pageId}`}>{p.name}</Link>
                  </Typography.Text>
                  {p.isNew ? <Tag color="green">新頁面</Tag> : <Tag>{`v${p.from} → v${p.to}`}</Tag>}
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {p.authors.join("、")} · {fmtTime(p.updatedAt)}
                  </Typography.Text>
                </Space>
                <ChangeList changes={p.changes} />
              </section>
            ))}
          </div>
        )}
      </Modal>
    </>
  );
}

const SEVERITY: Record<ReviewIssue["severity"], { label: string; color: string; status: "error" | "warning" | "processing" }> = {
  error: { label: "錯誤", color: "red", status: "error" },
  warning: { label: "警告", color: "orange", status: "warning" },
  info: { label: "建議", color: "blue", status: "processing" },
};

export function ReviewButton({ pid, disabled }: { pid: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<ReviewResult | null>(null);
  const [filter, setFilter] = useState<"all" | ReviewIssue["severity"]>("all");
  const run = () => {
    setResult(null);
    api.review(pid).then(setResult);
  };
  useEffect(() => {
    if (open) run();
  }, [open, pid]);

  const issues = (result?.issues || []).filter((i) => filter === "all" || i.severity === filter);
  const groups = new Map<string, { pageId: string | null; pageName: string; items: ReviewIssue[] }>();
  for (const i of issues) {
    const key = i.pageId || "";
    if (!groups.has(key)) groups.set(key, { pageId: i.pageId, pageName: i.pageName || "整個專案", items: [] });
    groups.get(key)!.items.push(i);
  }

  return (
    <>
      <Button icon={<AuditOutlined />} disabled={disabled} onClick={() => setOpen(true)}>
        設計檢查
      </Button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="設計檢查"
        size={560}
        extra={
          <Button size="small" onClick={run}>
            重新檢查
          </Button>
        }
      >
        {!result ? (
          <Spin />
        ) : (
          <>
            <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
              依固定規則檢查 {result.pageCount} 個頁面：連結失效、刪除沒有確認、表單沒標必填、狀態顏色不一致、缺少空狀態、按鈕沒有動作、沒用到的彈窗、孤兒頁面。AI 代理可用 MCP 工具 review_project 跑同一套檢查並自動修正。
            </Typography.Paragraph>
            <Segmented
              style={{ marginBottom: 16 }}
              value={filter}
              onChange={(v) => setFilter(v as typeof filter)}
              options={[
                { label: `全部 ${result.issues.length}`, value: "all" },
                ...(["error", "warning", "info"] as const).map((s) => ({
                  value: s,
                  label: (
                    <Badge status={SEVERITY[s].status} text={`${SEVERITY[s].label} ${result.counts[s]}`} />
                  ),
                })),
              ]}
            />
            {!result.issues.length && <Alert type="success" showIcon title="沒有發現問題" />}
            {[...groups.values()].map((g) => (
              <section key={g.pageId || "project"} className="review-group">
                <Space style={{ marginBottom: 8 }}>
                  <Typography.Text strong>{g.pageName}</Typography.Text>
                  {g.pageId && (
                    <Link href={`/p/${pid}/${g.pageId}/edit`}>
                      <EditOutlined /> 編輯
                    </Link>
                  )}
                </Space>
                {g.items.map((i, n) => (
                  <div key={n} className={`review-item is-${i.severity}`}>
                    <Space size={4} wrap>
                      <Tag color={SEVERITY[i.severity].color} variant="filled">
                        {i.ruleLabel}
                      </Tag>
                      {i.component && <Typography.Text strong>{i.component}</Typography.Text>}
                    </Space>
                    <div>{i.message}</div>
                    {i.pageId && i.componentId && (
                      <Space size={12}>
                        <Link href={`/p/${pid}/${i.pageId}/edit?select=${encodeURIComponent(i.componentId)}`}>
                          <EditOutlined /> 到編輯器修正
                        </Link>
                        <Link href={`/p/${pid}/${i.pageId}?focus=${encodeURIComponent(i.componentId)}`}>
                          <EyeOutlined /> 在預覽中標示
                        </Link>
                      </Space>
                    )}
                  </div>
                ))}
              </section>
            ))}
          </>
        )}
      </Drawer>
    </>
  );
}
