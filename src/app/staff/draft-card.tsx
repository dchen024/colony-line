"use client";

import { useActionState, useEffect } from "react";
import toast from "react-hot-toast";
import { type ActionResult, acceptAction, rejectAction } from "./actions";

export type DraftView = {
  id: number;
  kind: string;
  channel: string;
  sender: string;
  senderRole: string;
  verified: boolean;
  site: string | null;
  createdAgo: string;
  urgent: boolean;
  pin: { lat: number; lng: number } | null;
  photos: string[];
  fields: [string, string | number | boolean | null][];
};

const KIND: Record<string, { icon: string; label: string }> = {
  intake: { icon: "📝", label: "Cat report" },
  trap_night: { icon: "🪤", label: "Trap night" },
  count: { icon: "🔢", label: "Cat count" },
  warning: { icon: "⚠️", label: "Site warning" },
  assignment: { icon: "📌", label: "Assignment" },
};

const CHANNEL: Record<string, string> = { telegram: "Telegram", whatsapp: "WhatsApp", web: "Simulator", phone: "📞 Phone", sms: "SMS" };

const label = (key: string) => { const s = key.replace(/_/g, " "); return s.charAt(0).toUpperCase() + s.slice(1); };

export function DraftCard({ draft }: { draft: DraftView }) {
  const [accepted, accept, accepting] = useActionState<ActionResult, FormData>(acceptAction, null);
  const [rejected, reject, rejecting] = useActionState<ActionResult, FormData>(rejectAction, null);
  const result = accepted ?? rejected;
  const done = result?.ok;

  useEffect(() => {
    if (accepted) (accepted.ok ? toast.success : toast.error)(accepted.ok ? `Accepted. ${accepted.message}` : `Couldn't accept: ${accepted.message}`);
  }, [accepted]);
  useEffect(() => {
    if (rejected) (rejected.ok ? toast : toast.error)(rejected.ok ? "Rejected." : `Couldn't reject: ${rejected.message}`, rejected.ok ? { icon: "✕" } : undefined);
  }, [rejected]);
  const k = KIND[draft.kind] ?? { icon: "•", label: draft.kind };

  if (done) {
    return (
      <div className="rounded-2xl border border-oak-200 bg-oak-50 px-4 py-3 text-sm text-oak-900">
        ✓ {result.message}
      </div>
    );
  }

  return (
    <form className={`rounded-2xl border bg-white p-4 shadow-sm ${draft.urgent ? "border-red-300 ring-2 ring-red-100" : "border-slate-200"}`}>
      <input type="hidden" name="draftId" value={draft.id} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xl">{k.icon}</span>
        <span className="font-semibold">{k.label}</span>
        {draft.site && <span className="text-slate-500">· {draft.site}</span>}
        {draft.urgent && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">URGENT: hurt cat</span>}
        <span className="ml-auto text-xs text-slate-400">{draft.createdAgo}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{CHANNEL[draft.channel] ?? draft.channel}</span>
        <span className={`rounded-full px-2 py-0.5 ${draft.verified ? "bg-oak-100 text-oak-800" : "bg-amber-100 text-amber-800"}`}>
          {draft.verified ? "✓ " : ""}
          {draft.sender} · {draft.senderRole}
        </span>
        {draft.pin && (
          <a
            className="rounded-full bg-sky-100 px-2 py-0.5 text-sky-800 hover:underline"
            href={`https://www.openstreetmap.org/?mlat=${draft.pin.lat}&mlon=${draft.pin.lng}#map=17/${draft.pin.lat}/${draft.pin.lng}`}
            target="_blank"
            rel="noreferrer"
          >
            📍 pin
          </a>
        )}
      </div>

      {draft.photos.length > 0 && (
        <div className="mt-3 flex gap-2">
          {draft.photos.map((key) => (
            <a key={key} href={`/api/photos/${key}`} target="_blank" rel="noreferrer" className="block">
              {/* eslint-disable-next-line @next/next/no-img-element -- private, auth-gated image route */}
              <img src={`/api/photos/${key}`} alt="Photo sent with this report" className="h-28 w-28 rounded-xl object-cover ring-1 ring-slate-200" />
            </a>
          ))}
        </div>
      )}

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {draft.fields.map(([key, value]) =>
          typeof value === "boolean" ? (
            <label key={key} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <input type="hidden" name={`b_${key}`} value={String(value)} />
              <input type="checkbox" name={`f_${key}`} defaultChecked={value} value="true" />
              <span className="capitalize text-slate-600">{label(key)}</span>
            </label>
          ) : (
            <label key={key} className="flex flex-col gap-0.5 rounded-lg bg-slate-50 px-3 py-1.5">
              <span className="text-[11px] font-medium text-slate-400">{label(key)}</span>
              <input type="hidden" name={`o_${key}`} value={value === null ? "" : String(value)} />
              <input
                name={`f_${key}`}
                defaultValue={value === null ? "" : String(value)}
                inputMode={typeof value === "number" ? "numeric" : undefined}
                className="bg-transparent text-sm outline-none focus:text-oak-900"
                placeholder="—"
              />
            </label>
          ),
        )}
      </div>

      {result && !result.ok && <p className="mt-2 text-sm text-red-700">{result.message}</p>}

      <div className="mt-3 flex gap-2">
        <button
          formAction={accept}
          disabled={accepting || rejecting}
          className="rounded-full bg-oak-700 px-4 py-2 text-sm font-medium text-white hover:bg-oak-800 disabled:opacity-50"
        >
          {accepting ? "Saving…" : "Accept"}
        </button>
        <button
          formAction={reject}
          disabled={accepting || rejecting}
          className="rounded-full border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          Reject
        </button>
        <span className="self-center text-xs text-slate-400">Edit any field before accepting.</span>
      </div>
    </form>
  );
}
