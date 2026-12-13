"use client";

import { useActionState } from "react";
import { ROLE_LABELS, ROLES } from "@/lib/roles";
import { type PeopleResult, invitePerson } from "./actions";

const BOT = "https://t.me/ffsc_colony_line_bot";

export function InviteForm() {
  const [result, action, pending] = useActionState<PeopleResult, FormData>(invitePerson, null);
  return (
    <form action={action} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <h2 className="font-semibold">Invite someone</h2>
      <p className="text-sm text-stone-500">Only invited numbers get a volunteer or staff assistant. Everyone else gets the public one.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <input name="phone" required placeholder="Phone, e.g. (707) 555-1234" className="rounded-lg border border-stone-300 px-3 py-2 text-sm" />
        <input name="name" required placeholder="Name" className="rounded-lg border border-stone-300 px-3 py-2 text-sm" />
        <select name="role" defaultValue="trapper" className="rounded-lg border border-stone-300 px-3 py-2 text-sm">
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
        <button disabled={pending} className="rounded-full bg-emerald-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
          {pending ? "Inviting…" : "Invite"}
        </button>
      </div>
      {result && <p className={`mt-2 text-sm ${result.ok ? "text-emerald-700" : "text-red-700"}`}>{result.message}</p>}
      {result?.ok && (
        <div className="mt-2 rounded-lg bg-stone-50 p-3 text-sm text-stone-700">
          <div className="mb-1 text-xs font-medium uppercase tracking-wide text-stone-400">Invite message to send them</div>
          You&apos;re invited to FFSC Colony Line. Open {BOT}, tap Start, then tap &quot;Share my phone number&quot; to sign in.
        </div>
      )}
    </form>
  );
}
