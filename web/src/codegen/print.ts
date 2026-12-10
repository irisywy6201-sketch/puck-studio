// Small printers for generated TypeScript / JSX source. Deterministic: the same input always gives
// the same text, so regenerating only changes what changed in the prototype.

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** A JS literal: strings / numbers / booleans / arrays / plain objects. undefined members are dropped. */
export function lit(v: unknown, indent = ""): string {
  if (v === undefined) return "undefined";
  if (v === null) return "null";
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "0";
  if (typeof v === "boolean") return String(v);
  if (v instanceof Raw) return v.code;
  if (Array.isArray(v)) {
    const parts = v.map((x) => lit(x, indent + "  "));
    const flat = `[${parts.join(", ")}]`;
    if (flat.length <= 100 && !flat.includes("\n")) return flat;
    return `[\n${parts.map((p) => `${indent}  ${p},`).join("\n")}\n${indent}]`;
  }
  if (typeof v === "object") {
    const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
    if (!entries.length) return "{}";
    const parts = entries.map(([k, x]) => `${IDENT.test(k) ? k : JSON.stringify(k)}: ${lit(x, indent + "  ")}`);
    const flat = `{ ${parts.join(", ")} }`;
    if (flat.length <= 100 && !flat.includes("\n")) return flat;
    return `{\n${parts.map((p) => `${indent}  ${p},`).join("\n")}\n${indent}}`;
  }
  return JSON.stringify(String(v));
}

/** Code that `lit` prints as-is (JSX, function, identifier). */
export class Raw {
  code: string;
  constructor(code: string) {
    this.code = code;
  }
}
export const raw = (code: string) => new Raw(code);

/** JSX attribute: name="text", name={expr}, name (true). Skips undefined / "" / false unless keepFalse. */
export function attr(name: string, v: unknown, { keepFalse = false, keepEmpty = false } = {}): string {
  if (v === undefined || v === null) return "";
  if (v === "" && !keepEmpty) return "";
  if (v === false && !keepFalse) return "";
  if (v === true) return ` ${name}`;
  if (typeof v === "string" && !/["\n\\&{}<>]/.test(v)) return ` ${name}="${v}"`;
  return ` ${name}={${lit(v)}}`;
}

/** Text as a JSX child: plain when safe, {"..."} otherwise. */
export function text(s: unknown): string {
  const t = String(s ?? "");
  if (!t) return "";
  if (/^[^{}<>&\n"'`\\]*$/.test(t) && t.trim() === t) return t;
  return `{${JSON.stringify(t)}}`;
}

/** Indents every line of a block. */
export const indent = (code: string, by = "  ") =>
  code
    .split("\n")
    .map((l) => (l ? by + l : l))
    .join("\n");

/** <Tag attrs>children</Tag>, or self-closing when there are no children. */
export function el(tag: string, attrs: string, children?: string | string[]): string {
  const kids = (Array.isArray(children) ? children : [children]).filter((c): c is string => c !== undefined && c !== "");
  if (!kids.length) return `<${tag}${attrs} />`;
  const single = kids.length === 1 && !kids[0].includes("\n");
  if (single && `<${tag}${attrs}>${kids[0]}</${tag}>`.length <= 110) return `<${tag}${attrs}>${kids[0]}</${tag}>`;
  return `<${tag}${attrs}>\n${kids.map((k) => indent(k)).join("\n")}\n</${tag}>`;
}

/** JSX comment block. */
export function jsxComment(lines: string[]): string {
  const safe = lines.flatMap((l) => l.split("\n")).map((l) => l.replace(/\*\//g, "* /"));
  return safe.length === 1 ? `{/* ${safe[0]} */}` : `{/*\n${safe.map((l) => `  ${l}`).join("\n")}\n*/}`;
}

/** "Order Detail" / "order-detail" → "OrderDetail" */
export const pascal = (s: string) => {
  const p =
    s
      .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
      .join("") || "Page";
  return /^[0-9]/.test(p) ? `P${p}` : p;
};

/** "OrderDetail" → "orderDetail" */
export const camel = (s: string) => {
  const p = pascal(s);
  return p[0].toLowerCase() + p.slice(1);
};

/** URL path segment from a name: ASCII words → kebab-case; "" when there are none. */
export const slug = (s: string) =>
  String(s || "")
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
