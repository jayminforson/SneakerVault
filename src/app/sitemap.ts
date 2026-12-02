import type { MetadataRoute } from "next";
import { getSneakerBrands, getSneakers } from "@/lib/db";
import { SITE_URL, brandPath, productPath } from "@/lib/seo";

// Rebuilt at most hourly so new products and brands appear without a deploy.
export const revalidate = 3600;

const contentPages = [
  { path: "/about", priority: 0.6 },
  { path: "/contact", priority: 0.6 },
  { path: "/faqs", priority: 0.5 },
  { path: "/feedback", priority: 0.4 },
  { path: "/delivery-returns", priority: 0.5 },
  { path: "/terms", priority: 0.3 },
  { path: "/privacy", priority: 0.3 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/shop`, changeFrequency: "daily", priority: 0.9 },
    ...contentPages.map((page) => ({
      url: `${SITE_URL}${page.path}`,
      changeFrequency: "monthly" as const,
      priority: page.priority,
    })),
  ];

  // A catalogue failure must never take the sitemap down with it.
  try {
    const [brands, sneakers] = await Promise.all([getSneakerBrands(), getSneakers()]);
    for (const b of brands) {
      pages.push({ url: `${SITE_URL}${brandPath(b.brand)}`, changeFrequency: "weekly", priority: 0.8 });
    }
    for (const sneaker of sneakers) {
      pages.push({
        url: `${SITE_URL}${productPath(sneaker.id)}`,
        changeFrequency: "weekly",
        priority: 0.7,
        images: [sneaker.heroImage],
      });
    }
  } catch (error) {
    console.error("Sitemap could not read the catalogue:", error);
  }

  return pages;
}
