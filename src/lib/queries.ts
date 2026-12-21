// Every SQL statement the data layer runs, as plain text + positional params.
//
// Keeping them out of src/lib/db.ts means the queries can be executed against
// any Postgres (including a local one) without the Neon driver, which is what
// makes them testable before they ever reach production.

export interface Query {
  text: string;
  params: unknown[];
}

const SNEAKER_DETAIL_COLUMNS = `
  s.id, s.name, s.brand, s.description, s.price, s.original_price,
  s.rating, s.review_count, s.hero_image, s.colors, s.tags, s.images,
  COALESCE(
    (SELECT json_agg(
       json_build_object('size', z.size, 'available', z.available, 'stock', z.stock)
       ORDER BY z.position)
     FROM sneaker_sizes z WHERE z.sneaker_id = s.id),
    '[]'::json
  ) AS sizes`;

// The list endpoint feeds the home grid, the admin table, sitemap and the
// feedback page — none of which read descriptions, galleries or size runs.
// Keeping those heavy columns off the list is what stops a 171-product
// catalogue from shipping ~400 KB of text on every page load; everything that
// needs them fetches /api/sneakers?id=… instead.
const SNEAKER_LIST_COLUMNS = `
  s.id, s.name, s.brand, s.price, s.original_price,
  s.rating, s.review_count, s.hero_image, s.colors, s.tags`;

export const selectSneakers: Query = {
  text: `SELECT ${SNEAKER_LIST_COLUMNS} FROM sneakers s ORDER BY s.name`,
  params: [],
};

export type SneakerSort = "popular" | "price-low" | "price-high" | "newest";

const SORT_SQL: Record<SneakerSort, string> = {
  popular: "s.review_count DESC, s.rating DESC, s.name ASC",
  "price-low": "s.price ASC, s.name ASC",
  "price-high": "s.price DESC, s.name ASC",
  newest: "s.created_at DESC, s.name ASC",
};

// One page of the shop grid. Filtering, sorting and slicing all happen in
// Postgres so the browser only ever receives the cards it is about to show.
// `total` rides along on every row via a window function, saving a second
// round trip for the pager. `hover_image` is the second gallery shot, used for
// the alternate-angle swap on hover.
export function selectSneakerPage(opts: {
  brand?: string;
  search?: string;
  sort: SneakerSort;
  limit: number;
  offset: number;
}): Query {
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.brand) {
    params.push(opts.brand);
    where.push(`s.brand = $${params.length}`);
  }
  if (opts.search) {
    params.push(`%${opts.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    where.push(`(s.name ILIKE $${params.length} OR s.brand ILIKE $${params.length})`);
  }
  params.push(opts.limit, opts.offset);
  return {
    text: `SELECT ${SNEAKER_LIST_COLUMNS}, s.images->>1 AS hover_image,
                  COUNT(*) OVER() AS total_count
           FROM sneakers s
           ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
           ORDER BY ${SORT_SQL[opts.sort]}
           LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  };
}

export const selectSneakerBrands: Query = {
  text: `SELECT brand, COUNT(*)::int AS count FROM sneakers GROUP BY brand ORDER BY count DESC, brand`,
  params: [],
};

export function selectSneakerById(id: string): Query {
  return {
    text: `SELECT ${SNEAKER_DETAIL_COLUMNS} FROM sneakers s WHERE s.id = $1 LIMIT 1`,
    params: [id],
  };
}

export function deleteSizes(sneakerId: string): Query {
  return { text: `DELETE FROM sneaker_sizes WHERE sneaker_id = $1`, params: [sneakerId] };
}

export function insertSize(
  sneakerId: string,
  size: string,
  available: boolean,
  stock: number,
  position: number
): Query {
  return {
    text: `INSERT INTO sneaker_sizes (sneaker_id, size, available, stock, position)
           VALUES ($1, $2, $3, $4, $5)`,
    params: [sneakerId, size, available, stock, position],
  };
}

