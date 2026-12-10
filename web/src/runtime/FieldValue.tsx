"use client";
// One value of a data-model field, displayed by its type (status → colored tag, money → thousands
// separators, user → name). Used by detail lists; shared by the studio and exported code.
import { Progress, Tag } from "antd";
import { cellNumber, formatNumberCell, statusColorOf } from "./table-utils";

export default function FieldValue({ type, value, status }: { type: string; value: unknown; status?: Record<string, string> }) {
  const s = String(value ?? "");
  if (!s) return <span>—</span>;
  switch (type) {
    case "status":
      return <Tag color={statusColorOf(s, status)} style={{ marginInlineEnd: 0 }}>{s}</Tag>;
    case "number":
    case "money":
    case "percent":
      return <span>{formatNumberCell(s)}</span>;
    case "progress": {
      const n = cellNumber(s);
      return Number.isNaN(n) ? <span>{s}</span> : <Progress percent={n} size="small" style={{ maxWidth: 200, margin: 0 }} />;
    }
    case "user":
    case "twoline":
      return <span>{s.split("|")[0].trim()}</span>;
    default:
      return <span>{s}</span>;
  }
}
