-- SneakerVault schema. Applied by `npm run db:seed` (idempotent).

CREATE TABLE IF NOT EXISTS sneakers (
  id text PRIMARY KEY,
  name text NOT NULL,
  brand text NOT NULL,
  description text NOT NULL DEFAULT '',
  price numeric(10,2) NOT NULL DEFAULT 0,
  original_price numeric(10,2),
  rating numeric(3,2) NOT NULL DEFAULT 4.5,
  review_count integer NOT NULL DEFAULT 0,
  hero_image text NOT NULL DEFAULT '',
  colors jsonb NOT NULL DEFAULT '[]'::jsonb,
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  images jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Migration for the catalogue-import gallery. Idempotent, so `npm run db:seed`
-- can safely re-run against an existing database.
ALTER TABLE sneakers ADD COLUMN IF NOT EXISTS images jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS sneaker_sizes (
  sneaker_id text NOT NULL REFERENCES sneakers(id) ON DELETE CASCADE,
  size text NOT NULL,
  available boolean NOT NULL DEFAULT true,
  stock integer NOT NULL DEFAULT 0,
  position integer NOT NULL DEFAULT 0,
  PRIMARY KEY (sneaker_id, size)
);

CREATE INDEX IF NOT EXISTS sneaker_sizes_sneaker_id_idx ON sneaker_sizes (sneaker_id);

CREATE TABLE IF NOT EXISTS orders (
  order_id text PRIMARY KEY,
  sneaker_id text NOT NULL,
  sneaker_name text NOT NULL,
  brand text NOT NULL,
  color text NOT NULL DEFAULT '',
  size text NOT NULL DEFAULT '',
  quantity integer NOT NULL DEFAULT 1,
  items jsonb,
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  customer_phone text NOT NULL,
  delivery_address text NOT NULL,
  notes text NOT NULL DEFAULT '',
  subtotal numeric(10,2) NOT NULL DEFAULT 0,
  delivery_fee numeric(10,2) NOT NULL DEFAULT 0,
  tax numeric(10,2) NOT NULL DEFAULT 0,
  total_amount numeric(10,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'GHS',
  status text NOT NULL DEFAULT 'PENDING',
  payment_reference text,
  payment_channel text,
  created_at timestamptz NOT NULL DEFAULT now(),
  date text NOT NULL DEFAULT ''
);

-- Migration for tables created before multi-item carts existed. Idempotent, so
-- `npm run db:seed` can safely re-run against an existing database.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS items jsonb;

CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS orders_payment_reference_idx ON orders (payment_reference);

-- Discount codes validated at checkout. The discount itself is stored on the
-- order so a later edit or expiry never changes what a customer already paid.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS promo_code text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_amount numeric(10,2) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS promo_codes (
  code text PRIMARY KEY,
  percent_off integer NOT NULL,
  active boolean NOT NULL DEFAULT true,
  starts_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Black Friday 2026: 10% off, live now through Cyber Monday. DO NOTHING on
-- conflict so a manual disable (active = false) survives `npm run db:seed`.
INSERT INTO promo_codes (code, percent_off, active, starts_at, expires_at)
VALUES ('BLACKFRIDAY10', 10, true, '2026-11-27T00:00:00Z', '2026-12-01T00:00:00Z')
ON CONFLICT (code) DO NOTHING;

-- Failed admin logins per client IP. Three failures inside 24 hours block
-- that IP from admin login for a day. Lives in Postgres rather than memory so
-- the lockout survives serverless cold starts and redeploys.
CREATE TABLE IF NOT EXISTS admin_login_attempts (
  client_key text PRIMARY KEY,
  failed_count integer NOT NULL DEFAULT 0,
  last_failed_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz
);

-- Feedback customers leave on /feedback. Nothing is shown publicly until the
-- owner approves it in Admin → Feedback (published = true).
CREATE TABLE IF NOT EXISTS customer_feedback (
  id bigserial PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  order_ref text,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  message text NOT NULL,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS customer_feedback_published_idx ON customer_feedback (published, created_at DESC);