export function insertSneaker(s: {
  id: string;
  name: string;
  brand: string;
  description: string;
  price: number;
  originalPrice?: number;
  rating: number;
  reviewCount: number;
  heroImage: string;
  colors: string;
  tags: string;
  images: string;
}): Query {
  return {
    text: `INSERT INTO sneakers (id, name, brand, description, price, original_price,
                                 rating, review_count, hero_image, colors, tags, images)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12::jsonb)`,
    params: [
      s.id, s.name, s.brand, s.description, s.price, s.originalPrice ?? null,
      s.rating, s.reviewCount, s.heroImage, s.colors, s.tags, s.images,
    ],
  };
}

export function updateSneaker(s: {
  id: string;
  name: string;
  brand: string;
  description: string;
  price: number;
  originalPrice?: number;
  rating: number;
  reviewCount: number;
  heroImage: string;
  colors: string;
  tags: string;
  images: string;
}): Query {
  return {
    text: `UPDATE sneakers SET
             name = $1, brand = $2, description = $3, price = $4,
             original_price = $5, rating = $6, review_count = $7,
             hero_image = $8, colors = $9::jsonb, tags = $10::jsonb,
             images = $11::jsonb,
             updated_at = now()
           WHERE id = $12`,
    params: [
      s.name, s.brand, s.description, s.price, s.originalPrice ?? null,
      s.rating, s.reviewCount, s.heroImage, s.colors, s.tags, s.images, s.id,
    ],
  };
}

export function deleteSneaker(id: string): Query {
  return { text: `DELETE FROM sneakers WHERE id = $1`, params: [id] };
}

export const selectOrders: Query = {
  // order_id starts with the millisecond timestamp, so the tiebreak is also
  // newest-first when two orders share a created_at.
  text: `SELECT * FROM orders ORDER BY created_at DESC, order_id DESC`,
  params: [],
};

export function selectOrderById(orderId: string): Query {
  return { text: `SELECT * FROM orders WHERE order_id = $1 LIMIT 1`, params: [orderId] };
}

// Also matches references shaped SV-<orderId>-<timestamp> so a superseded
// reference still resolves to its order; exact matches win.
export function selectOrderByPaymentReference(reference: string): Query {
  return {
    text: `SELECT * FROM orders
           WHERE payment_reference = $1
              OR starts_with($2, 'SV-' || order_id || '-')
           ORDER BY (payment_reference = $3) DESC, created_at DESC
           LIMIT 1`,
    params: [reference, reference, reference],
  };
}

export function insertOrder(o: {
  orderId: string;
  sneakerId: string;
  sneakerName: string;
  brand: string;
  color: string;
  size: string;
  quantity: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  notes: string;
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  tax: number;
  totalAmount: number;
  currency: string;
  status: string;
  paymentReference?: string;
  paymentChannel?: string;
  promoCode?: string;
  createdAt: string;
  date: string;
  /** Pre-serialised JSON for the `items jsonb` column. */
  items: string;
}): Query {
  return {
    text: `INSERT INTO orders (order_id, sneaker_id, sneaker_name, brand, color, size,
                               quantity, customer_name, customer_email, customer_phone,
                               delivery_address, notes, subtotal, discount_amount, delivery_fee, tax,
                               total_amount, currency, status, payment_reference,
                               payment_channel, promo_code, created_at, date, items)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
                   $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25::jsonb)`,
    params: [
      o.orderId, o.sneakerId, o.sneakerName, o.brand, o.color, o.size,
      o.quantity, o.customerName, o.customerEmail, o.customerPhone,
      o.deliveryAddress, o.notes, o.subtotal, o.discountAmount, o.deliveryFee, o.tax,
      o.totalAmount, o.currency, o.status, o.paymentReference ?? null,
      o.paymentChannel ?? null, o.promoCode ?? null, o.createdAt, o.date, o.items,
    ],
  };
}

