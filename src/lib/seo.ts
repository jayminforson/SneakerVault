// Shared SEO helpers: canonical URLs, product/brand paths, display names and
// structured data (JSON-LD) builders. Paths live here so every link, the
// sitemap and the structured data always agree.

import { CURRENCY, CURRENCY_SYMBOL, DELIVERY_FEE } from "@/lib/config";

export const SITE_URL = "https://www.sneakervault.live";
export const SITE_NAME = "SneakerVault";

export const absoluteUrl = (path: string) => (path.startsWith("http") ? path : `${SITE_URL}${path}`);

/** Product page path. Ids are already URL-safe slugs. */
export const productPath = (id: string) => `/sneakers/${encodeURIComponent(id)}`;

/** "AIR JORDAN" -> "air-jordan", "New Balance" -> "new-balance". */
export const brandSlug = (brand: string) =>
  brand.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const brandPath = (brand: string) => `/brands/${brandSlug(brand)}`;

// Brands whose official styling is all caps; everything else shouting in the
// catalogue ("AIR JORDAN", "VANS") is shown in title case.
const KEEP_CAPS = new Set(["ASICS", "PUMA"]);

export function brandLabel(brand: string): string {
  if (KEEP_CAPS.has(brand) || brand !== brand.toUpperCase()) return brand;
  return brand.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Imported names sometimes arrive as "[ adidas Samba OG ]". */
export const cleanName = (name: string) => name.replace(/^\s*\[\s*|\s*\]\s*$/g, "").replace(/\s+/g, " ").trim();

/** Collapse a long description into one plain-text line of at most `max` chars. */
export function plainSummary(text: string, max = 300): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20))}…`;
}

export const formatPrice = (n: number) => `${CURRENCY_SYMBOL} ${n.toFixed(2)}`;

/** Safe <script type="application/ld+json"> payload (escapes "<"). */
export const jsonLdString = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");

// ---------- Structured data ----------

export const organizationJsonLd = () => ({
  "@context": "https://schema.org",
  "@type": "OnlineStore",
  "@id": `${SITE_URL}/#organization`,
  name: SITE_NAME,
  url: SITE_URL,
  logo: absoluteUrl("/logo-light.png"),
  email: "boatengkissibenjamin@gmail.com",
  telephone: "+233556600144",
  address: { "@type": "PostalAddress", addressLocality: "Accra", addressCountry: "GH" },
  areaServed: { "@type": "Country", name: "Ghana" },
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "customer service",
    email: "boatengkissibenjamin@gmail.com",
    telephone: "+233556600144",
    areaServed: "GH",
    availableLanguage: ["English"],
  },
});

export const websiteJsonLd = () => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: SITE_NAME,
  url: SITE_URL,
  publisher: { "@id": `${SITE_URL}/#organization` },
  potentialAction: {
    "@type": "SearchAction",
    target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/shop?q={search_term_string}` },
    "query-input": "required name=search_term_string",
  },
});

export const breadcrumbJsonLd = (items: { name: string; path: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absoluteUrl(it.path) })),
});

export interface ProductForSeo {
  id: string;
  name: string;
  brand: string;
  description: string;
  price: number;
  heroImage: string;
  images?: string[];
  rating: number;
  reviewCount: number;
  sizes: { available: boolean; stock: number }[];
}

export function productJsonLd(p: ProductForSeo) {
  const inStock = p.sizes.some((s) => s.available && s.stock > 0);
  const images = [p.heroImage, ...(p.images ?? [])].filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 8);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: cleanName(p.name),
    sku: p.id,
    image: images,
    description: plainSummary(p.description, 4900) || `${cleanName(p.name)} by ${brandLabel(p.brand)}.`,
    brand: { "@type": "Brand", name: brandLabel(p.brand) },
    ...(p.reviewCount > 0
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: p.rating.toFixed(1), reviewCount: p.reviewCount } }
      : {}),
    offers: {
      "@type": "Offer",
      url: absoluteUrl(productPath(p.id)),
      priceCurrency: CURRENCY,
      price: p.price.toFixed(2),
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@id": `${SITE_URL}/#organization` },
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: { "@type": "MonetaryAmount", value: DELIVERY_FEE, currency: CURRENCY },
        shippingDestination: { "@type": "DefinedRegion", addressCountry: "GH" },
        deliveryTime: {
          "@type": "ShippingDeliveryTime",
          handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 1, unitCode: "DAY" },
          transitTime: { "@type": "QuantitativeValue", minValue: 1, maxValue: 5, unitCode: "DAY" },
        },
      },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "GH",
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 7,
        returnMethod: "https://schema.org/ReturnByMail",
      },
    },
  };
}
