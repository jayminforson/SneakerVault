"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import ProductCard, { ProductCardData } from "@/components/product-card";
import QuickAdd, { QuickAddSeed } from "@/components/quick-add";
import Pagination from "@/components/pagination";
import { brandLabel, brandPath } from "@/lib/seo";

export interface CatalogPage {
  items: ProductCardData[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// The product listing used by /shop and /brands/<brand>. The server renders
// it with the page of products already loaded (so the products are in the
// HTML search engines read); filters and pages just change the URL and the
// server sends back the new results.
export default function ShopCatalog({
  data,
  brands,
  basePath,
  brand,
  page,
  sort,
  q,
}: {
  data: CatalogPage | null;
  brands: { brand: string; count: number }[];
  /** "/shop" or "/brands/<slug>" */
  basePath: string;
  /** Current brand, or "" for all brands. */
  brand: string;
  page: number;
  sort: string;
  q: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const gridTop = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState(q);
  const [quickAdd, setQuickAdd] = useState<QuickAddSeed | null>(null);

  const hrefWith = (next: Record<string, string | number | null>, path = basePath) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (sort !== "popular") params.set("sort", sort);
    if (page > 1) params.set("page", String(page));
    for (const [key, value] of Object.entries(next)) {
      if (value === null || value === "" || (key === "page" && value === 1) || (key === "sort" && value === "popular")) params.delete(key);
      else params.set(key, String(value));
    }
    const qs = params.toString();
    return qs ? `${path}?${qs}` : path;
  };
  const go = (href: string) => startTransition(() => router.push(href, { scroll: false }));
  const pathForBrand = (b: string) => (b ? brandPath(b) : "/shop");

  // Keep the box in sync when the URL changes from elsewhere (back button).
  const [syncedQ, setSyncedQ] = useState(q);
  if (syncedQ !== q) { setSyncedQ(q); setSearch(q); }

  // Debounce typing into the URL; any new search starts from page 1.
  useEffect(() => {
    if (search.trim() === q) return;
    const t = setTimeout(() => go(hrefWith({ q: search.trim() || null, page: null })), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const totalPages = data?.totalPages ?? 1;
  const firstShown = data && data.total > 0 ? (data.page - 1) * data.pageSize + 1 : 0;
  const lastShown = data ? Math.min(data.page * data.pageSize, data.total) : 0;

  return (
    <>
      {/* Filters */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-4 animate-fade-in" style={{ animationDelay: "0.1s" }}>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            <input
              type="search"
              placeholder={brand ? `Search ${brandLabel(brand)} sneakers...` : "Search sneakers..."}
              aria-label="Search sneakers"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full border border-gray-200 rounded-xl pl-9 pr-3 py-2.5 text-sm focus:ring-2 focus:ring-black focus:border-transparent transition-shadow"
            />
          </div>
          <select
            aria-label="Brand"
            value={brand}
            onChange={(e) => go(hrefWith({ page: null }, pathForBrand(e.target.value)))}
            className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white cursor-pointer"
          >
            <option value="">All brands</option>
            {brand && !brands.some((b) => b.brand === brand) && <option value={brand}>{brandLabel(brand)}</option>}
            {brands.map((b) => (
              <option key={b.brand} value={b.brand}>{brandLabel(b.brand)} ({b.count})</option>
            ))}
          </select>
          <select
            aria-label="Sort"
            value={sort}
            onChange={(e) => go(hrefWith({ sort: e.target.value, page: null }))}
            className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white cursor-pointer"
          >
            <option value="popular">Popular</option>
            <option value="newest">Newest</option>
            <option value="price-low">Price: Low</option>
            <option value="price-high">Price: High</option>
          </select>
        </div>

        {/* Brand chips: real links, so search engines can follow them to each brand page */}
        {brands.length > 0 && (
          <nav aria-label="Brands" className="mt-3 -mx-4 px-4 sm:mx-0 sm:px-0 flex gap-2 overflow-x-auto no-scrollbar">
            {[{ brand: "", count: 0 }, ...brands].map((b) => {
              const active = b.brand === brand;
              return (
                <Link
                  key={b.brand || "all"}
                  href={pathForBrand(b.brand)}
                  scroll={false}
                  aria-current={active ? "page" : undefined}
                  className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active ? "bg-black text-white border-black" : "border-gray-200 text-gray-600 hover:border-gray-400"
                  }`}
                >
                  {b.brand ? brandLabel(b.brand) : "All"}
                </Link>
              );
            })}
          </nav>
        )}
      </div>

      <div ref={gridTop} className="max-w-6xl mx-auto px-4 sm:px-6 pb-12 scroll-mt-20">
        <p className="text-xs text-gray-400 mb-4 h-4">
          {data && (data.total > 0 ? `Showing ${firstShown}–${lastShown} of ${data.total}` : "0 results")}
        </p>

        {!data ? (
          <div className="text-center py-20">
            <div className="text-4xl mb-4">😕</div>
            <p className="text-gray-500 text-sm">We couldn&apos;t load the catalogue.</p>
            <button onClick={() => startTransition(() => router.refresh())} className="mt-3 text-xs text-black underline hover:no-underline">
              Try again
            </button>
          </div>
        ) : data.items.length === 0 ? (
          <div className="text-center py-20">
            <div className="text-4xl mb-4">👟</div>
            <p className="text-gray-400 text-sm">{data.total > 0 ? "This page is empty." : "No sneakers found."}</p>
            <Link
              href={data.total > 0 ? hrefWith({ page: null }) : "/shop"}
              onClick={() => setSearch("")}
              className="mt-3 inline-block text-xs text-black underline hover:no-underline"
            >
              {data.total > 0 ? "Back to page 1" : "Clear filters"}
            </Link>
          </div>
        ) : (
          <div
            key={`${basePath}-${page}-${sort}-${q}`}
            className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5 stagger-children transition-opacity ${pending ? "opacity-50" : ""}`}
          >
            {data.items.map((s, i) => (
              <ProductCard
                key={s.id}
                sneaker={s}
                priority={i < 4}
                onQuickAdd={() => setQuickAdd({ id: s.id, name: s.name, brand: s.brand, price: s.price, heroImage: s.heroImage })}
              />
            ))}
          </div>
        )}

        {data && totalPages > 1 && (
          <Pagination
            page={Math.min(page, totalPages)}
            totalPages={totalPages}
            hrefFor={(p) => hrefWith({ page: p })}
            onNavigate={() => gridTop.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
          />
        )}

        <p className="mt-10 text-center text-xs text-gray-400">
          Looking for deals? <Link href="/#deals" className="underline hover:text-gray-900">See this week&apos;s promos</Link>
        </p>
      </div>

      {quickAdd && <QuickAdd key={quickAdd.id} seed={quickAdd} onClose={() => setQuickAdd(null)} />}
    </>
  );
}
