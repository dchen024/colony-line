/**
 * Landing hero: one real message going through the agent loop, step by step.
 * Mirrors what Live Ops shows for a trapper's update. Plays once on load (CSS only).
 */

type Step = { icon: string; title: string; note: string; time: string; tone?: "tool" | "draft" };

const STEPS: Step[] = [
  { icon: "🪪", title: "Recognized Maria Lopez, trapper", note: "Invited by phone number. Can see her own sites only.", time: "0.1s" },
  { icon: "🧠", title: "Thinking", note: "A trap night at her site, and a safety warning", time: "1.2s" },
  { icon: "🛠", title: "my next site", note: "Mill Creek is assigned to Maria", time: "0.1s", tone: "tool" },
  { icon: "🛠", title: "log trap night", note: "3 set, 2 caught, 4 still seen", time: "0.1s", tone: "draft" },
  { icon: "🛠", title: "add warning", note: "Big dog next door, stay on the sidewalk side", time: "0.1s", tone: "draft" },
];

const d = (s: number) => ({ animationDelay: `${s}s` });

export function AgentLoopHero() {
  const start = 0.6;
  const gap = 0.45;
  const replyAt = start + STEPS.length * gap + 0.2;

  return (
    <div className="relative mx-auto w-full max-w-md lg:mx-0">
      <div className="rounded-[1.75rem] bg-white p-5 shadow-[0_20px_50px_-24px_rgba(30,42,58,0.35)] ring-1 ring-ink/10">
        <div className="mb-4 flex items-center gap-2 text-sm text-ink/60">
          <span className="h-2 w-2 rounded-full bg-oak-500" />
          Colony Line, handling one message
        </div>

        <div className="hero-step ml-auto w-[88%] rounded-2xl rounded-br-md bg-fog px-4 py-3 text-[15px] leading-snug" style={d(0.1)}>
          <div className="mb-1 text-xs text-ink/50">Maria on Telegram, 9:47 PM</div>
          set 3 last nite at mill creek got 2, saw 4 more. big dog next door
        </div>

        <ol className="relative mt-5 space-y-3 border-l-2 border-oak-200 pl-5">
          {STEPS.map((s, i) => (
            <li key={s.title} className="hero-step relative" style={d(start + i * gap)}>
              <span className="absolute -left-[1.95rem] top-0 flex h-6 w-6 items-center justify-center rounded-full bg-white text-sm ring-2 ring-oak-200">
                {s.icon}
              </span>
              <div className="flex items-baseline gap-2">
                <span className={`font-display font-semibold ${s.tone ? "text-oak-700" : "text-ink"}`}>{s.title}</span>
                {s.tone === "draft" && <span className="rounded-full bg-marigold-100 px-2 text-xs font-bold text-marigold-600">draft</span>}
                <span className="ml-auto text-xs tabular-nums text-ink/40">{s.time}</span>
              </div>
              <p className="text-sm text-ink/65">{s.note}</p>
            </li>
          ))}
        </ol>

        <div className="hero-step mt-5 w-[88%] rounded-2xl rounded-bl-md bg-oak-600 px-4 py-3 text-[15px] leading-snug text-white" style={d(replyAt)}>
          Got it: Mill Creek, last night, 3 set, 2 caught, 4 still seen. Dog warning flagged. Both are saved for Sam to review.
        </div>

        <div className="hero-step mt-4 flex items-center gap-2 rounded-xl bg-marigold-100 px-3 py-2 text-sm text-ink" style={d(replyAt + 0.5)}>
          <span aria-hidden>📝</span>
          <span>
            <b>2 drafts</b> waiting in the coordinator&apos;s review queue
          </span>
        </div>
      </div>
    </div>
  );
}
