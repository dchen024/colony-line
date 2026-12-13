import Link from "next/link";
import type { StaffUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/roles";
import { logoutAction } from "./actions";
import { Toaster } from "react-hot-toast";

/** Header + nav shared by the dashboard pages. */
export function StaffShell({ user, active, children }: { user: StaffUser; active: "queue" | "people" | "live"; children: React.ReactNode }) {
  const tab = (href: string, label: string, on: boolean) => (
    <Link
      href={href}
      className={`rounded-full px-3 py-1.5 text-sm font-medium ${on ? "bg-emerald-800 text-white" : "text-stone-600 hover:bg-stone-200"}`}
    >
      {label}
    </Link>
  );
  return (
    <div className="min-h-full flex-1 bg-stone-100 text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className={`mx-auto flex flex-wrap items-center gap-3 px-4 py-3 ${active === "live" ? "max-w-7xl" : "max-w-5xl"}`}>
          <div className="mr-2 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-700 text-white">🐾</span>
            <span className="font-semibold">Colony Line</span>
          </div>
          <nav className="flex gap-1">
            {tab("/staff", "Review queue", active === "queue")}
            {tab("/staff/live", "Live ops", active === "live")}
            {user.role === "admin" && tab("/admin/people", "People", active === "people")}
            <Link href="/simulator" className="rounded-full px-3 py-1.5 text-sm text-stone-600 hover:bg-stone-200">
              Simulator ↗
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="text-stone-600">
              {user.name} · {ROLE_LABELS[user.role]}
            </span>
            <form action={logoutAction}>
              <button className="rounded-full border border-stone-300 px-3 py-1 text-stone-700 hover:bg-stone-100">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main className={`mx-auto px-4 py-6 ${active === "live" ? "max-w-7xl" : "max-w-5xl"}`}>{children}</main>
      <Toaster position="top-right" toastOptions={{ className: "!rounded-2xl !text-sm" }} />
    </div>
  );
}
