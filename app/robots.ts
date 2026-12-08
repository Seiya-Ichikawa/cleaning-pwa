import type { MetadataRoute } from "next";

/** WIP のあいだは検索対象にしない。索引へ載せるときはこの拒否を外す。 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      disallow: "/",
    },
  };
}
