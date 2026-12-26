import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { TaskProvider } from "@/components/task-provider";
import { TutorialProvider } from "@/components/tutorial-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const title = "掃除管理";
const description = "前回の掃除日と周期から清潔度を計算する、掃除タスクの管理";

export const metadata: Metadata = {
  metadataBase: new URL("https://cleaning-pwa-nine.vercel.app"),
  title,
  description,
  applicationName: title,
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title,
  },
  formatDetection: { telephone: false },
  openGraph: {
    title,
    description,
    url: "/",
    siteName: title,
    locale: "ja_JP",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: title,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/og-image.png"],
  },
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
      <body className="min-h-full font-sans text-slate-900">
        <TaskProvider>
          <TutorialProvider>{children}</TutorialProvider>
        </TaskProvider>
      </body>
    </html>
  );
}
