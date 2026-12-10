"use client";
// Page title row: breadcrumb, back arrow, title / subtitle and action buttons on the right.
import { Breadcrumb, Button, Typography } from "antd";
import { ArrowLeftOutlined } from "@ant-design/icons";
import type { CSSProperties, ReactNode } from "react";

export type PageHeaderProps = {
  breadcrumb?: string[];
  title: ReactNode;
  subtitle?: ReactNode;
  onBack?: () => void;
  /** buttons etc. on the right */
  actions?: ReactNode;
};

/** Style of the actions container (the studio renders a drop zone with it). */
export const PAGE_HEADER_ACTIONS_STYLE: CSSProperties = { display: "flex", gap: 8, flexWrap: "wrap", minWidth: 120, width: "auto", marginLeft: "auto" };

export default function PageHeader({ breadcrumb = [], title, subtitle, onBack, actions }: PageHeaderProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {breadcrumb.length > 0 && <Breadcrumb items={breadcrumb.map((t) => ({ title: t }))} />}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {onBack && <Button type="text" icon={<ArrowLeftOutlined />} onClick={onBack} aria-label="返回" />}
          <div>
            <Typography.Title level={3} style={{ margin: 0 }}>{title}</Typography.Title>
            {subtitle && <Typography.Text type="secondary">{subtitle}</Typography.Text>}
          </div>
        </div>
        {actions}
      </div>
    </div>
  );
}
