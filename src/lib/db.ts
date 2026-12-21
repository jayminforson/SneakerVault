import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import * as q from "@/lib/queries";

// Data layer. The public API is unchanged from the original JSON-file
// implementation so callers in src/app and src/lib do not need to know which
// storage backend is in use. All SQL lives in ./queries.

export interface SneakerSize {
  size: string;
  available: boolean;
  stock: number;
}

export interface SneakerColor {
  name: string;
  hex: string;
  image: string;
}

export interface Sneaker {
  id: string;
  name: string;
  brand: string;
  description: string;
  price: number;
  originalPrice?: number;
  rating: number;
  reviewCount: number;
  heroImage: string;
  colors: SneakerColor[];
  sizes: SneakerSize[];
  tags: string[];
  /** Extra gallery shots beyond the hero image. Empty on legacy products. */
  images: string[];
}

export interface OrderItem {
  sneakerId: string;
  name: string;
  brand: string;
  size: string;
  color: string;
  quantity: number;
  unitPrice: number;
  image: string;
}

export interface Order {
  orderId: string;
  sneakerId: string;
  sneakerName: string;
  brand: string;
  color: string;
  size: string;
  quantity: number;
  /**
   * Full line list for multi-item carts. Legacy single-item orders have no
   * value here — callers fall back to the top-level fields above.
   */
  items?: OrderItem[];
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  notes: string;
  subtotal: number;
  /** Promo discount taken off the subtotal. 0 on orders without a code. */
  discountAmount: number;
  deliveryFee: number;
  tax: number;
  totalAmount: number;
  currency: string;
  status: "PENDING" | "PAID" | "FULFILLED" | "CANCELLED";
  paymentReference?: string;
  paymentChannel?: string;
  promoCode?: string;
  createdAt: string;
  date: string;
}

// Created lazily so that `next build` (and any environment without a database)
// can import route modules without throwing at module scope.
let client: NeonQueryFunction<false, false> | null = null;

function getSql(): NeonQueryFunction<false, false> {
  const url =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local and add your Neon connection string."
    );
  }
  if (!client) client = neon(url);
  return client;
}

async function run(query: q.Query): Promise<Record<string, unknown>[]> {
  const rows = await getSql().query(query.text, query.params as unknown[]);
  return rows as Record<string, unknown>[];
}

interface SneakerRow {
  id: string;
  name: string;
  brand: string;
  description?: string;
  price: number | string;
  original_price: number | string | null;
  rating: number | string;
  review_count: number;
  hero_image: string;
  colors: SneakerColor[] | null;
  tags: string[] | null;
  images?: string[] | null;
  sizes?: SneakerSize[] | null;
}

interface OrderRow {
  order_id: string;
  sneaker_id: string;
  sneaker_name: string;
  brand: string;
  color: string;
  size: string;
  quantity: number;
  items: OrderItem[] | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  delivery_address: string;
  notes: string;
  subtotal: number | string;
  discount_amount: number | string | null;
  delivery_fee: number | string;
  tax: number | string;
  total_amount: number | string;
  currency: string;
  status: string;
  payment_reference: string | null;
  payment_channel: string | null;
  promo_code: string | null;
  created_at: string | Date;
  date: string;
}

function toSneaker(row: SneakerRow): Sneaker {
  return {
    id: row.id,
    name: row.name,
    brand: row.brand,
    // The list query omits description/sizes/images; callers of getSneakers()
    // never read them, and the detail query fills them in for everything else.
    description: row.description ?? "",
    price: Number(row.price),
    originalPrice: row.original_price == null ? undefined : Number(row.original_price),
    rating: Number(row.rating),
    reviewCount: Number(row.review_count),
    heroImage: row.hero_image,
    colors: row.colors ?? [],
    sizes: row.sizes ?? [],
    tags: row.tags ?? [],
    images: row.images ?? [],
  };
}

function toOrder(row: OrderRow): Order {
  return {
    orderId: row.order_id,
    sneakerId: row.sneaker_id,
    sneakerName: row.sneaker_name,
    brand: row.brand,
    color: row.color,
    size: row.size,
    quantity: Number(row.quantity),
    items: row.items ?? undefined,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    deliveryAddress: row.delivery_address,
    notes: row.notes,
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discount_amount ?? 0),
    deliveryFee: Number(row.delivery_fee),
    tax: Number(row.tax),
    totalAmount: Number(row.total_amount),
    currency: row.currency,
    status: row.status as Order["status"],
    paymentReference: row.payment_reference ?? undefined,
    paymentChannel: row.payment_channel ?? undefined,
    promoCode: row.promo_code ?? undefined,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    date: row.date,
  };
}

// Drops keys whose value is undefined so a partial update never blanks a column.
function definedOnly<T extends object>(input: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) (out as Record<string, unknown>)[key] = value;
  }
  return out;
}

// ---------- Sneakers ----------

