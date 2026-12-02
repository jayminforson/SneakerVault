import { NextRequest, NextResponse } from "next/server";
import { validatePromoCode } from "@/lib/promo";

// Checkout preview: tells the UI whether a typed code is real and what it is
// worth. /api/orders re-runs the same check before anything is charged, so a
// forged or stale response here can never move money.
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await validatePromoCode(body?.code);
    return NextResponse.json(result, { status: result.valid ? 200 : 400 });
  } catch (error) {
    console.error("Promo validation error:", error);
    return NextResponse.json(
      { valid: false, error: "Could not check that code. Try again." },
      { status: 500 }
    );
  }
}
