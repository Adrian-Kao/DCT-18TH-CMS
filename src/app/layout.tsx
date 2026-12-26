import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: { default: "DCT 18TH CMS｜內容管理", template: "%s · DCT CMS" },
  description: "作品內容管理後臺與前端串接 API。",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-Hant">
      <body>{children}</body>
    </html>
  );
}
