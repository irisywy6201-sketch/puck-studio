// Company theme presets (shared/themes.ts) as clickable mini page drawings, plus StyleSwatch for the
// visual-style picker. Used in the shell drawer and the "new project" dialog.
import type { CSSProperties } from "react";
import { THEME_PRESETS } from "../shared/themes";
import { tint } from "../puck/theme";

/** Tiny drawing of a page: visual style, primary color and sidebar color. */
export function StyleSwatch({ kind, primary = "#1677ff", siderDark }: { kind: string; primary?: string; siderDark?: boolean }) {
  const dark = kind === "dark";
  const modern = kind === "modern";
  const darkSider = dark || (siderDark ?? modern);
  const bg = dark ? "#0b1120" : modern ? "#f3f5f9" : "#f5f5f5";
  const cardBg = dark ? "#111a2e" : "#fff";
  const card: CSSProperties = {
    background: cardBg,
    borderRadius: modern || dark ? 5 : 2,
    border: modern ? "1px solid transparent" : `1px solid ${dark ? "#24314d" : "#e5e5e5"}`,
    boxShadow: modern ? "0 1px 4px rgba(15,23,42,.12)" : "none",
    flex: 1,
    padding: 4,
  };
  return (
    <span className="style-swatch" style={{ background: bg }}>
      <span
        style={{
          width: 16,
          display: "flex",
          flexDirection: "column",
          gap: 3,
          padding: "6px 3px",
          background: darkSider ? (dark ? "#0f172a" : "linear-gradient(180deg,#0f172a,#172340)") : "#fff",
          borderRight: darkSider ? 0 : "1px solid #eee",
        }}
      >
        <span style={{ height: 3, borderRadius: 2, background: primary }} />
        <span style={{ height: 3, borderRadius: 2, background: darkSider ? "#334155" : "#e5e7eb" }} />
        <span style={{ height: 3, borderRadius: 2, background: darkSider ? "#334155" : "#e5e7eb" }} />
      </span>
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

export default function ThemePresetPicker({ value, onChange }: { value?: string; onChange: (id: string) => void }) {
  return (
    <div className="style-picker">
      {THEME_PRESETS.map((p) => (
        <button type="button" key={p.id} className={`style-option${value === p.id ? " is-active" : ""}`} onClick={() => onChange(p.id)}>
          <StyleSwatch kind={p.style} primary={p.primaryColor} siderDark={p.siderTheme === "dark"} />
          <span className="style-option-name">{p.label}</span>
          <span className="style-option-desc">{p.description}</span>
        </button>
      ))}
    </div>
  );
}
