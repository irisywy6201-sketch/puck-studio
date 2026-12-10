"use client";

import { App as AntApp, ConfigProvider } from "antd";
import zhTW from "antd/locale/zh_TW";

/** Studio-wide antd setup (the prototypes themselves get their own theme in puck/renderers RootLayout). */
export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ConfigProvider locale={zhTW}>
      <AntApp>{children}</AntApp>
    </ConfigProvider>
  );
}
