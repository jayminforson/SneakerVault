"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { CURRENCY_SYMBOL, DELIVERY_FEE, paymentMethodsSentence } from "@/lib/config";
import { convertSize } from "@/lib/size-conversion";
import { brandLabel, brandPath, cleanName } from "@/lib/seo";
import SiteNav from "@/components/site-nav";
import { useCart } from "@/components/cart-context";

interface Color { name: string; hex: string; image: string; }
interface Size { size: string; available: boolean; stock: number; }
export interface ProductViewSneaker {
  id: string; name: string; brand: string; description: string;
  price: number; originalPrice?: number; heroImage: string;
  colors: Color[]; sizes: Size[]; tags: string[]; images?: string[];
}

// The interactive product page. The server renders it with the product
// already in hand, so the name, price, description and photos are in the
// HTML that search engines and link previews read.
export default function ProductView({ sneaker }: { sneaker: ProductViewSneaker }) {
  const router = useRouter();
  const [selColor, setSelColor] = useState(0);
  const [selImg, setSelImg] = useState(0);
  const [selSize, setSelSize] = useState<number | null>(() => {
    const first = sneaker.sizes.findIndex((s) => s.available);
    return first >= 0 ? first : null;
  });
  const [qty, setQty] = useState(1);
  const [sizeScale, setSizeScale] = useState<"US" | "EUR" | "UK" | "CM">("US");
  const [added, setAdded] = useState(false);
  const { add } = useCart();

  const name = cleanName(sneaker.name);
  const brand = brandLabel(sneaker.brand);

  // Imported products carry a real gallery; legacy products only have per-colour
  // shots, so those double as the gallery to keep the old thumbnails working.
  const color = sneaker.colors[selColor] ?? { name: "", hex: "", image: "" };
  const gallery: string[] =
    sneaker.images && sneaker.images.length > 0
      ? sneaker.images
      : sneaker.colors.map((c) => c.image).filter(Boolean);
  const mainImage = gallery[selImg] || color.image || sneaker.heroImage;
  const stock = selSize !== null ? sneaker.sizes[selSize].stock : 0;

  const selectColor = (i: number) => {
    setSelColor(i);
    const idx = sneaker.colors[i]?.image ? gallery.indexOf(sneaker.colors[i].image) : -1;
    if (idx >= 0) setSelImg(idx);
  };

  const getDisplaySize = (s: Size) => {
    const converted = convertSize(s.size, sizeScale);
    return converted ?? s.size.replace(/^(US|UK|EUR|EU|CM)\s*/i, "");
  };

  const handleBuy = () => {
    if (selSize === null) return;
    router.push(`/checkout?id=${sneaker.id}&color=${encodeURIComponent(color.name)}&size=${encodeURIComponent(sneaker.sizes[selSize].size)}&qty=${qty}`);
  };

  const handleAddToCart = () => {
    if (selSize === null || added) return;
    const chosen = sneaker.sizes[selSize];
    add(
      {
        sneakerId: sneaker.id,
        name: sneaker.name,
        brand: sneaker.brand,
        price: sneaker.price,
        image: mainImage,
        size: chosen.size,
        color: color.name || "",
        maxStock: chosen.stock,
      },
      qty
    );
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1600);
  };

  // Visitors arriving from Google have no history to go back to.
  const goBack = () => (window.history.length > 1 ? router.back() : router.push("/shop"));

  const discount = sneaker.originalPrice ? Math.round((1 - sneaker.price / sneaker.originalPrice) * 100) : 0;

  return (
    <div className="min-h-screen">
      <SiteNav>
        <button onClick={goBack} className="text-sm text-gray-400 hover:text-gray-900 transition-colors flex items-center gap-1">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          Back
        </button>
      </SiteNav>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Breadcrumbs */}
        <nav aria-label="Breadcrumb" className="mb-5 text-xs text-gray-400">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li><Link href="/" className="hover:text-gray-900">Home</Link></li>
            <li aria-hidden="true">/</li>
            <li><Link href="/shop" className="hover:text-gray-900">Shop</Link></li>
            <li aria-hidden="true">/</li>
            <li><Link href={brandPath(sneaker.brand)} className="hover:text-gray-900">{brand}</Link></li>
            <li aria-hidden="true">/</li>
            <li className="text-gray-600 truncate max-w-[14rem]" aria-current="page">{name}</li>
          </ol>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
          {/* Image */}
          <div className="animate-fade-in">
            <div className="aspect-square bg-gray-50 rounded-2xl overflow-hidden relative">
              <Image
                key={mainImage}
                src={mainImage}
                alt={`${name} by ${brand}`}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
              {discount > 0 && (
                <div className="absolute top-4 left-4 bg-black text-white text-xs font-semibold px-3 py-1 rounded-full">
                  {discount}% OFF
                </div>
              )}
            </div>
            {/* Gallery thumbnails — real gallery when present, colour shots otherwise */}
            {gallery.length > 1 && (
              <div className="flex gap-2 mt-4 overflow-x-auto pb-1">
                {gallery.map((src, i) => (
                  <button
                    key={`${src}-${i}`}
                    onClick={() => setSelImg(i)}
                    aria-label={`Show photo ${i + 1}`}
                    className={`w-16 h-16 shrink-0 rounded-xl overflow-hidden border-2 transition-all duration-200 ${i === selImg ? "border-black shadow-md scale-105" : "border-transparent opacity-60 hover:opacity-100"}`}
                  >
                    <Image src={src} alt={`${name}, photo ${i + 1}`} width={64} height={64} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info */}
          <div className="space-y-5 sm:space-y-6 animate-fade-in" style={{ animationDelay: "0.1s" }}>
            <div>
              <Link href={brandPath(sneaker.brand)} className="text-xs text-gray-400 uppercase tracking-wider font-medium hover:text-gray-900">{brand}</Link>
              <h1 className="text-2xl sm:text-3xl font-bold mt-1">{name}</h1>
            </div>

            <div className="flex items-baseline gap-3">
              <span className="text-2xl sm:text-3xl font-bold">{CURRENCY_SYMBOL} {sneaker.price.toFixed(2)}</span>
              {sneaker.originalPrice && sneaker.originalPrice > sneaker.price && (
                <span className="text-gray-400 line-through text-lg">{CURRENCY_SYMBOL} {sneaker.originalPrice.toFixed(2)}</span>
              )}
            </div>

            <p className="text-sm text-gray-500 leading-relaxed whitespace-pre-line">{sneaker.description}</p>

            {/* Tags */}
            {sneaker.tags.length > 0 && (
              <div className="flex gap-2 flex-wrap">
                {sneaker.tags.map((tag) => (
                  <span key={tag} className="text-xs bg-gray-100 text-gray-600 px-2.5 py-1 rounded-full font-medium">{tag}</span>
                ))}
              </div>
            )}

            {/* Color */}
            {sneaker.colors.length > 0 && (
              <div>
                <p className="text-xs text-gray-400 mb-2 font-medium">{color.name || "Color"}</p>
                <div className="flex gap-2.5">
                  {sneaker.colors.map((c, i) => (
                    <button
                      key={i}
                      onClick={() => selectColor(i)}
                      aria-label={`Colour: ${c.name}`}
                      className={`w-9 h-9 rounded-full border-2 transition-all duration-200 ${i === selColor ? "border-black scale-110 shadow-md" : "border-gray-200 hover:border-gray-400"}`}
                      style={{ backgroundColor: c.hex }}
                      title={c.name}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Size */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-gray-400 font-medium">Size</p>
                <div className="flex gap-1 bg-gray-100 rounded-lg p-0.5">
                  {(["US", "EUR", "UK", "CM"] as const).map((scale) => (
                    <button
                      key={scale}
                      onClick={() => setSizeScale(scale)}
                      className={`text-[11px] font-medium px-2.5 py-1 rounded-md transition-all duration-200 ${sizeScale === scale ? "bg-black text-white shadow-sm" : "text-gray-500 hover:text-gray-900"}`}
                    >
                      {scale}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {sneaker.sizes.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => s.available && setSelSize(i)}
                    disabled={!s.available}
                    className={`py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${!s.available ? "bg-gray-50 text-gray-300 cursor-not-allowed line-through" : i === selSize ? "bg-black text-white shadow-md scale-105" : "bg-gray-50 text-gray-900 hover:bg-gray-100 active:scale-95"}`}
                  >
                    {getDisplaySize(s)}
                  </button>
                ))}
              </div>
              {selSize !== null && sneaker.sizes[selSize].stock <= 5 && sneaker.sizes[selSize].stock > 0 && (
                <p className="text-xs text-orange-500 mt-2 font-medium animate-fade-in">Only {sneaker.sizes[selSize].stock} left in stock</p>
              )}
            </div>

            {/* Quantity */}
            <div>
              <p className="text-xs text-gray-400 mb-2 font-medium">Quantity</p>
              <div className="inline-flex items-center border border-gray-200 rounded-xl overflow-hidden">
                <button
                  onClick={() => setQty(Math.max(1, qty - 1))}
                  disabled={qty <= 1}
                  aria-label="Decrease quantity"
                  className="px-4 py-2.5 text-gray-400 hover:text-gray-900 hover:bg-gray-50 text-sm transition-colors disabled:opacity-30"
                >
                  −
                </button>
                <span className="px-5 py-2.5 text-sm font-semibold min-w-[48px] text-center border-x border-gray-200">{qty}</span>
                <button
                  onClick={() => setQty(Math.min(stock, qty + 1))}
                  disabled={qty >= stock}
                  aria-label="Increase quantity"
                  className="px-4 py-2.5 text-gray-400 hover:text-gray-900 hover:bg-gray-50 text-sm transition-colors disabled:opacity-30"
                >
                  +
                </button>
              </div>
            </div>

            {/* Buy */}
            <div className="flex gap-3">
              <button
                onClick={handleAddToCart}
                disabled={selSize === null}
                className={`flex-1 py-3.5 rounded-xl text-sm font-semibold transition-all duration-200 btn-press border ${added ? "border-green-600 bg-green-50 text-green-700" : selSize === null ? "border-gray-200 bg-gray-50 text-gray-300 cursor-not-allowed" : "border-black text-black hover:bg-black hover:text-white"}`}
              >
                {added ? "Added ✓" : "Add to cart"}
              </button>
              <button
                onClick={handleBuy}
                disabled={selSize === null}
                className={`flex-[1.3] py-3.5 rounded-xl text-sm font-semibold transition-all duration-200 btn-press ${selSize === null ? "bg-gray-100 text-gray-400 cursor-not-allowed" : "bg-black text-white hover:bg-gray-800 shadow-lg shadow-black/10 hover:shadow-xl hover:shadow-black/15"}`}
              >
                {selSize === null ? "Select a size" : `Buy Now · ${CURRENCY_SYMBOL} ${(sneaker.price * qty).toFixed(2)}`}
              </button>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-2 sm:gap-x-6 text-xs text-gray-400 pt-1">
              <span className="flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                Flat {CURRENCY_SYMBOL} {DELIVERY_FEE} delivery in Ghana
              </span>
              <span className="flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" /></svg>
                Pay by {paymentMethodsSentence()}
              </span>
              <span className="flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                Email receipt
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
