"use client";
// KPI card (Statistic + icon + trend tag). Shared by the studio and exported code.
import { Avatar, Card, Flex, Statistic, Tag, theme } from "antd";
import { ArrowDownOutlined, ArrowUpOutlined } from "@ant-design/icons";
import type { ReactNode } from "react";
import { alpha } from "./color";

export type StatCardProps = {
  title: ReactNode;
  value: string | number;
  prefix?: ReactNode;
  suffix?: ReactNode;
  icon?: ReactNode;
  /** "up" | "down" shows a trend tag */
  trend?: string;
  /** which direction is good: "up" (default) or "down" (e.g. lead time) */
  trendGood?: string;
  trendText?: ReactNode;
  /** number + icon color; default = theme primary */
  color?: string;
  /** wrap in a Card */
  card?: boolean;
};

export default function StatCard({ title, value, prefix, suffix, icon, trend, trendGood = "up", trendText, color, card }: StatCardProps) {
  const { token } = theme.useToken();
  const accent = color || token.colorPrimary;
  const hasTrend = trend === "up" || trend === "down";
  const body = (
    <Flex vertical gap={8}>
      <Flex justify="space-between" align="flex-start" gap={8}>
        <Statistic title={title} value={value} prefix={prefix || undefined} suffix={suffix || undefined} styles={{ content: { color: color || undefined } }} />
        {icon && <Avatar shape="square" size={40} icon={icon} style={{ color: accent, background: alpha(accent, 0.12), flex: "none" }} />}
      </Flex>
      {hasTrend && (
        <div>
          <Tag color={trend === trendGood ? "success" : "error"} icon={trend === "up" ? <ArrowUpOutlined /> : <ArrowDownOutlined />} style={{ marginInlineEnd: 0 }}>
            {trendText}
          </Tag>
        </div>
      )}
    </Flex>
  );
  return card ? <Card style={{ height: "100%" }}>{body}</Card> : body;
}
