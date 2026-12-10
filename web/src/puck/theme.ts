// Visual style presets for prototypes (project shell `style`): modern | classic | dark.
//
// Everything about the look lives in ONE object that is spread onto antd's <ConfigProvider>:
//   { theme: { algorithm, token, components }, card: {...}, alert: {...}, tag: {...} }
// No global CSS overrides (.ant-xxx) — so an engineer's Next.js app that uses the same object
// renders exactly like the prototype: <ConfigProvider {...buildTheme(shell).provider}>.
import { theme as antdTheme, type ConfigProviderProps } from "antd";
import type { CSSProperties } from "react";
import type { Shell } from "../lib/api";

const FONT =
  '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';

/** Mixes a hex color with white (amount 0–1 of the color kept). "#1677ff", 0.1 → a very light blue. */
export function tint(hex, amount) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.round(255 - (255 - c) * amount));
  return `#${ch.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}
/** rgba() of a hex color. */
export function alpha(hex, a) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

export const STYLE_PRESETS = [
  { value: "modern", label: "現代", description: "柔和陰影、無框卡片、圓角" },
  { value: "classic", label: "經典", description: "Ant Design 預設外觀" },
  { value: "dark", label: "深色", description: "深色背景，適合監控畫面" },
];

const SHADOW = "0 1px 2px rgba(15, 23, 42, 0.04), 0 2px 10px rgba(15, 23, 42, 0.05)";
// Fixed semantic colors (not the theme color: a red brand color must not make info alerts look like errors).
const ALERT_BAR: Record<string, string> = { info: "#3b82f6", success: "#22c55e", warning: "#f59e0b", error: "#ef4444" };

/** Component-level ConfigProvider settings shared by modern and dark (pill tags, alert color bar). */
const softComponents = (primary: string, cardRoot: CSSProperties): ConfigProviderProps => ({
  card: { styles: { root: cardRoot } },
  tag: { variant: "filled", styles: { root: { borderRadius: 999, paddingInline: 9, fontWeight: 500 } } },
  alert: {
    styles: ({ props }: { props: { type?: string } }) => ({
      root: { border: 0, borderInlineStart: `4px solid ${ALERT_BAR[props.type ?? "info"] || ALERT_BAR.info}` },
    }),
  },
});

/** provider = props for <ConfigProvider {...provider}> (theme + component configs). */
export type ShellLook = { style: string; dark: boolean; provider: ConfigProviderProps };

export function buildTheme(shell?: Partial<Shell> | null): ShellLook {
  const primary = shell?.primaryColor || "#1677ff";
  const style = shell?.style || "modern";
  const radius = shell?.borderRadius ?? 6;

  if (style === "classic") {
    return {
      style,
      dark: false,
      provider: { theme: { token: { colorPrimary: primary, borderRadius: radius } } },
    };
  }

  if (style === "dark") {
    return {
      style,
      dark: true,
      provider: {
        theme: {
          algorithm: antdTheme.darkAlgorithm,
          token: {
            colorPrimary: primary,
            borderRadius: Math.max(radius, 8),
            fontFamily: FONT,
            colorBgLayout: "#0b1120",
            colorBgContainer: "#111a2e",
            colorBgElevated: "#16213a",
            colorBorder: "#24314d",
            colorBorderSecondary: "#1c2740",
          },
          components: {
            Layout: { siderBg: "#0f172a", headerBg: "#0f172a", bodyBg: "#0b1120" },
            Card: { headerFontSize: 15 },
            Table: { headerBg: "#0f1729", headerColor: "#94a3b8", headerSplitColor: "transparent", rowHoverBg: "#16213a", cellPaddingBlock: 12 },
            Menu: { itemBorderRadius: 8, itemMarginInline: 10, itemHeight: 40, darkItemBg: "#0f172a", darkItemSelectedBg: primary },
            Statistic: { contentFontSize: 26 },
            Segmented: { trackBg: "#0f1729" },
          },
        },
        ...softComponents(primary, { borderColor: "#1c2740" }),
      },
    };
  }

  // modern (default)
  return {
    style: "modern",
    dark: false,
    provider: {
      theme: {
        token: {
          colorPrimary: primary,
          borderRadius: Math.max(radius, 8),
          fontFamily: FONT,
          colorText: "#1e293b",
          colorTextHeading: "#0f172a",
          colorTextSecondary: "#64748b",
          colorTextTertiary: "#94a3b8",
          colorTextDescription: "#64748b",
          colorBgLayout: "#f3f5f9",
          colorBorder: "#dfe4ec",
          colorBorderSecondary: "#edf0f5",
          controlHeight: 34,
        },
        components: {
          Layout: { siderBg: "#0f172a", headerBg: "#ffffff", bodyBg: "#f3f5f9" },
          Card: { headerFontSize: 15, headerHeight: 52 },
          Table: {
            headerBg: "#f8fafc",
            headerColor: "#64748b",
            headerSplitColor: "transparent",
            headerBorderRadius: 10,
            rowHoverBg: "#f8fafc",
            borderColor: "#edf0f5",
            cellPaddingBlock: 12,
            cellPaddingBlockSM: 9,
          },
          Menu: {
            itemBorderRadius: 8,
            itemMarginInline: 10,
            itemHeight: 40,
            itemSelectedBg: tint(primary, 0.1),
            darkItemBg: "#0f172a",
            darkItemSelectedBg: primary,
            darkItemColor: "rgba(226, 232, 240, 0.72)",
          },
          Button: { fontWeight: 500, primaryShadow: `0 2px 6px ${alpha(primary, 0.28)}` },
          Statistic: { contentFontSize: 26 },
          Segmented: { trackBg: "#eef1f6" },
          Alert: { withDescriptionPadding: "14px 18px" },
        },
      },
      ...softComponents(primary, { borderColor: "transparent", boxShadow: SHADOW }),
    },
  };
}
