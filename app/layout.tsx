import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { TaskProvider } from "@/components/task-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "掃除管理",
  description: "前回の掃除日と周期から清潔度を計算する、個人用の掃除タスク",
  applicationName: "掃除管理",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "掃除管理",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#eef3f1",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className={`${geistSans.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#eef3f1] font-sans text-slate-900">
        <TaskProvider>{children}</TaskProvider>
      </body>
    </html>
  );
}
