// Visual template cards for the "new page" dialog: built-in templates + company templates
// (pages saved from any project with 存成公司範本, stored on the server in data/templates/).
import { Popconfirm, Tag, Typography } from "antd";
import { DeleteOutlined } from "@ant-design/icons";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { TEMPLATES } from "../shared/templates";
import { api, type CompanyTemplate } from "../lib/api";

const b = (w: number | string, h = 6, bg = "#d9d9d9", extra?: CSSProperties) => <div style={{ width: w, height: h, background: bg, borderRadius: 2, ...extra }} />;
const row = (...c: ReactNode[]) => <div style={{ display: "flex", gap: 4 }}>{c.map((x, i) => <div key={i} style={{ flex: 1 }}>{x}</div>)}</div>;
const card = (children: ReactNode, h: number) => <div style={{ background: "#fff", borderRadius: 3, padding: 4, height: h, display: "flex", flexDirection: "column", gap: 3 }}>{children}</div>;

const SKETCH: Record<string, ReactNode> = {
  blank: <div style={{ flex: 1, border: "1px dashed #bfbfbf", borderRadius: 3 }} />,
  list: (
    <>
      {row(b("60%", 7, "#595959"), <div style={{ display: "flex", justifyContent: "flex-end" }}>{b(18, 7, "#1677ff")}</div>)}
      {card(row(b("100%", 5), b("100%", 5), b("100%", 5)), 14)}
      {card(<>{b("100%", 5, "#f0f0f0")}{b("100%", 4)}{b("100%", 4)}{b("100%", 4)}</>, 38)}
    </>
  ),
  form: (
    <>
      {b("50%", 7, "#595959")}
      {card(<>{row(b("100%", 8, "#f0f0f0"), b("100%", 8, "#f0f0f0"))}{row(b("100%", 8, "#f0f0f0"), b("100%", 8, "#f0f0f0"))}</>, 34)}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 3 }}>{b(16, 7)}{b(16, 7, "#1677ff")}</div>
    </>
  ),
  detail: (
    <>
      {b("50%", 7, "#595959")}
      {card(<>{row(b("100%", 4), b("100%", 4), b("100%", 4))}{row(b("100%", 4), b("100%", 4), b("100%", 4))}</>, 18)}
      {card(<>{row(b(20, 4, "#1677ff"), b(20, 4))}{b("100%", 4)}{b("80%", 4)}</>, 26)}
    </>
  ),
  dashboard: (
    <>
      {row(card(b("70%", 6, "#52c41a"), 14), card(b("70%", 6, "#52c41a"), 14), card(b("70%", 6, "#ff4d4f"), 14), card(b("70%", 6), 14))}
      <div style={{ display: "flex", gap: 4 }}>
        <div style={{ flex: 2 }}>{card(<div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: "100%" }}>{[40, 70, 55, 85, 65].map((h, i) => <div key={i} style={{ flex: 1, height: `${h}%`, background: "#1677ff" }} />)}</div>, 30)}</div>
        <div style={{ flex: 1 }}>{card(<div style={{ margin: "auto", width: 18, height: 18, borderRadius: 9, border: "3px solid #1677ff" }} />, 30)}</div>
      </div>
    </>
  ),
  login: (
    <div style={{ flex: 1, background: "#f0f5ff", display: "flex", alignItems: "center", justifyContent: "center", margin: -8, padding: 8 }}>
      <div style={{ width: "50%" }}>{card(<>{b("50%", 5, "#595959")}{b("100%", 6, "#f0f0f0")}{b("100%", 6, "#f0f0f0")}{b("100%", 6, "#1677ff")}</>, 40)}</div>
    </div>
  ),
};

export default function TemplatePicker({ value, onChange }: { value?: string; onChange: (key: string) => void }) {
  const [company, setCompany] = useState<CompanyTemplate[]>([]);
  useEffect(() => {
    api.listTemplates().then(setCompany).catch(() => setCompany([]));
  }, []);
  const remove = async (id: string) => {
    await api.deleteTemplate(id);
    setCompany((list) => list.filter((t) => t.id !== id));
    if (value === id) onChange("blank");
  };
  const pick = (key: string) => ({
    className: `template-card${value === key ? " is-active" : ""}`,
    onClick: () => onChange(key),
    role: "button",
    tabIndex: 0,
    onKeyDown: (e: React.KeyboardEvent) => e.key === "Enter" && onChange(key),
  });
  return (
    <>
      <div className="template-grid">
        {Object.entries(TEMPLATES).map(([key, t]) => (
          <div key={key} {...pick(key)}>
            <div className="template-thumb">{SKETCH[key]}</div>
            <div className="template-meta">
              <Typography.Text strong>{t.label}</Typography.Text>
              <br />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {t.description}
              </Typography.Text>
            </div>
          </div>
        ))}
      </div>
      <div className="template-section-title">
        公司範本{" "}
        <Typography.Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
          所有專案共用；在專案頁面的頁面列表按「存成公司範本」新增
        </Typography.Text>
      </div>
      {company.length ? (
        <div className="template-grid">
          {company.map((t) => (
            <div key={t.id} {...pick(t.id)}>
              <div className="template-thumb" style={{ alignItems: "center", justifyContent: "center", gap: 4 }}>
                <Typography.Text strong style={{ fontSize: 18, color: "#1677ff" }}>
                  {t.name.slice(0, 2)}
                </Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                  {t.componentCount} 個元件
                </Typography.Text>
              </div>
              <div className="template-meta">
                <Typography.Text strong>{t.name}</Typography.Text>{" "}
                <Popconfirm
                  title={`刪除公司範本「${t.name}」？`}
                  description="所有專案都看不到它了；已用它建立的頁面不受影響。"
                  okButtonProps={{ danger: true }}
                  onConfirm={(e) => {
                    e?.stopPropagation();
                    remove(t.id);
                  }}
                >
                  <DeleteOutlined aria-label="刪除公司範本" style={{ color: "#8c8c8c" }} onClick={(e) => e.stopPropagation()} />
                </Popconfirm>
                <br />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {t.description || `來自「${t.sourceProject}」`}
                </Typography.Text>
                {t.entities.length > 0 && (
                  <div>
                    <Tag variant="filled" style={{ marginTop: 4 }}>
                      資料模型：{t.entities.join("、")}
                    </Tag>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          還沒有公司範本。
        </Typography.Text>
      )}
    </>
  );
}
