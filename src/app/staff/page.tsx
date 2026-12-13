import { desc, eq, ne } from "drizzle-orm";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { db, schema } from "@/db/client";
import { currentStaff } from "@/lib/auth";
import { editableFields } from "@/lib/drafts";
import { ROLE_LABELS } from "@/lib/roles";
import { AutoRefresh } from "./auto-refresh";
import { DraftCard, type DraftView } from "./draft-card";
import { StaffShell } from "./shell";

export const metadata: Metadata = { title: "Review queue · Colony Line" };

export default function StaffPage() {
  return (
    <Suspense fallback={<p className="p-8 text-slate-500">Loading…</p>}>
      <Queue />
    </Suspense>
  );
}

function ago(date: Date): string {
  const s = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

async function Queue() {
  const user = await currentStaff();
  if (!user) redirect("/login");
  const d = db();

  // Coordinators each see the drafts that are theirs to review; admins see everything.
  const kinds: (typeof schema.draftKindEnum.enumValues)[number][] =
    user.role === "clinic_coordinator" ? ["intake"] : ["intake", "trap_night", "count", "warning", "assignment"];

  const pending = await d
    .select({ draft: schema.drafts, person: schema.people, place: schema.places })
    .from(schema.drafts)
    .leftJoin(schema.people, eq(schema.drafts.personId, schema.people.id))
    .leftJoin(schema.places, eq(schema.drafts.placeId, schema.places.id))
    .where(eq(schema.drafts.status, "pending"))
    .orderBy(desc(schema.drafts.createdAt))
    .limit(50);

  const reviewed = await d
    .select({ draft: schema.drafts, reviewer: schema.people })
    .from(schema.drafts)
    .leftJoin(schema.people, eq(schema.drafts.reviewedBy, schema.people.id))
    .where(ne(schema.drafts.status, "pending"))
    .orderBy(desc(schema.drafts.reviewedAt))
    .limit(8);

  const views: DraftView[] = pending
    .filter((r) => kinds.includes(r.draft.kind))
    .map(({ draft, person, place }) => {
      const p = draft.payload as Record<string, unknown>;
      const pin = p.pin as { lat: number; lng: number } | null | undefined;
      return {
        id: draft.id,
        kind: draft.kind,
        channel: draft.channel,
        sender: person?.name ?? "Unknown number",
        senderRole: person ? ROLE_LABELS[person.role] : "Public",
        verified: !!person,
        site: place?.label ?? (typeof p.site === "string" ? p.site : null),
        createdAgo: ago(draft.createdAt),
        urgent: p.urgent === true,
        pin: pin && typeof pin.lat === "number" ? pin : null,
        photos: Array.isArray(p.photos) ? (p.photos as unknown[]).filter((k): k is string => typeof k === "string") : [],
        fields: editableFields(p),
      };
    })
    .sort((a, b) => Number(b.urgent) - Number(a.urgent));

  return (
    <StaffShell user={user} active="queue">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold">Review queue</h1>
          <p className="text-sm text-slate-500">
            Everything the assistant saved from Telegram and the simulator. Nothing is official until you accept it.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <AutoRefresh />
          <span className="rounded-full bg-white px-3 py-1 text-sm text-slate-600 shadow-sm"><span className="font-display font-semibold">{views.length}</span> waiting</span>
        </div>
      </div>

      {views.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
          All caught up. New reports show up here within about 2 seconds.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {views.map((v) => (
            <DraftCard key={v.id} draft={v} />
          ))}
        </div>
      )}

      {reviewed.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-semibold text-slate-500">Recently reviewed</h2>
          <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white text-sm">
            {reviewed.map(({ draft, reviewer }) => (
              <li key={draft.id} className="flex items-center gap-2 px-4 py-2">
                <span className={draft.status === "rejected" ? "text-slate-400" : "text-oak-700"}>
                  {draft.status === "rejected" ? "✕" : "✓"}
                </span>
                <span className="capitalize">{draft.kind.replace("_", " ")}</span>
                <span className="text-slate-400">
                  {draft.status} by {reviewer?.name ?? "someone"} · {draft.reviewedAt ? ago(draft.reviewedAt) : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </StaffShell>
  );
}
