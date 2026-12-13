import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Sign in · Colony Line" };

export default function LoginPage() {
  return (
    <div className="flex min-h-full flex-1 items-center justify-center bg-stone-100 px-4 py-16 text-stone-900">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-sm">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-700 text-2xl text-white">🐾</div>
        <h1 className="text-2xl font-semibold">Coordinator sign-in</h1>
        <p className="mt-2 text-stone-600">No passwords. Your phone number is your account.</p>
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-stone-700">
          <li>
            Message <b>LOGIN</b> to the assistant on{" "}
            <a className="text-emerald-700 underline" href="https://t.me/ffsc_colony_line_bot">
              Telegram
            </a>{" "}
            (signed in with your invited number).
          </li>
          <li>Open the link it sends back. It works once, for 10 minutes.</li>
        </ol>
        <div className="mt-6 rounded-xl bg-stone-50 p-4 text-sm text-stone-600">
          <b>Judges:</b> in the{" "}
          <Link href="/simulator" className="text-emerald-700 underline">
            simulator
          </Link>
          , message as <i>Sam Ortega · Trapping coordinator</i> and send <b>LOGIN</b> to open the dashboard with demo data.
        </div>
        <p className="mt-4 text-xs text-stone-400">If a link didn&apos;t work, it probably expired or was already used. Send LOGIN again.</p>
      </div>
    </div>
  );
}
