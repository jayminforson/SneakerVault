"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useAdminAuth } from "@/hooks/use-admin-auth";

interface Feedback {
  id: number;
  name: string;
  email: string;
  orderRef: string | null;
  rating: number;
  message: string;
  published: boolean;
  createdAt: string;
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

// Admin → Feedback: everything customers sent from /feedback. Nothing shows on
// the public page until it is approved here.
export default function AdminFeedbackPage() {
  const { authenticated, logout } = useAdminAuth();
  const [items, setItems] = useState<Feedback[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/feedback").catch(() => null);
    if (!res?.ok) { setError("Could not load feedback."); return; }
    setItems(await res.json());
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [authenticated, load]);

  const setPublished = async (f: Feedback, published: boolean) => {
    setBusy(f.id);
    const res = await fetch("/api/feedback", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: f.id, published }) }).catch(() => null);
    setBusy(null);
    if (!res?.ok) { setError("Could not update that review."); return; }
    setItems((list) => list?.map((x) => (x.id === f.id ? { ...x, published } : x)) ?? null);
  };

  const remove = async (f: Feedback) => {
    if (!window.confirm(`Delete this feedback from ${f.name}? This cannot be undone.`)) return;
    setBusy(f.id);
    const res = await fetch(`/api/feedback?id=${f.id}`, { method: "DELETE" }).catch(() => null);
    setBusy(null);
    if (!res?.ok) { setError("Could not delete that review."); return; }
    setItems((list) => list?.filter((x) => x.id !== f.id) ?? null);
  };

  if (!authenticated) return <div className="min-h-screen bg-gray-50" />;

  const waiting = items?.filter((f) => !f.published).length ?? 0;

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/" className="text-sm text-gray-500 hover:text-gray-900 transition-colors">View Store</Link>
            <span className="text-gray-300">|</span>
            <div className="flex items-center gap-2.5">
              <Image unoptimized src="/logo-light.png" alt="SneakerVault" width={32} height={32} className="h-8 w-8 rounded-lg object-cover" />
              <h1 className="text-sm font-semibold text-gray-900">SneakerVault Admin</h1>
            </div>
          </div>
          <button onClick={logout} className="text-sm text-gray-500 hover:text-gray-900">Log out</button>
        </div>
      </header>

      <div className="bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex gap-6">
          <Link href="/admin/dashboard" className="py-3 text-sm text-gray-500 hover:text-gray-900 border-b-2 border-transparent transition-colors">Sneakers</Link>
          <Link href="/admin/orders" className="py-3 text-sm text-gray-500 hover:text-gray-900 border-b-2 border-transparent transition-colors">Orders</Link>
          <span className="py-3 text-sm font-semibold text-gray-900 border-b-2 border-black">Feedback</span>
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Customer feedback</h2>
            <p className="text-sm text-gray-500">Approve a review to show it on the public <Link href="/feedback" className="underline">Customer Feedback</Link> page. Emails and order numbers are never shown.</p>
          </div>
          {items && <p className="text-sm text-gray-500">{items.length} total · {waiting} waiting for approval</p>}
        </div>

        {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

        {!items ? (
          <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-28 skeleton rounded-xl" />)}</div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-sm text-gray-500">
            No feedback yet. When customers use the form on the Customer Feedback page, it appears here and you get an email.
          </div>
        ) : (
          <ul className="space-y-3">
            {items.map((f) => (
              <li key={f.id} className="bg-white rounded-xl border border-gray-200 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-amber-500 tracking-wider" aria-label={`${f.rating} out of 5 stars`}>{"★".repeat(f.rating)}<span className="text-gray-200">{"★".repeat(5 - f.rating)}</span></p>
                    <p className="mt-1 text-sm font-semibold text-gray-900">{f.name} <span className="font-normal text-gray-500">· <a href={`mailto:${f.email}`} className="underline">{f.email}</a></span></p>
                    <p className="text-xs text-gray-400">{dateFmt.format(new Date(f.createdAt))}{f.orderRef ? ` · Order ${f.orderRef}` : ""}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${f.published ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"}`}>
                    {f.published ? "Shown on site" : "Waiting for approval"}
                  </span>
                </div>
                <p className="mt-3 text-sm text-gray-700 whitespace-pre-line">{f.message}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {f.published ? (
                    <button disabled={busy === f.id} onClick={() => setPublished(f, false)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">Hide from site</button>
                  ) : (
                    <button disabled={busy === f.id} onClick={() => setPublished(f, true)} className="rounded-lg bg-black px-3 py-1.5 text-xs font-semibold text-white hover:bg-gray-800 disabled:opacity-50">Approve &amp; show</button>
                  )}
                  <a href={`mailto:${f.email}?subject=${encodeURIComponent("Re: your SneakerVault feedback")}`} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50">Reply by email</a>
                  <button disabled={busy === f.id} onClick={() => remove(f)} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50">Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
