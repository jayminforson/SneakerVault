import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Private or transactional pages with nothing for search results.
      disallow: ["/admin", "/api/", "/cart", "/checkout"],
    },
    sitemap: "https://www.sneakervault.live/sitemap.xml",
  };
}
