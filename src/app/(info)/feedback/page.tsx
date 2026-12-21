import type { Metadata } from "next";
import Link from "next/link";
import { getSneakers, getPublishedFeedback, type PublicFeedback } from "@/lib/db";
import FeedbackForm from "@/components/feedback-form";
import { productPath } from "@/lib/seo";

// Ratings are read live so the page never shows a stale average.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Customer Feedback",
  description:
    "Read what customers say about shopping at SneakerVault, and leave your own rating and feedback.",
  alternates: { canonical: "/feedback" },
};

function Stars({ rating }: { rating: number }) {
  const filled = Math.round(rating);
  return (
    <span className="flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <svg
          key={i}
          className={`w-3.5 h-3.5 ${i < filled ? "text-amber-400" : "text-gray-200"}`}
          fill="currentColor"
          viewBox="0 0 20 20"
          aria-hidden="true"
        >
          <path d="M10 15l-5.878 3.09 1.123-6.545L.489 6.91l6.572-.955L10 0l2.939 5.955 6.572.955-4.756 4.635 1.123 6.545z" />
        </svg>
      ))}
    </span>
  );
}

/** "Ama Mensah" -> "Ama M." so reviews never show a full name. */
function shortName(name: string) {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

export default async function FeedbackPage() {
  const [sneakers, reviews] = await Promise.all([
    getSneakers().catch(() => []),
    getPublishedFeedback().catch(() => [] as PublicFeedback[]),
  ]);
  const rated = sneakers.filter((s) => s.reviewCount > 0);
  const totalRatings = rated.reduce((sum, s) => sum + s.reviewCount, 0);
  const productAverage = totalRatings > 0
    ? rated.reduce((sum, s) => sum + s.rating * s.reviewCount, 0) / totalRatings
    : 0;
  const reviewAverage = reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;

  return (
    <div className="animate-fade-in">
      <p className="text-xs uppercase tracking-wider font-medium text-gray-400">Reviews</p>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">Customer feedback</h1>
      <p className="mt-3 text-sm text-gray-500 leading-relaxed">
        We want every order to go smoothly, and the best way to get there is to hear from you.
        Read what other customers say below, and tell us about your own experience with the form at the bottom of this page.
      </p>

      {/* What customers say */}
      <section className="mt-8" aria-labelledby="reviews-heading">
        <h2 id="reviews-heading" className="text-base font-semibold">What customers say</h2>
        {reviews.length > 0 ? (
          <>
            <div className="mt-3 bg-white rounded-2xl border border-gray-100 p-5 sm:p-6 shadow-sm flex items-center gap-5">
              <div className="text-center">
                <p className="text-4xl font-bold tracking-tight tabular-nums">{reviewAverage.toFixed(1)}</p>
                <p className="text-xs text-gray-400 mt-0.5">out of 5</p>
              </div>
              <div className="border-l border-gray-100 pl-5">
                <Stars rating={reviewAverage} />
                <p className="mt-1.5 text-sm text-gray-500">
                  Based on {reviews.length} customer review{reviews.length === 1 ? "" : "s"}
                </p>
              </div>
            </div>
            <ul className="mt-4 space-y-3">
              {reviews.map((r) => (
                <li key={r.id} className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <Stars rating={r.rating} />
                    <time className="text-xs text-gray-400" dateTime={r.createdAt}>{dateFmt.format(new Date(r.createdAt))}</time>
                  </div>
                  <p className="mt-2 text-sm text-gray-700 leading-relaxed whitespace-pre-line">{r.message}</p>
                  <p className="mt-2 text-xs font-medium text-gray-500">{shortName(r.name)}</p>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="mt-3 bg-white rounded-2xl border border-gray-100 p-5 sm:p-6 shadow-sm">
            <p className="text-sm text-gray-500 leading-relaxed">
              We&apos;re a new store, so customer reviews will appear here as orders arrive. Ordered from us?
              Be one of the first to share your experience using the form below.
            </p>
          </div>
        )}
      </section>

      {totalRatings > 0 && (
        <section className="mt-8" aria-labelledby="product-ratings-heading">
          <h2 id="product-ratings-heading" className="text-base font-semibold">Product ratings</h2>
          <p className="mt-1 text-sm text-gray-500">
            {productAverage.toFixed(1)} out of 5 from {totalRatings.toLocaleString()} rating{totalRatings === 1 ? "" : "s"} across {rated.length} product{rated.length === 1 ? "" : "s"}.
          </p>
          <div className="mt-3 bg-white rounded-2xl border border-gray-100 divide-y divide-gray-100 shadow-sm">
            {rated.map((s) => (
              <Link key={s.id} href={productPath(s.id)} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-gray-50 transition-colors">
                <span className="min-w-0">
                  <span className="block text-[11px] text-gray-400 uppercase tracking-wider font-medium">{s.brand}</span>
                  <span className="block text-sm font-medium truncate">{s.name}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <Stars rating={s.rating} />
                  <span className="text-sm font-semibold tabular-nums">{s.rating.toFixed(1)}</span>
                  <span className="text-xs text-gray-400 tabular-nums">({s.reviewCount.toLocaleString()})</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Leave feedback */}
      <section className="mt-8 bg-white rounded-2xl border border-gray-100 p-5 sm:p-6 shadow-sm" aria-labelledby="share-heading">
        <h2 id="share-heading" className="text-base font-semibold">Share your experience</h2>
        <p className="mt-1 mb-5 text-sm text-gray-500 leading-relaxed">
          Tell us how your order went: the pair, the fit and the delivery. Compliments, complaints and ideas are all welcome.
        </p>
        <FeedbackForm />
      </section>

      {/* How feedback is handled */}
      <section className="mt-8" aria-labelledby="how-heading">
        <h2 id="how-heading" className="text-base font-semibold">How we handle your feedback</h2>
        <ul className="mt-3 space-y-2 text-sm text-gray-500 leading-relaxed list-disc pl-5">
          <li>Every message is read by our team, and we reply within one working day if you asked us something or had a problem.</li>
          <li>Reviews are published whether they are positive or negative. We only hold back spam, offensive language or personal details such as phone numbers.</li>
          <li>We show your first name and last initial, never your email address or order number.</li>
          <li>
            Problem with an order? See our <Link href="/delivery-returns" className="underline hover:text-gray-900">delivery and returns policy</Link> or{" "}
            <Link href="/contact" className="underline hover:text-gray-900">contact us</Link> directly: email{" "}
            <a href="mailto:boatengkissibenjamin@gmail.com" className="underline hover:text-gray-900">boatengkissibenjamin@gmail.com</a> or call/WhatsApp{" "}
            <a href="tel:+233556600144" className="underline hover:text-gray-900">+233 55 660 0144</a>.
          </li>
        </ul>
      </section>
    </div>
  );
}
