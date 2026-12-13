"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Step = { kind: string; label: string; status: "running" | "done" | "blocked" | "error"; ms?: number; detail?: string };
type Run = {
  id: number;
  channel: string;
  role: string;
  actorName: string | null;
  input: string;
  status: string;
  steps: Step[];
  reply: string | null;
  tokensIn: number;
  tokensOut: number;
  startedAt: string;
  finishedAt: string | null;
};
type Event = {
  id: number;
  at: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown> | null;
  actorName: string | null;
  actorRole: string | null;
};
type Counters = {
  runs_today: number;
  drafts_pending: number;
  paid_bookings: number;
  paid_cents: number;
  refunds_pending: number;
  refunds_done: number;
  tokens_today: number;
  blocked_today: number;
};
type Live = { runs: Run[]; events: Event[]; counters: Counters };

const CHANNEL: Record<string, string> = { telegram: "Telegram", whatsapp: "WhatsApp", web: "Simulator", phone: "Phone", sms: "SMS" };
const ROLE: Record<string, string> = {
  public: "Public",
  caretaker: "Caretaker",
  trapper: "Trapper",
  trapping_coordinator: "Trapping coord.",
  clinic_coordinator: "Clinic coord.",
  admin: "Admin",
};
const STEP_ICON: Record<string, string> = { received: "📩", identified: "🪪", keyword: "⌨️", model: "🧠", tool: "🛠", reply: "💬" };

const money = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" });
const toolName = (s: string) => s.replace(/_/g, " ");

