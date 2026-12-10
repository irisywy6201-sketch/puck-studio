// Spec notes ("規格註記"): any component (and the page itself) can carry a note for engineers —
// business rules, where the data comes from, who may see a button. They are numbered in page order
// and shown as numbered pins in the preview, as TODO comments in exported code and in SPEC.md.

import { components, slotFieldsOf } from "./catalog.ts";

export type SpecNote = { n: number; id: string; type: string; label: string; note: string };

/** Short human name of a component instance: catalog label + its most telling text. */
export function describeComponent(type: string, props: Record<string, any> = {}): string {
  const label = (components as any)[type]?.label || type;
  const text = [props.title, props.text, props.label, props.tabs?.split?.("\n")[0], props.description].find(
    (v) => typeof v === "string" && v.trim(),
  );
  return text ? `${label}「${String(text).trim().slice(0, 24)}」` : label;
}

/** Slot (child list) prop names of a component type. */
export const slotsOf = (type: string): string[] => slotFieldsOf(type);

/** Visits every component of a page in reading order (depth first, slots in field order). */
export function walk(content: any[] | undefined, visit: (item: any, parent: any | null) => void, parent: any = null) {
  for (const item of Array.isArray(content) ? content : []) {
    if (!item || typeof item !== "object") continue;
    visit(item, parent);
    for (const slot of slotsOf(item.type)) walk(item.props?.[slot], visit, item);
  }
}

/** Numbered notes of a page, plus the page-level note. */
export function collectNotes(data: any): { page: string; notes: SpecNote[] } {
  const notes: SpecNote[] = [];
  walk(data?.content, (item) => {
    const note = String(item.props?.specNote || "").trim();
    if (note) notes.push({ n: notes.length + 1, id: item.props.id, type: item.type, label: describeComponent(item.type, item.props), note });
  });
  return { page: String(data?.root?.props?.specNote || "").trim(), notes };
}

/** id → number, for the pins. */
export const noteNumbers = (notes: SpecNote[]) => Object.fromEntries(notes.map((n) => [n.id, n.n]));
