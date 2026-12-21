"use client";

import { useState } from "react";

// Feedback form on /feedback. Submissions are saved for the owner to read and
// approve; nothing appears publicly until it is approved.
export default function FeedbackForm() {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    if (!rating) { setError("Please choose a star rating."); return; }
    const form = new FormData(e.currentTarget);
    setStatus("sending");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          orderRef: form.get("orderRef"),
          message: form.get("message"),
          website: form.get("website"),
          rating,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      setStatus("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setStatus("idle");
    }
  };

  if (status === "sent") {
    return (
      <div className="rounded-2xl border border-green-100 bg-green-50 p-5 sm:p-6" role="status">
        <p className="text-sm font-semibold text-green-800">Thank you — we&apos;ve received your feedback.</p>
        <p className="mt-1 text-sm text-green-700">
          We read every message and reply within one working day if you asked us something.
          Reviews appear on this page once our team has checked them.
        </p>
      </div>
    );
  }

  const input = "w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:ring-2 focus:ring-black focus:border-transparent transition-shadow";

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <p id="rating-label" className="text-sm font-medium text-gray-700">Your rating</p>
        <div role="radiogroup" aria-labelledby="rating-label" className="mt-1.5 flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} star${n === 1 ? "" : "s"}`}
              onClick={() => setRating(n)}
              onMouseEnter={() => setHover(n)}
              className="p-0.5"
            >
              <svg className={`w-7 h-7 transition-colors ${(hover || rating) >= n ? "text-amber-400" : "text-gray-200"}`} fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                <path d="M10 15l-5.878 3.09 1.123-6.545L.489 6.91l6.572-.955L10 0l2.939 5.955 6.572.955-4.756 4.635 1.123 6.545z" />
              </svg>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Name</span>
          <input name="name" required maxLength={80} autoComplete="name" className={`mt-1.5 ${input}`} />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Email</span>
          <input name="email" type="email" required maxLength={160} autoComplete="email" className={`mt-1.5 ${input}`} />
        </label>
      </div>

      <label className="block">
        <span className="text-sm font-medium text-gray-700">Order number <span className="font-normal text-gray-400">(optional)</span></span>
        <input name="orderRef" maxLength={60} placeholder="From your email receipt" className={`mt-1.5 ${input}`} />
      </label>

      <label className="block">
        <span className="text-sm font-medium text-gray-700">Your feedback</span>
        <textarea name="message" required minLength={10} maxLength={2000} rows={5} placeholder="What did you order, how was the fit and how did delivery go?" className={`mt-1.5 ${input} resize-y`} />
      </label>

      {/* Honeypot for spam bots: hidden from people and screen readers. */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={status === "sending"}
          className="rounded-xl bg-black px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-gray-800 disabled:opacity-60"
        >
          {status === "sending" ? "Sending…" : "Send feedback"}
        </button>
        <p className="text-xs text-gray-400">We only use your email to reply to you. It is never shown publicly.</p>
      </div>
    </form>
  );
}
