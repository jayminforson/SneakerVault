// Server-side loading for the product listing pages (/shop, /brands/<brand>).
import { getSneakerBrands, getSneakerPage } from "@/lib/db";
import type { SneakerSort } from "@/lib/queries";

export const PAGE_SIZE = 24;
const SORTS: SneakerSort[] = ["popular", "price-low", "price-high", "newest"];

export type ListingSearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export interface ListingParams {
  page: number;
  sort: SneakerSort;
  q: string;
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export async function readListingParams(searchParams: ListingSearchParams): Promise<ListingParams> {
  const sp = await searchParams;
  const page = Math.max(1, Math.trunc(Number(first(sp.page))) || 1);
  const sortRaw = first(sp.sort) as SneakerSort;
  const sort: SneakerSort = SORTS.includes(sortRaw) ? sortRaw : "popular";
  const q = first(sp.q).trim().slice(0, 100);
  return { page, sort, q };
}

/** One page of products plus the brand list; null data if the catalogue is unreachable. */
export async function loadListing(params: ListingParams, brand?: string) {
  const [data, brands] = await Promise.all([
    getSneakerPage({ page: params.page, pageSize: PAGE_SIZE, brand, search: params.q || undefined, sort: params.sort }).catch((e) => {
      console.error("Listing could not read the catalogue:", e);
      return null;
    }),
    getSneakerBrands().catch(() => [] as { brand: string; count: number }[]),
  ]);
  return { data, brands };
}
