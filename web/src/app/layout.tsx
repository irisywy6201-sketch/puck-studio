import type { Metadata } from "next";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import "@puckeditor/core/puck.css";
import "../runtime/prototype.css";
import "./globals.css";
import Providers from "./providers";

export const metadata: Metadata = { title: "Puck Studio" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant">
      <body>
        <AntdRegistry>
          <Providers>{children}</Providers>
        </AntdRegistry>
      </body>
    </html>
  );
}