/** Icon + sentence for an audit-log action. */
function describe(e: Event): { icon: string; text: string; tone: "ok" | "money" | "warn" | "info" } {
  const who = e.actorName ? `${e.actorName}` : "Someone";
  const d = e.details ?? {};
  const kind = e.action.startsWith("draft.created.") ? e.action.slice("draft.created.".length).replace("_", " ") : null;
  if (kind) return { icon: "📝", text: `Draft created: ${kind} (#${e.targetId})`, tone: "info" };
  switch (e.action) {
    case "draft.accepted":
    case "draft.edited_and_accepted":
      return { icon: "✅", text: `${who} accepted draft #${e.targetId}${e.action.includes("edited") ? " (edited)" : ""}`, tone: "ok" };
    case "draft.rejected":
      return { icon: "✕", text: `${who} rejected draft #${e.targetId}`, tone: "info" };
    case "booking.held":
      return { icon: "⏳", text: `Spots held: ${d.cats} cat${Number(d.cats) > 1 ? "s" : ""} on ${d.date}, ${money(Number(d.amount ?? 0))} checkout sent`, tone: "info" };
    case "booking.confirmed":
      return { icon: "💳", text: `Payment received, booking #${e.targetId} confirmed`, tone: "money" };
    case "whop.payment.succeeded":
      return { icon: "🟣", text: `Whop webhook: payment.succeeded${e.targetId ? ` (booking #${e.targetId})` : ""}`, tone: "money" };
    case "whop.refund.created":
      return { icon: "🟣", text: `Whop webhook: refund.created`, tone: "money" };
    case "booking.refunded":
      return { icon: "💸", text: `Refund issued for booking #${e.targetId}`, tone: "money" };
    case "booking.cancelled":
      return { icon: "🗑", text: `${who} cancelled booking #${e.targetId}${d.refundQueued ? ", refund queued" : d.refundedNow ? ", refunded" : ""}`, tone: "warn" };
    case "booking.checked_in":
      return { icon: "🐈", text: `Booking #${e.targetId} checked in`, tone: "ok" };
    case "dashboard.signed_in":
      return { icon: "🔐", text: `${who} signed in to the dashboard`, tone: "info" };
    case "person.invited":
      return { icon: "👤", text: `${who} invited a new ${String(d.role ?? "person").replace("_", " ")}`, tone: "info" };
    case "person.activated":
      return { icon: "👋", text: `${who} joined (invite activated)`, tone: "ok" };
    case "person.updated":
      return { icon: "👤", text: `${who} updated a person's access`, tone: "info" };
    case "telegram.linked":
      return { icon: "📱", text: `Telegram account linked (${String(d.role ?? "").replace("_", " ")})`, tone: "info" };
    case "site.briefing":
      return { icon: "🗺", text: `${who} pulled a site briefing`, tone: "info" };
    case "assignment.set":
      return { icon: "📌", text: `${who} assigned ${d.trapper ?? "a trapper"} to a site`, tone: "ok" };
    case "clinic.blocked":
      return { icon: "🚫", text: `${who} blocked clinic day ${e.targetId}`, tone: "warn" };
    case "seed":
      return { icon: "🌱", text: "Demo data seeded", tone: "info" };
    default:
      return { icon: "•", text: e.action.replace(/[._]/g, " "), tone: "info" };
  }
}

const TONE = {
  ok: "border-l-emerald-500",
  money: "border-l-violet-500",
  warn: "border-l-amber-500",
  info: "border-l-stone-300",
};

function StepChip({ step }: { step: Step }) {
  const style =
    step.status === "running"
      ? "border-sky-300 bg-sky-50 text-sky-800 animate-pulse"
      : step.status === "blocked"
        ? "border-red-300 bg-red-50 text-red-800"
        : step.status === "error"
          ? "border-amber-300 bg-amber-50 text-amber-800"
          : "border-emerald-200 bg-emerald-50 text-emerald-900";
  const icon = step.status === "blocked" ? "⛔" : STEP_ICON[step.kind] ?? "•";
  return (
    <span
      title={step.detail ?? undefined}
      className={`animate-slide-in inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${style}`}
    >
      <span>{icon}</span>
      <span>{step.kind === "tool" ? toolName(step.label) : step.label}</span>
      {step.status === "running" ? <span className="text-sky-500">…</span> : step.ms ? <span className="opacity-60">{(step.ms / 1000).toFixed(1)}s</span> : null}
    </span>
  );
}

function RunCard({ run, isNew }: { run: Run; isNew: boolean }) {
  const [open, setOpen] = useState(false);
  const running = run.status === "running";
  const blocked = run.steps.some((s) => s.status === "blocked");
  const total = run.finishedAt ? (new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime()) / 1000 : null;
  return (
    <div
      className={`${isNew ? "animate-slide-in" : ""} rounded-2xl border bg-white p-3 shadow-sm ${
        running ? "border-sky-300 ring-2 ring-sky-100" : blocked ? "border-red-200" : "border-stone-200"
      }`}
    >
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 text-left">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${running ? "animate-pulse bg-sky-500" : run.status === "error" ? "bg-amber-500" : blocked ? "bg-red-500" : "bg-emerald-500"}`} />
        <span className="text-xs font-semibold text-stone-800">{run.actorName ?? "Unknown number"}</span>
        <span className="rounded-full bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">{ROLE[run.role] ?? run.role}</span>
        <span className="rounded-full bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">{CHANNEL[run.channel] ?? run.channel}</span>
        <span className="ml-auto text-[10px] text-stone-400">
          {clock(run.startedAt)}
          {total !== null && ` · ${total.toFixed(1)}s`}
          {run.tokensIn + run.tokensOut > 0 && ` · ${(run.tokensIn + run.tokensOut).toLocaleString()} tok`}
        </span>
      </button>
      <p className="mt-1.5 line-clamp-2 text-sm text-stone-700">“{run.input}”</p>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {run.steps.map((s, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <span className="text-[10px] text-stone-300">→</span>}
            <StepChip step={s} />
          </span>
        ))}
        {running && <span className="ml-1 text-[11px] text-sky-600">working…</span>}
      </div>
      {open && (
        <div className="mt-2 space-y-1 rounded-xl bg-stone-50 p-2 text-xs text-stone-600">
          {run.steps
            .filter((s) => s.detail)
            .map((s, i) => (
              <div key={i}>
                <b>{s.kind === "tool" ? toolName(s.label) : s.label}:</b> {s.detail}
              </div>
            ))}
          {run.reply && (
            <div className="whitespace-pre-wrap">
              <b>Reply:</b> {run.reply}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
      <div className="text-[11px] font-medium uppercase tracking-wide text-stone-400">{label}</div>
      <div className="mt-0.5 text-2xl font-semibold tabular-nums text-stone-900">{value}</div>
      {hint && <div className="text-[11px] text-stone-400">{hint}</div>}
    </div>
  );
}

const FILTERS = [
  { id: "all", label: "All" },
  { id: "money", label: "💳 Payments" },
  { id: "ok", label: "✅ Records" },
  { id: "info", label: "📝 Activity" },
  { id: "warn", label: "⚠️ Changes" },
] as const;

export function LiveOps() {
  const router = useRouter();
  const [data, setData] = useState<Live | null>(null);
  const [online, setOnline] = useState(true);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const seenRuns = useRef<Set<number> | null>(null);
  const [newRuns, setNewRuns] = useState<Set<number>>(new Set());

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const res = await fetch("/api/staff/live", { cache: "no-store" });
        if (res.status === 401) return router.push("/login");
        if (res.ok) {
          const next: Live = await res.json();
          const ids = new Set(next.runs.map((r) => r.id));
          if (seenRuns.current) setNewRuns(new Set([...ids].filter((id) => !seenRuns.current!.has(id))));
          seenRuns.current = ids;
          setData(next);
          setOnline(true);
        }
      } catch {
        setOnline(false);
      }
      if (!stop) timer = setTimeout(tick, 1500);
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [router]);

  if (!data) return <p className="text-stone-500">Connecting to live feed…</p>;
  const c = data.counters;
  const events = data.events.map((e) => ({ e, d: describe(e) })).filter(({ d }) => filter === "all" || d.tone === filter);

  return (
    <div>
      <div className="mb-4 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Live ops</h1>
          <p className="text-sm text-stone-500">Every message the assistant handles, step by step, plus everything it changes.</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${online ? "bg-emerald-50 text-emerald-700" : "bg-stone-200 text-stone-500"}`}>
          <span className={`h-2 w-2 rounded-full ${online ? "animate-pulse bg-emerald-500" : "bg-stone-400"}`} />
          {online ? "Live" : "Reconnecting…"}
        </span>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-6">
        <Stat label="Messages (24h)" value={c.runs_today} />
        <Stat label="Drafts waiting" value={c.drafts_pending} />
        <Stat label="Paid bookings" value={c.paid_bookings} hint={`${money(c.paid_cents)} via Whop`} />
        <Stat label="Refunds" value={c.refunds_done} hint={c.refunds_pending ? `${c.refunds_pending} queued` : "none queued"} />
        <Stat label="Blocked (24h)" value={c.blocked_today} hint="out-of-scope requests" />
        <Stat label="Tokens (24h)" value={c.tokens_today.toLocaleString()} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-500">Agent runs</h2>
          <div className="flex flex-col gap-2">
            {data.runs.length === 0 && <p className="text-sm text-stone-400">No messages yet. Send one from Telegram or the simulator.</p>}
            {data.runs.map((r) => (
              <RunCard key={r.id} run={r} isNew={newRuns.has(r.id)} />
            ))}
          </div>
        </section>

        <section>
          <div className="mb-2 flex flex-wrap items-center gap-1">
            <h2 className="mr-2 text-sm font-semibold uppercase tracking-wide text-stone-500">Event stream</h2>
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`rounded-full px-2 py-0.5 text-[11px] ${filter === f.id ? "bg-emerald-800 text-white" : "bg-white text-stone-600 hover:bg-stone-200"}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <ul className="flex flex-col gap-1.5">
            {events.map(({ e, d }) => (
              <li key={e.id} className={`animate-slide-in flex items-start gap-2 rounded-lg border border-l-4 border-stone-200 bg-white px-3 py-2 text-sm shadow-sm ${TONE[d.tone]}`}>
                <span>{d.icon}</span>
                <span className="flex-1 text-stone-700">{d.text}</span>
                <span className="shrink-0 text-[10px] text-stone-400">{clock(e.at)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
