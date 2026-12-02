import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import SiteNav from "@/components/site-nav";
import ShopCatalog from "@/components/shop-catalog";
import JsonLd from "@/components/json-ld";
import { getSneakerBrands } from "@/lib/db";
import { CURRENCY_SYMBOL, DELIVERY_FEE } from "@/lib/config";
import { brandLabel, brandPath, brandSlug, breadcrumbJsonLd } from "@/lib/seo";
import { loadListing, readListingParams, type ListingSearchParams } from "@/lib/catalog";

type Props = { params: Promise<{ slug: string }>; searchParams: ListingSearchParams };

// A line about each major brand so its page has something to say beyond the
// product grid. Brands without an entry get a general sentence.
const BRAND_INTROS: Record<string, string> = {
  nike: "From Air Force 1s and Dunks to Air Max runners, shop Nike sneakers for everyday wear and statement fits.",
  "air-jordan": "Retro Jordan 1s, 4s and more: shop Air Jordan sneakers, from classic colourways to the latest collaborations.",
  "new-balance": "Shop New Balance sneakers, from the 1906R and 2002R to the 550, built for comfort with a retro running look.",
  adidas: "Shop adidas sneakers, from the Samba and Gazelle to collaborations, classic terrace style for every day.",
  asics: "Shop ASICS sneakers like the GEL-Kayano 14 and GEL-NYC, Y2K running silhouettes with GEL cushioning.",
  saucony: "Shop Saucony sneakers, retro running shapes with modern comfort.",
  puma: "Shop PUMA sneakers, from terrace classics to statement collaborations.",
};

const findBrand = cache(async (slug: string) => {
  const brands = await getSneakerBrands();
  return brands.find((b) => brandSlug(b.brand) === slug) ?? null;
});

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const found = await findBrand(slug).catch(() => null);
  if (!found) return { title: "Brand not found", robots: { index: false } };
  const { page, sort, q } = await readListingParams(searchParams);
  const label = brandLabel(found.brand);
  const path = brandPath(found.brand);
  return {
    title: page > 1 ? `${label} Sneakers – Page ${page}` : `${label} Sneakers in Ghana`,
    description:
      `Shop ${found.count} ${label} sneakers at SneakerVault. ` +
      `Flat ${CURRENCY_SYMBOL} ${DELIVERY_FEE} delivery anywhere in Ghana, dispatched within 24 hours. Secure card payment.`,
    alternates: { canonical: page > 1 ? `${path}?page=${page}` : path },
    robots: q || sort !== "popular" ? { index: false, follow: true } : undefined,
    openGraph: { title: `${label} Sneakers | SneakerVault`, url: path },
  };
}

export default async function BrandPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const found = await findBrand(slug);
  if (!found) notFound();

  const listing = await readListingParams(searchParams);
  const { data, brands } = await loadListing(listing, found.brand);
  const label = brandLabel(found.brand);
  const path = brandPath(found.brand);

  return (
    <div className="min-h-screen">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Shop", path: "/shop" },
          { name: label, path },
        ])}
      />
      <SiteNav />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 sm:pt-12 pb-6 animate-fade-in">
        <nav aria-label="Breadcrumb" className="text-xs text-gray-400">
          <Link href="/" className="hover:text-gray-900">Home</Link> <span aria-hidden="true">/</span>{" "}
          <Link href="/shop" className="hover:text-gray-900">Shop</Link> <span aria-hidden="true">/</span>{" "}
          <span className="text-gray-600" aria-current="page">{label}</span>
        </nav>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight mt-2">{label} sneakers</h1>
        <p className="text-gray-500 mt-2 text-sm sm:text-base max-w-2xl">
          {BRAND_INTROS[slug] ?? `Shop ${label} sneakers at SneakerVault.`}{" "}
          {found.count} {found.count === 1 ? "style" : "styles"} to choose from, delivered anywhere in Ghana for a flat {CURRENCY_SYMBOL} {DELIVERY_FEE}.
        </p>
      </div>
      <ShopCatalog data={data} brands={brands} basePath={path} brand={found.brand} page={listing.page} sort={listing.sort} q={listing.q} />
    </div>
  );
}