export function updateOrder(o: {
  orderId: string;
  sneakerId: string;
  sneakerName: string;
  brand: string;
  color: string;
  size: string;
  quantity: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  notes: string;
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  tax: number;
  totalAmount: number;
  currency: string;
  status: string;
  paymentReference?: string;
  paymentChannel?: string;
  promoCode?: string;
  /** Pre-serialised JSON for the `items jsonb` column. */
  items: string;
}): Query {
  return {
    text: `UPDATE orders SET
             sneaker_id = $1, sneaker_name = $2, brand = $3, color = $4, size = $5,
             quantity = $6::int, customer_name = $7, customer_email = $8,
             customer_phone = $9, delivery_address = $10, notes = $11,
             subtotal = $12, delivery_fee = $13, tax = $14, total_amount = $15,
             currency = $16, status = $17, payment_reference = $18,
             payment_channel = $19, items = $20::jsonb,
             promo_code = $21, discount_amount = $22
           WHERE order_id = $23`,
    params: [
      o.sneakerId, o.sneakerName, o.brand, o.color, o.size, o.quantity,
      o.customerName, o.customerEmail, o.customerPhone, o.deliveryAddress,
      o.notes, o.subtotal, o.deliveryFee, o.tax, o.totalAmount, o.currency,
      o.status, o.paymentReference ?? null, o.paymentChannel ?? null,
      o.items, o.promoCode ?? null, o.discountAmount ?? 0, o.orderId,
    ],
  };
}

// Lookup for checkout promo validation. Case-insensitive so "blackfriday10"
// works as well as the canonical form.
export function selectPromoCode(code: string): Query {
  return {
    text: `SELECT code, percent_off, active, starts_at, expires_at
             FROM promo_codes
             WHERE upper(code) = upper($1)
             LIMIT 1`,
    params: [code],
  };
}

// Atomic: both assignments read the pre-update stock, so two concurrent
// payments can never both take the last pair.
export function decrementStock(sneakerId: string, size: string, quantity: number): Query {
  return {
    text: `UPDATE sneaker_sizes
           SET stock = GREATEST(stock - $1::int, 0),
               available = GREATEST(stock - $1::int, 0) > 0
           WHERE sneaker_id = $2 AND size = $3`,
    params: [quantity, sneakerId, size],
  };
}

// ---------- Admin login attempts ----------

export function selectLoginAttempt(clientKey: string): Query {
  return {
    text: `SELECT failed_count, last_failed_at, locked_until
           FROM admin_login_attempts WHERE client_key = $1`,
    params: [clientKey],
  };
}

export function upsertFailedLogin(
  clientKey: string,
  failedCount: number,
  lockedUntil: string | null
): Query {
  return {
    text: `INSERT INTO admin_login_attempts (client_key, failed_count, last_failed_at, locked_until)
           VALUES ($1, $2, now(), $3)
           ON CONFLICT (client_key) DO UPDATE
             SET failed_count = EXCLUDED.failed_count,
                 last_failed_at = now(),
                 locked_until = EXCLUDED.locked_until`,
    params: [clientKey, failedCount, lockedUntil],
  };
}

export function deleteLoginAttempt(clientKey: string): Query {
  return {
    text: `DELETE FROM admin_login_attempts WHERE client_key = $1`,
    params: [clientKey],
  };
}

// ---------- Customer feedback ----------

export function insertFeedback(f: { name: string; email: string; orderRef: string | null; rating: number; message: string }): Query {
  return {
    text: `INSERT INTO customer_feedback (name, email, order_ref, rating, message)
           VALUES ($1, $2, $3, $4, $5) RETURNING id, created_at`,
    params: [f.name, f.email, f.orderRef, f.rating, f.message],
  };
}

export const selectPublishedFeedback: Query = {
  text: `SELECT id, name, rating, message, created_at FROM customer_feedback
         WHERE published ORDER BY created_at DESC LIMIT 100`,
  params: [],
};

export const selectAllFeedback: Query = {
  text: `SELECT id, name, email, order_ref, rating, message, published, created_at
         FROM customer_feedback ORDER BY created_at DESC LIMIT 500`,
  params: [],
};

export function setFeedbackPublished(id: number, published: boolean): Query {
  return { text: `UPDATE customer_feedback SET published = $1 WHERE id = $2`, params: [published, id] };
}

export function deleteFeedback(id: number): Query {
  return { text: `DELETE FROM customer_feedback WHERE id = $1`, params: [id] };
}
