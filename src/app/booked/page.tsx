import type { Metadata } from "next";

export const metadata: Metadata = { title: "Payment received · Colony Line" };

/** Where Whop sends people after paying. The confirmation itself arrives as a message. */
export default function BookedPage() {
  return (
    <div className="flex min-h-full flex-1 items-center justify-center bg-fog px-4 py-16 text-slate-900">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-oak-700 text-3xl text-white">✓</div>
        <h1 className="font-display text-2xl font-semibold">Thanks, payment received</h1>
        <p className="mt-2 text-slate-600">
          Your clinic booking is confirmed. You&apos;ll get a confirmation message in your chat with FFSC Colony Line in a few seconds.
        </p>
        <p className="mt-6 text-xs text-slate-400">Demo payment through Whop&apos;s sandbox. No real money moved.</p>
      </div>
    </div>
  );
}