export async function getSneakers(): Promise<Sneaker[]> {
  const rows = (await run(q.selectSneakers)) as unknown as SneakerRow[];
  return rows.map(toSneaker);
}

/** A shop-grid card: the list columns plus an alternate angle for hover. */
export interface SneakerCard {
  id: string;
  name: string;
  brand: string;
  price: number;
  originalPrice?: number;
  rating: number;
  reviewCount: number;
  heroImage: string;
  hoverImage?: string;
  colors: SneakerColor[];
  tags: string[];
}

export interface SneakerPage {
  items: SneakerCard[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function getSneakerPage(opts: {
  page: number;
  pageSize: number;
  brand?: string;
  search?: string;
  sort: q.SneakerSort;
}): Promise<SneakerPage> {
  const rows = (await run(
    q.selectSneakerPage({
      brand: opts.brand,
      search: opts.search,
      sort: opts.sort,
      limit: opts.pageSize,
      offset: (opts.page - 1) * opts.pageSize,
    })
  )) as unknown as (SneakerRow & { hover_image: string | null; total_count: number | string })[];

  // Past the last page there are no rows to carry the window count, so ask
  // page 1 for it instead of reporting an empty catalogue.
  let total = rows[0] ? Number(rows[0].total_count) : 0;
  if (!rows[0] && opts.page > 1) {
    total = (await getSneakerPage({ ...opts, page: 1 })).total;
  }

  return {
    items: rows.map((row) => {
      const s = toSneaker(row);
      return {
        id: s.id, name: s.name, brand: s.brand, price: s.price,
        originalPrice: s.originalPrice, rating: s.rating, reviewCount: s.reviewCount,
        heroImage: s.heroImage, hoverImage: row.hover_image ?? undefined,
        colors: s.colors, tags: s.tags,
      };
    }),
    total,
    page: opts.page,
    pageSize: opts.pageSize,
    totalPages: Math.max(1, Math.ceil(total / opts.pageSize)),
  };
}

export async function getSneakerBrands(): Promise<{ brand: string; count: number }[]> {
  const rows = await run(q.selectSneakerBrands);
  return rows.map((r) => ({ brand: String(r.brand), count: Number(r.count) }));
}

export async function getSneakerById(id: string): Promise<Sneaker | undefined> {
  const rows = (await run(q.selectSneakerById(id))) as unknown as SneakerRow[];
  return rows[0] ? toSneaker(rows[0]) : undefined;
}

async function replaceSizes(sneakerId: string, sizes: SneakerSize[]): Promise<void> {
  await run(q.deleteSizes(sneakerId));
  for (let i = 0; i < sizes.length; i++) {
    const entry = sizes[i];
    if (!entry?.size) continue;
    await run(
      q.insertSize(
        sneakerId,
        entry.size,
        entry.available !== false,
        Math.max(0, Math.trunc(Number(entry.stock) || 0)),
        i
      )
    );
  }
}

function sneakerPayload(sneaker: Sneaker) {
  return {
    id: sneaker.id,
    name: sneaker.name,
    brand: sneaker.brand,
    description: sneaker.description,
    price: sneaker.price,
    originalPrice: sneaker.originalPrice,
    rating: sneaker.rating,
    reviewCount: sneaker.reviewCount,
    heroImage: sneaker.heroImage,
    colors: JSON.stringify(sneaker.colors ?? []),
    tags: JSON.stringify(sneaker.tags ?? []),
    images: JSON.stringify(sneaker.images ?? []),
  };
}

export async function addSneaker(sneaker: Sneaker): Promise<Sneaker> {
  await run(q.insertSneaker(sneakerPayload(sneaker)));
  await replaceSizes(sneaker.id, sneaker.sizes ?? []);
  return sneaker;
}

export async function updateSneaker(id: string, updates: Partial<Sneaker>): Promise<Sneaker | null> {
  const existing = await getSneakerById(id);
  if (!existing) return null;

  const patch = definedOnly(updates);
  const merged: Sneaker = { ...existing, ...patch, id };

  await run(q.updateSneaker(sneakerPayload(merged)));
  if (patch.sizes) await replaceSizes(id, merged.sizes);

  return (await getSneakerById(id)) ?? null;
}

export async function deleteSneaker(id: string): Promise<boolean> {
  const existing = await getSneakerById(id);
  if (!existing) return false;
  await run(q.deleteSneaker(id));
  return true;
}

// ---------- Orders ----------

export async function getOrders(): Promise<Order[]> {
  const rows = (await run(q.selectOrders)) as unknown as OrderRow[];
  return rows.map(toOrder);
}

export async function addOrder(order: Order): Promise<Order> {
  await run(q.insertOrder({ ...order, items: JSON.stringify(order.items ?? null) }));
  return order;
}

export async function getOrderById(orderId: string): Promise<Order | undefined> {
  const rows = (await run(q.selectOrderById(orderId))) as unknown as OrderRow[];
  return rows[0] ? toOrder(rows[0]) : undefined;
}

export async function updateOrder(orderId: string, updates: Partial<Order>): Promise<Order | null> {
  const existing = await getOrderById(orderId);
  if (!existing) return null;

  const patch = definedOnly(updates);
  const merged: Order = { ...existing, ...patch, orderId };

  await run(q.updateOrder({ ...merged, items: JSON.stringify(merged.items ?? null) }));
  return (await getOrderById(orderId)) ?? null;
}

export async function updateOrderStatus(orderId: string, status: Order["status"]): Promise<Order | null> {
  return updateOrder(orderId, { status });
}

// Resolves a Paystack reference back to its order. Also matches references of
// the form SV-<orderId>-<timestamp> so a superseded reference still resolves.
export async function getOrderByPaymentReference(reference: string): Promise<Order | undefined> {
  const rows = (await run(q.selectOrderByPaymentReference(reference))) as unknown as OrderRow[];
  return rows[0] ? toOrder(rows[0]) : undefined;
}

// ---------- Promo codes ----------

export interface PromoCode {
  code: string;
  percentOff: number;
  active: boolean;
  startsAt?: string;
  expiresAt?: string;
}

/** Looks a checkout code up (case-insensitive). undefined = unknown code. */
export async function getPromoCode(code: string): Promise<PromoCode | undefined> {
  const rows = await run(q.selectPromoCode(code));
  const row = rows[0];
  if (!row) return undefined;
  return {
    code: String(row.code),
    percentOff: Number(row.percent_off),
    active: Boolean(row.active),
    startsAt: row.starts_at ? String(row.starts_at) : undefined,
    expiresAt: row.expires_at ? String(row.expires_at) : undefined,
  };
}

// ---------- Stock ----------

export async function decrementStock(sneakerId: string, size: string, quantity: number): Promise<void> {
  await run(q.decrementStock(sneakerId, size, Math.trunc(quantity)));
}

// ---------- Admin login attempts ----------

export interface LoginAttempt {
  failedCount: number;
  lastFailedAt: Date | string;
  lockedUntil: Date | string | null;
}

interface LoginAttemptRow {
  failed_count: number;
  last_failed_at: Date | string;
  locked_until: Date | string | null;
}

// These three swallow their own errors: login must keep working even if the
// attempts table is unreachable, in which case the lockout is simply skipped.

export async function getLoginAttempt(clientKey: string): Promise<LoginAttempt | null> {
  try {
    const rows = (await run(q.selectLoginAttempt(clientKey))) as unknown as LoginAttemptRow[];
    const row = rows[0];
    if (!row) return null;
    return {
      failedCount: row.failed_count,
      lastFailedAt: row.last_failed_at,
      lockedUntil: row.locked_until,
    };
  } catch (error) {
    console.error("Could not read admin login attempts:", error);
    return null;
  }
}

export async function recordFailedLogin(
  clientKey: string,
  failedCount: number,
  lockedUntil: string | null
): Promise<void> {
  try {
    await run(q.upsertFailedLogin(clientKey, Math.trunc(failedCount), lockedUntil));
  } catch (error) {
    console.error("Could not record failed admin login:", error);
  }
}

export async function clearLoginAttempts(clientKey: string): Promise<void> {
  try {
    await run(q.deleteLoginAttempt(clientKey));
  } catch (error) {
    console.error("Could not clear admin login attempts:", error);
  }
}

// ---------- Customer feedback ----------

export interface Feedback {
  id: number;
  name: string;
  email: string;
  orderRef: string | null;
  rating: number;
  message: string;
  published: boolean;
  createdAt: string;
}

/** What the public page shows: no email or order reference. */
export type PublicFeedback = Pick<Feedback, "id" | "name" | "rating" | "message" | "createdAt">;

const toIso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));

export async function addFeedback(f: { name: string; email: string; orderRef: string | null; rating: number; message: string }): Promise<{ id: number; createdAt: string }> {
  const rows = await run(q.insertFeedback(f));
  return { id: Number(rows[0].id), createdAt: toIso(rows[0].created_at) };
}

export async function getPublishedFeedback(): Promise<PublicFeedback[]> {
  const rows = await run(q.selectPublishedFeedback);
  return rows.map((r) => ({
    id: Number(r.id), name: String(r.name), rating: Number(r.rating), message: String(r.message), createdAt: toIso(r.created_at),
  }));
}

export async function getAllFeedback(): Promise<Feedback[]> {
  const rows = await run(q.selectAllFeedback);
  return rows.map((r) => ({
    id: Number(r.id), name: String(r.name), email: String(r.email), orderRef: r.order_ref == null ? null : String(r.order_ref),
    rating: Number(r.rating), message: String(r.message), published: Boolean(r.published), createdAt: toIso(r.created_at),
  }));
}

export async function publishFeedback(id: number, published: boolean): Promise<void> {
  await run(q.setFeedbackPublished(id, published));
}

export async function removeFeedback(id: number): Promise<void> {
  await run(q.deleteFeedback(id));
}
