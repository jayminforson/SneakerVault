import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getSneakerById, getSneakerPage } from "@/lib/db";
import ProductView from "@/components/product-view";
import ProductCard from "@/components/product-card";
import JsonLd from "@/components/json-ld";
import { CURRENCY_SYMBOL, DELIVERY_FEE } from "@/lib/config";
import {
  brandLabel, brandPath, breadcrumbJsonLd, cleanName, productJsonLd, productPath,
} from "@/lib/seo";

// Built on first request and refreshed at most every five minutes, so price
// and stock changes reach search engines without rebuilding the site.
export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ id: string }> };

// One database read shared by generateMetadata and the page.
const loadSneaker = cache(async (id: string) => getSneakerById(decodeURIComponent(id)));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const s = await loadSneaker(id);
  if (!s) return { title: "Sneaker not found", robots: { index: false } };

  const name = cleanName(s.name);
  const brand = brandLabel(s.brand);
  const price = `${CURRENCY_SYMBOL} ${s.price.toFixed(0)}`;
  const title = `${name} – ${price}`;
  const description =
    `Buy the ${name} by ${brand} for ${price} at SneakerVault. ` +
    `Delivered anywhere in Ghana for a flat ${CURRENCY_SYMBOL} ${DELIVERY_FEE}, dispatched within 24 hours. Secure card payment.`;
  const image = s.heroImage;

  return {
    title,
    description,
    alternates: { canonical: productPath(s.id) },
    openGraph: {
      type: "website",
      url: productPath(s.id),
      title: `${name} | SneakerVault`,
      description,
      images: [{ url: image, alt: name }],
    },
    twitter: { card: "summary_large_image", title: `${name} | SneakerVault`, description, images: [image] },
  };
}

export default async function SneakerPage({ params }: Props) {
  const { id } = await params;
  const sneaker = await loadSneaker(id);
  if (!sneaker) notFound();

  // A few more pairs from the same brand: good for shoppers, and internal
  // links help search engines find the rest of the catalogue.
  const related = (await getSneakerPage({ page: 1, pageSize: 5, brand: sneaker.brand, sort: "popular" }).catch(() => null))
    ?.items.filter((s) => s.id !== sneaker.id).slice(0, 4) ?? [];
  const brand = brandLabel(sneaker.brand);

  return (
    <>
      <JsonLd data={productJsonLd(sneaker)} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Shop", path: "/shop" },
          { name: brand, path: brandPath(sneaker.brand) },
          { name: cleanName(sneaker.name), path: productPath(sneaker.id) },
        ])}
      />
      <ProductView sneaker={sneaker} />

      {related.length > 0 && (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16" aria-labelledby="related-heading">
          <div className="flex items-end justify-between gap-4 mb-5 border-t border-gray-100 pt-10">
            <h2 id="related-heading" className="text-lg sm:text-xl font-bold tracking-tight">More from {brand}</h2>
            <Link href={brandPath(sneaker.brand)} className="text-sm font-semibold underline underline-offset-4 hover:no-underline">
              All {brand} sneakers
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-5">
            {related.map((s) => <ProductCard key={s.id} sneaker={s} />)}
          </div>
        </section>
      )}
    </>
  );
}
