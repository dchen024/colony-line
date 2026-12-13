import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { db, schema } from "@/db/client";
import { StaffShell } from "@/app/staff/shell";
import { currentStaff } from "@/lib/auth";
import { displayPhone } from "@/lib/phone";
import { ROLE_LABELS, ROLES } from "@/lib/roles";
import { updatePerson } from "./actions";
import { InviteForm } from "./invite-form";
import { AutoRefresh } from "@/app/staff/auto-refresh";

export const metadata: Metadata = { title: "People · Colony Line" };

export default function PeoplePage() {
  return (
    <Suspense fallback={<p className="p-8 text-stone-500">Loading…</p>}>
      <People />
    </Suspense>
  );
}

const STATUS_STYLE: Record<string, string> = {
  active: "bg-emerald-100 text-emerald-800",
  invited: "bg-amber-100 text-amber-800",
  suspended: "bg-stone-200 text-stone-600",
};

async function People() {
  const user = await currentStaff();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/staff");

  const d = db();
  const people = await d.select().from(schema.people).orderBy(asc(schema.people.role), asc(schema.people.name));
  const links = await d.select({ phone: schema.telegramLinks.phone }).from(schema.telegramLinks);
  const onTelegram = new Set(links.map((l) => l.phone));

  return (
    <StaffShell user={user} active="people">
      <div className="mb-1 flex items-center justify-between"><h1 className="text-2xl font-semibold">People</h1><AutoRefresh /></div>
      <p className="mb-4 text-sm text-stone-500">Invite by phone number and give each person a role. Roles decide what the assistant will do and show for them.</p>

      <InviteForm />

      <div className="mt-6 overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Phone</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Last active</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {people.map((p) => {
              const self = p.id === user.id;
              const formId = `person-${p.id}`;
              return (
                <tr key={p.id} className="align-middle">
                  <td className="px-3 py-2">
                    <input form={formId} name="name" defaultValue={p.name} className="w-40 rounded border border-transparent px-1 py-0.5 hover:border-stone-300 focus:border-emerald-600" />
                    {self && <span className="ml-1 text-xs text-stone-400">(you)</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-stone-600">
                    {displayPhone(p.phone)}
                    {onTelegram.has(p.phone) && <span className="ml-1 rounded bg-sky-100 px-1 text-[10px] text-sky-700">Telegram</span>}
                  </td>
                  <td className="px-3 py-2">
                    <select form={formId} name="role" defaultValue={p.role} disabled={self} className="rounded border border-stone-300 px-2 py-1 disabled:opacity-60">
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <select
                      form={formId}
                      name="status"
                      defaultValue={p.status}
                      disabled={self}
                      className={`rounded px-2 py-1 text-xs font-medium ${STATUS_STYLE[p.status]} disabled:opacity-60`}
                    >
                      <option value="invited">invited</option>
                      <option value="active">active</option>
                      <option value="suspended">suspended</option>
                    </select>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-stone-500">{p.lastActiveAt ? p.lastActiveAt.toLocaleDateString() : "—"}</td>
                  <td className="px-3 py-2 text-right">
                    <form id={formId} action={updatePerson}>
                      <input type="hidden" name="id" value={p.id} />
                      <button className="rounded-full border border-stone-300 px-3 py-1 text-xs hover:bg-stone-100">Save</button>
                    </form>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </StaffShell>
  );
}
