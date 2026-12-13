"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";

type Latest = { id: number; kind: string; channel: string; sender: string; site: string | null; urgent: boolean } | null;

const KIND: Record<string, string> = {
  intake: "📝 New cat report",
  trap_night: "🪤 New trap night",
  count: "🔢 New cat count",
  warning: "⚠️ New site warning",
  assignment: "📌 New assignment",
};
const CHANNEL: Record<string, string> = { telegram: "Telegram", whatsapp: "WhatsApp", web: "the simulator", phone: "the phone line", sms: "SMS" };

/**
 * Live updates: check a tiny version endpoint every 2 seconds and re-render the page
 * only when something changed. New drafts pop a toast. Skips refreshes while typing.
 */
export function AutoRefresh({ intervalMs = 2000 }: { intervalMs?: number }) {
  const router = useRouter();
  const version = useRef<string | null>(null);
  const lastDraftId = useRef<number | null>(null);
  const [status, setStatus] = useState<"live" | "offline">("live");

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch("/api/staff/version", { cache: "no-store" });
          if (res.status === 401) {
            router.refresh(); // session ended: the page redirects to /login
          } else if (res.ok) {
            const data: { version: string; latest: Latest } = await res.json();
            setStatus("live");

            const latest = data.latest;
            if (latest && lastDraftId.current !== null && latest.id > lastDraftId.current) {
              const title = latest.urgent ? "🚨 Urgent: hurt cat reported" : (KIND[latest.kind] ?? "New draft");
              const description = `From ${latest.sender} on ${CHANNEL[latest.channel] ?? latest.channel}${latest.site ? ` · ${latest.site}` : ""}`;
              toast.custom(
                (t) => (
                  <div
                    className={`flex w-80 items-start gap-3 rounded-2xl border bg-white p-3 shadow-lg transition-all ${
                      t.visible ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0"
                    } ${latest.urgent ? "border-red-300" : "border-stone-200"}`}
                  >
                    <div className="flex-1">
                      <div className={`text-sm font-semibold ${latest.urgent ? "text-red-700" : "text-stone-900"}`}>{title}</div>
                      <div className="mt-0.5 text-xs text-stone-500">{description}</div>
                    </div>
                    <button
                      onClick={() => {
                        window.scrollTo({ top: 0, behavior: "smooth" });
                        toast.dismiss(t.id);
                      }}
                      className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-medium text-white"
                    >
                      View
                    </button>
                    <button onClick={() => toast.dismiss(t.id)} className="text-stone-400 hover:text-stone-600" aria-label="Close">
                      ✕
                    </button>
                  </div>
                ),
                { duration: latest.urgent ? 15000 : 6000 },
              );
            }
            if (latest) lastDraftId.current = latest.id;
            else if (lastDraftId.current === null) lastDraftId.current = 0;

            const el = document.activeElement;
            const typing = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
            if (version.current !== null && data.version !== version.current && !typing) router.refresh();
            if (!typing || version.current === null) version.current = data.version;
          }
        } catch {
          setStatus("offline");
        }
      }
      if (!stopped) timer = setTimeout(tick, intervalMs);
    };

    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [router, intervalMs]);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
        status === "live" ? "bg-emerald-50 text-emerald-700" : "bg-stone-200 text-stone-500"
      }`}
      title="Updates within about 2 seconds"
    >
      <span className={`h-2 w-2 rounded-full ${status === "live" ? "animate-pulse bg-emerald-500" : "bg-stone-400"}`} />
      {status === "live" ? "Live" : "Reconnecting…"}
    </span>
  );
}
