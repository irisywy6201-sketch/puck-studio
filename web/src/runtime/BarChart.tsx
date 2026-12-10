"use client";
// Simple bar chart (@ant-design/plots, loaded on demand). Shared by the studio and exported code.
import { Flex, Skeleton, Typography, theme } from "antd";
import { Suspense, lazy } from "react";

const Column = lazy(() => import("@ant-design/plots").then((m) => ({ default: m.Column })));

export type BarChartProps = {
  title?: string;
  data: { label: string; value: number }[];
  color?: string;
  height?: number;
  dark?: boolean;
};

export default function BarChart({ title, data, color, height = 180, dark }: BarChartProps) {
  const { token } = theme.useToken();
  return (
    <Flex vertical gap={8}>
      {title && <Typography.Text strong>{title}</Typography.Text>}
      <Suspense fallback={<Skeleton.Node active style={{ width: "100%", height }} />}>
        <Column
          data={data}
          xField="label"
          yField="value"
          height={height}
          autoFit
          theme={dark ? "classicDark" : "classic"}
          style={{ fill: color || token.colorPrimary, maxWidth: 44, radiusTopLeft: 6, radiusTopRight: 6 }}
          label={{ text: "value", position: "top", textBaseline: "bottom", dy: -4, fill: dark ? "#94a3b8" : "#64748b", fontSize: 12 }}
          axis={{ x: { title: false }, y: { title: false } }}
          tooltip={false}
        />
      </Suspense>
    </Flex>
  );
}
