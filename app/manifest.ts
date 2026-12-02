import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "掃除管理",
    short_name: "掃除",
    description: "前回の掃除日と周期から清潔度を計算する、個人用の掃除タスク",
    start_url: "/",
    display: "standalone",
    background_color: "#eef3f1",
    theme_color: "#eef3f1",
    lang: "ja",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
