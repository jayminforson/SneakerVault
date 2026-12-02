// Promo-code validation shared by /api/promo/validate (checkout preview) and
// /api/orders (authoritative re-check when the order is created). Codes are
// looked up in Neon — the client's preview is never trusted for pricing.

import { getPromoCode } from "@/lib/db";

export interface PromoValidation {
  valid: boolean;
  /** Canonical stored form, echoed back so checkout can display it. */
  code?: string;
  percentOff?: number;
  /** Customer-facing reason when valid is false. */
  error?: string;
}

/** Uppercases and strips whitespace so "black friday10 " still resolves. */
export function normalizePromoCode(input: unknown): string {
  return typeof input === "string" ? input.trim().toUpperCase().replace(/\s+/g, "") : "";
}

/**
 * Checks a code against the database: must exist, be active, and be inside
 * its start/expiry window. Returns the discount only when every check passes.
 */
export async function validatePromoCode(input: unknown): Promise<PromoValidation> {
  const code = normalizePromoCode(input);
  if (!code) return { valid: false, error: "Enter a promo code" };

  const promo = await getPromoCode(code);
  if (!promo || !promo.active) {
    return { valid: false, error: "That promo code isn't valid" };
  }

  const now = Date.now();
  if (promo.startsAt && now < Date.parse(promo.startsAt)) {
    return { valid: false, error: "That promo code isn't active yet" };
  }
  if (promo.expiresAt && now >= Date.parse(promo.expiresAt)) {
    return { valid: false, error: "That promo code has expired" };
  }

  return { valid: true, code: promo.code, percentOff: promo.percentOff };
}
