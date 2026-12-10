"use client";
// The project's app frame: sidebar or top menu with logo + app name, and a compact top bar with a
// ☰ menu on narrow screens (CSS in prototype.css). Shared by the studio and exported code.
import { Avatar, Button, Dropdown, Flex, Layout, Menu, Typography, theme } from "antd";
import { MenuOutlined } from "@ant-design/icons";
import type { ReactNode } from "react";

export type ShellMenuItem = { key: string; label: string; icon?: ReactNode };

export type AppShellProps = {
  layout: "side" | "top";
  appName: string;
  logo?: ReactNode;
  primaryColor?: string;
  /** dark sidebar / top bar */
  dark?: boolean;
  /** classic (antd default) style: slightly narrower sidebar */
  classic?: boolean;
  menu: ShellMenuItem[];
  selectedKeys: string[];
  onMenuClick: (key: string) => void;
  children: ReactNode;
};

/** Page background from the antd theme + the "shell" CSS container used by the responsive rules. */
export function ShellFrame({ children }: { children: ReactNode }) {
  const { token } = theme.useToken();
  return <div className="proto-shell" style={{ background: token.colorBgLayout, minHeight: "100%" }}>{children}</div>;
}

export default function AppShell({ layout, appName, logo, primaryColor, dark, classic, menu, selectedKeys, onMenuClick, children }: AppShellProps) {
  const menuTheme = dark ? "dark" : "light";
  const onMenu = ({ key }: { key: string }) => onMenuClick(key);
  const logoRow = (
    <Flex align="center" gap={10} style={{ height: 64, padding: "0 20px", whiteSpace: "nowrap", overflow: "hidden" }}>
      <Avatar shape="square" size={32} icon={logo} style={{ background: primaryColor || "#1677ff", flex: "none" }} />
      <Typography.Text strong style={{ fontSize: 16, color: dark ? "#fff" : undefined }}>{appName}</Typography.Text>
    </Flex>
  );
  const barStyle = { display: "flex", alignItems: "center", gap: 16, padding: "0 8px", height: 56, lineHeight: "56px", background: dark ? undefined : "#fff" };
  const current = menu.find((m) => selectedKeys.includes(m.key));
  const mobileBar = (
    <Layout.Header className="studio-mobilebar" style={{ ...barStyle, justifyContent: "space-between" }}>
      {logoRow}
      <Dropdown trigger={["click"]} menu={{ items: menu, selectable: true, selectedKeys, onClick: onMenu }}>
        <Button type="text" style={{ color: dark ? "#fff" : undefined }} icon={<MenuOutlined />}>
          {current?.label}
        </Button>
      </Dropdown>
    </Layout.Header>
  );

  if (layout === "top")
    return (
      <Layout className="studio-shell-layout">
        <div className="studio-topnav">
          <Layout.Header style={barStyle}>
            {logoRow}
            <Menu mode="horizontal" theme={menuTheme} selectedKeys={selectedKeys} items={menu} onClick={onMenu} style={{ flex: 1, minWidth: 0, borderBottom: 0 }} />
          </Layout.Header>
        </div>
        {mobileBar}
        <Layout.Content>{children}</Layout.Content>
      </Layout>
    );
  return (
    <Layout className="studio-shell-layout">
      <Layout.Sider className="studio-sider" theme={menuTheme} width={classic ? 216 : 232}>
        {logoRow}
        <Menu mode="inline" theme={menuTheme} selectedKeys={selectedKeys} items={menu} onClick={onMenu} style={{ borderInlineEnd: 0 }} />
      </Layout.Sider>
      <Layout>
        {mobileBar}
        <Layout.Content>{children}</Layout.Content>
      </Layout>
    </Layout>
  );
}
