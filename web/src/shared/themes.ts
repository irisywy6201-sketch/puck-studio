// Fixed company theme presets. A project picks one (shell.themePreset); the preset fills in the
// project's look: visual style, primary color, corner radius and sidebar color.
//
// Rule (same in the editor and in api/app/store.py): shell.themePreset is set only while all four
// values still equal the preset's. Changing any of them by hand turns the project into "custom" ("").
//
// To add or change a preset, edit this list; `npm run gen:spec` copies it to spec/catalog.json for
// the backend and MCP. Existing projects keep their stored values (a changed preset is not pushed
// into projects that already use it — they become "custom" until someone picks the preset again).

export type ThemeValues = {
  style: "modern" | "classic" | "dark";
  primaryColor: string;
  borderRadius: number;
  siderTheme: "light" | "dark";
};

export type ThemePreset = ThemeValues & { id: string; label: string; description: string };

export const THEME_PRESETS: ThemePreset[] = [
  { id: "standard", label: "標準藍", description: "預設。現代風格、深色側邊選單，一般內部系統", style: "modern", primaryColor: "#1677ff", borderRadius: 6, siderTheme: "dark" },
  { id: "navy", label: "企業深藍", description: "深藍主色、深色選單，穩重的管理後台", style: "modern", primaryColor: "#1d39c4", borderRadius: 4, siderTheme: "dark" },
  { id: "teal", label: "製造青綠", description: "青綠主色、淺色選單、較圓，適合現場 / 生產系統", style: "modern", primaryColor: "#08979c", borderRadius: 10, siderTheme: "light" },
  { id: "classic", label: "經典 Ant Design", description: "antd 原生外觀，有框線、較方正", style: "classic", primaryColor: "#1677ff", borderRadius: 4, siderTheme: "light" },
  { id: "monitor", label: "戰情室深色", description: "全深色，適合大螢幕監控 / 儀表板", style: "dark", primaryColor: "#3b82f6", borderRadius: 8, siderTheme: "dark" },
];

export const DEFAULT_THEME_PRESET = "standard";

export const THEME_KEYS = ["style", "primaryColor", "borderRadius", "siderTheme"] as const;

export const findThemePreset = (id?: string | null) => THEME_PRESETS.find((p) => p.id === id);

/** The preset whose values all match, given the preset id the shell claims ("" = custom). */
export function matchThemePreset(shell: Partial<ThemeValues> & { themePreset?: string }): string {
  const p = findThemePreset(shell.themePreset);
  if (!p) return "";
  return THEME_KEYS.every((k) => String(shell[k]).toLowerCase() === String(p[k]).toLowerCase()) ? p.id : "";
}

/** Shell patch that applies a preset. */
export function themePresetPatch(id: string): (ThemeValues & { themePreset: string }) | null {
  const p = findThemePreset(id);
  if (!p) return null;
  return { themePreset: p.id, style: p.style, primaryColor: p.primaryColor, borderRadius: p.borderRadius, siderTheme: p.siderTheme };
}
