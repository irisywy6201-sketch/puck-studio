// Visual template cards for the "new page" dialog.
import { Typography } from "antd";
import { TEMPLATES } from "../../shared/templates.js";

const b = (w, h = 6, bg = "#d9d9d9", extra) => <div style={{ width: w, height: h, background: bg, borderRadius: 2, ...extra }} />;
const row = (...c) => <div style={{ display: "flex", gap: 4 }}>{c.map((x, i) => <div key={i} style={{ flex: 1 }}>{x}</div>)}</div>;
const card = (children, h) => <div style={{ background: "#fff", borderRadius: 3, padding: 4, height: h, display: "flex", flexDirection: "column", gap: 3 }}>{children}</div>;

const SKETCH = {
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

export default function TemplatePicker({ value, onChange }) {
  return (
    <div className="template-grid">
      {Object.entries(TEMPLATES).map(([key, t]) => (
        <div key={key} className={`template-card${value === key ? " is-active" : ""}`} onClick={() => onChange(key)} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && onChange(key)}>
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
  );
}
