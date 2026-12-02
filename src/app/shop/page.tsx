import type { Metadata } from "next";
import SiteNav from "@/components/site-nav";
import ShopCatalog from "@/components/shop-catalog";
import JsonLd from "@/components/json-ld";
import { CURRENCY_SYMBOL, DELIVERY_FEE, paymentMethodsSentence } from "@/lib/config";
import { breadcrumbJsonLd } from "@/lib/seo";
import { loadListing, readListingParams, type ListingSearchParams } from "@/lib/catalog";

type Props = { searchParams: ListingSearchParams };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { page, sort, q } = await readListingParams(searchParams);
  const title = page > 1 ? `Shop All Sneakers – Page ${page}` : "Shop All Sneakers in Ghana";
  return {
    title,
    description:
      `Browse every pair at SneakerVault: Jordans, Nike, New Balance, ASICS, adidas and more. ` +
      `Flat ${CURRENCY_SYMBOL} ${DELIVERY_FEE} delivery anywhere in Ghana, dispatched within 24 hours.`,
    alternates: { canonical: page > 1 ? `/shop?page=${page}` : "/shop" },
    // Search results and re-sorted views are thin duplicates of the main
    // listing: let crawlers follow their links but keep them out of the index.
    robots: q || sort !== "popular" ? { index: false, follow: true } : undefined,
  };
}

export default async function ShopPage({ searchParams }: Props) {
  const params = await readListingParams(searchParams);
  const { data, brands } = await loadListing(params);

  return (
    <div className="min-h-screen">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Shop", path: "/shop" }])} />
      <SiteNav />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 sm:pt-12 pb-6 animate-fade-in">
        <p className="text-xs uppercase tracking-widest font-semibold text-gray-400">The Vault</p>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight mt-1">Shop all sneakers</h1>
        <p className="text-gray-500 mt-2 text-sm sm:text-base">
          {data && data.total > 0 ? `${data.total} pairs` : "Sneakers"} delivered anywhere in Ghana for a flat {CURRENCY_SYMBOL} {DELIVERY_FEE}.
          Pay securely with {paymentMethodsSentence()}.
        </p>
      </div>
      <ShopCatalog data={data} brands={brands} basePath="/shop" brand="" page={params.page} sort={params.sort} q={params.q} />
    </div>
  );
}
