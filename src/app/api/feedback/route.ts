import { NextRequest, NextResponse } from "next/server";
import { addFeedback, getAllFeedback, publishFeedback, removeFeedback } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { sendFeedbackNotification } from "@/lib/email";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

// Customers submit feedback here. It is stored unpublished and the owner is
// emailed; it only appears on /feedback once approved in Admin → Feedback.
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  // Honeypot: a hidden field real people never fill in. Pretend success to bots.
  if (clean(body.website, 200)) return NextResponse.json({ ok: true });

  const name = clean(body.name, 80);
  const email = clean(body.email, 160).toLowerCase();
  const orderRef = clean(body.orderRef, 60) || null;
  const rating = Math.trunc(Number(body.rating));
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";

  if (name.length < 2) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  if (!(rating >= 1 && rating <= 5)) return NextResponse.json({ error: "Please choose a rating from 1 to 5 stars." }, { status: 400 });
  if (message.length < 10) return NextResponse.json({ error: "Please write a little more (at least 10 characters)." }, { status: 400 });

  try {
    await addFeedback({ name, email, orderRef, rating, message });
  } catch (error) {
    console.error("Could not save feedback:", error);
    return NextResponse.json({ error: "We couldn't save your feedback. Please try again." }, { status: 500 });
  }
  await sendFeedbackNotification({ name, email, orderRef, rating, message });
  return NextResponse.json({ ok: true }, { status: 201 });
}

// Admin: every submission, newest first.
export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  return NextResponse.json(await getAllFeedback());
}

// Admin: approve (show) or hide a submission.
export async function PATCH(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  if (!Number.isInteger(id) || typeof body?.published !== "boolean") {
    return NextResponse.json({ error: "Missing id or published" }, { status: 400 });
  }
  await publishFeedback(id, body.published);
  return NextResponse.json({ ok: true });
}

// Admin: delete a submission (spam, or a customer asks for removal).
export async function DELETE(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  await removeFeedback(id);
  return NextResponse.json({ ok: true });
}
