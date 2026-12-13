"use client";

import Link from "next/link";
import { type CSSProperties, useCallback, useEffect, useState } from "react";
import { siClaude, siNetlify, siNextdotjs, siPostgresql, siTelegram } from "simple-icons";
import { EarTipMark } from "../ear-tip-mark";

/* ---------- brand marks ---------- */

type Icon = { path: string; hex: string; title: string };
const BRAND: Record<string, Icon & { color?: string }> = {
  netlify: { ...siNetlify, color: "#05BDBA" },
  telegram: { ...siTelegram },
  claude: { ...siClaude },
  nextjs: { ...siNextdotjs },
  postgres: { ...siPostgresql },
};

function Logo({ name, size = 28 }: { name: keyof typeof BRAND; size?: number }) {
  const b = BRAND[name];
  return (
    <svg role="img" aria-label={b.title} viewBox="0 0 24 24" width={size} height={size} fill={b.color ?? `#${b.hex}`}>
      <path d={b.path} />
    </svg>
  );
}

/** Whop and String have no entry in the open icon set: simple wordmark badges instead. */
function Wordmark({ name, bg, fg = "#fff" }: { name: string; bg: string; fg?: string }) {
  return (
    <span className="inline-flex h-7 items-center rounded-lg px-2.5 font-display text-sm font-bold" style={{ background: bg, color: fg }}>
      {name}
    </span>
  );
}

/* ---------- staggered entrance: each .s-item gets --i ---------- */
const I = (i: number) => ({ "--i": i }) as CSSProperties;

function Bubble({ who, text, i }: { who: string; text: string; i: number }) {
  return (
    <div className="s-item max-w-[19rem] rounded-2xl rounded-bl-md bg-white px-4 py-3 text-[15px] leading-snug shadow-sm ring-1 ring-ink/10" style={I(i)}>
      <div className="mb-0.5 flex items-center gap-1.5 text-xs text-ink/50">
        <Logo name="telegram" size={12} /> {who}
      </div>
      {text}
    </div>
  );
}

function Node({
  icon,
  title,
  sub,
  tone = "white",
  i,
}: {
  icon?: React.ReactNode;
  title: string;
  sub?: string;
  tone?: "white" | "ink" | "oak" | "marigold";
  i: number;
}) {
  const tones = {
    white: "bg-white text-ink ring-1 ring-ink/12",
    ink: "bg-ink text-chalk",
    oak: "bg-oak-600 text-white",
    marigold: "bg-marigold-400 text-ink",
  };
  return (
    <div className={`s-item rounded-2xl px-4 py-3 ${tones[tone]}`} style={I(i)}>
      <div className="flex items-center gap-2">
        {icon}
        {title && <span className="font-display text-[15px] font-semibold leading-tight">{title}</span>}
      </div>
      {sub && <div className={`mt-1 text-[12.5px] leading-snug ${tone === "white" || tone === "marigold" ? "text-ink/65" : "text-white/70"}`}>{sub}</div>}
    </div>
  );
}

const Flow = ({ i, down }: { i: number; down?: boolean }) => (
  <div className={`s-item flex items-center justify-center ${down ? "py-0.5" : "px-1"}`} style={I(i)}>
    <span className={`flow-dot ${down ? "flow-dot-down" : ""}`} aria-hidden>
      {down ? "↓" : "→"}
    </span>
  </div>
);

/* ---------- slides ---------- */

/** Title slide: the product in one glance, a trapper's text on Telegram and what Colony Line does with it. */
function TitlePhone() {
  return (
    <div className="s-item mx-auto w-full max-w-[340px]" style={I(2)}>
      <div className="overflow-hidden rounded-[2.2rem] border-[9px] border-ink bg-[#e7eedf] shadow-[0_30px_60px_-28px_rgba(30,42,58,0.65)]">
        <div className="flex items-center gap-2.5 bg-white px-4 py-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-oak-600">
            <EarTipMark className="h-5 w-5 text-white" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-bold">FFSC Colony Line</div>
            <div className="text-[11px] text-ink/50">bot</div>
          </div>
          <Logo name="telegram" size={18} />
        </div>
        <div className="space-y-2.5 px-3 py-4 text-[13.5px] leading-snug">
          <div className="relative ml-auto w-[85%] rounded-2xl rounded-br-md bg-[#d7f5c8] px-3 py-2">
            set 3 last nite at mill creek got 2, saw 4 more. big dog next door
            <span className="title-react absolute -bottom-3 left-2 rounded-full bg-white px-1.5 text-sm shadow ring-1 ring-ink/10">
              <span className="react-seen">👀</span>
              <span className="react-done">✍</span>
            </span>
          </div>
          <div className="title-reply w-[88%] rounded-2xl rounded-bl-md bg-white px-3 py-2 shadow-sm">
            Got it: Mill Creek, last night, 3 set, 2 caught, 4 still seen. Dog warning flagged. Saved for Sam to review.
          </div>
          <div className="title-draft flex items-center gap-2 rounded-xl bg-marigold-400 px-3 py-2 font-bold text-ink">
            📝 2 drafts in the review queue
          </div>
        </div>
      </div>
    </div>
  );
}

const SLIDES: { key: string; render: () => React.ReactNode }[] = [
  {
    key: "title",
    render: () => (
      <div className="grid flex-1 items-center gap-10 md:grid-cols-[1.2fr_1fr]">
        <div>
          <EarTipMark className="s-item h-16 w-16 text-oak-600" />
          <h1 className="s-item mt-6 font-display text-7xl font-semibold leading-[1.02] tracking-tight" style={I(1)}>
            Colony Line
          </h1>
          <p className="s-item mt-4 font-display text-3xl leading-snug text-ink/80" style={I(2)}>
            Every text from the field becomes a record.
          </p>
          <p className="s-item mt-10 max-w-lg text-lg text-ink/60" style={I(3)}>
            An assistant for Forgotten Felines of Sonoma County, a spay and neuter clinic for community cats since 1990.
          </p>
        </div>
        <TitlePhone />
      </div>
    ),
  },
  {
    key: "problem",
    render: () => (
      <div className="grid flex-1 items-center gap-12 md:grid-cols-[1fr_1.1fr]">
        <div>
          <h2 className="s-item font-display text-5xl font-semibold leading-[1.05] tracking-tight">
            The work happens in texts. The records happen by hand.
          </h2>
          <p className="s-item mt-6 text-lg leading-relaxed text-ink/75" style={I(1)}>
            FFSC&apos;s goal is to spay and neuter every unowned cat in Sonoma County. Volunteer trappers are its priority need, and their updates arrive
            as texts and calls. Staff retype each one, chase missing addresses, and call people back.
          </p>
          <p className="s-item mt-4 text-lg font-bold text-oak-700" style={I(2)}>
            Every minute spent retyping is a minute not spent trapping.
          </p>
        </div>
        <div className="relative">
          <div className="space-y-3">
            <Bubble i={1} who="Maria, trapper, 9:47 PM" text="set 3 last nite at mill creek got 2, saw 4 more. big dog next door" />
            <Bubble i={2} who="Neighbor" text="there's like 6 cats behind my shop on 4th, one has kittens I think" />
            <Bubble i={3} who="Caretaker" text="about eight at feeding, I feed at six. unit C not B" />
            <Bubble i={4} who="Neighbor" text="one of them is bleeding and can't walk what do I do" />
          </div>
          <div className="s-item absolute right-0 top-1/2 w-40 -translate-y-1/2 rotate-2 rounded-xl bg-white p-3 shadow-xl ring-1 ring-ink/10" style={I(6)}>
            <div className="mb-2 text-[11px] font-bold text-ink/60">Intake form, typed by hand</div>
            {[80, 60, 90, 50, 70, 40, 85].map((w, n) => (
              <div key={n} className="mb-1.5 h-2 rounded bg-fog" style={{ width: `${w}%` }} />
            ))}
          </div>
        </div>
      </div>
    ),
  },
  {
    key: "solution",
    render: () => (
      <div className="flex flex-1 flex-col justify-center">
        <h2 className="s-item font-display text-5xl font-semibold tracking-tight">One assistant, four kinds of people</h2>
        <p className="s-item mt-4 max-w-3xl text-lg text-ink/70" style={I(1)}>
          Anyone can message it. Volunteers and staff are invited by phone number, and the role an admin assigns decides what the assistant will do and show.
        </p>
        <div className="mt-10 grid gap-4 md:grid-cols-4">
          {(
            [
              ["🏠", "Neighbors", "Ask questions, report cats with a pin or photo, book and prepay clinic spots.", "white"],
              ["🥣", "Caretakers", "Send counts and warnings for their own colony.", "white"],
              ["🪤", "Trappers", "Tonight's site briefing, trap nights, ear-tip check from a photo.", "oak"],
              ["📋", "Coordinators", "Accept drafts in one tap, manage bookings and refunds, watch every run live.", "ink"],
            ] as const
          ).map(([e, t, d, tone], n) => (
            <Node key={t} i={n + 2} tone={tone} icon={<span className="text-2xl">{e}</span>} title={t} sub={d} />
          ))}
        </div>
        <div className="s-item mt-10 flex flex-wrap items-center gap-3 text-lg text-ink/70" style={I(7)}>
          <span className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 ring-1 ring-ink/10">
            <Logo name="telegram" size={18} /> Telegram today
          </span>
          <span>
            <b className="text-ink">Nothing is official until staff accept it.</b>
          </span>
        </div>
      </div>
    ),
  },
  {
    key: "loop",
    render: () => (
      <div className="flex flex-1 flex-col justify-center">
        <h2 className="s-item font-display text-5xl font-semibold tracking-tight">The agent loop</h2>
        <p className="s-item mt-4 max-w-3xl text-lg text-ink/70" style={I(1)}>
          Our own loop on Claude, so every tool call passes a role check, input validation and the audit log before it runs.
        </p>
        <div className="mt-10 grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr_auto_1fr] items-stretch">
          <Node i={2} icon={<Logo name="telegram" size={20} />} title="Message" sub="text, photo or pin" />
          <Flow i={3} />
          <Node i={4} icon={<span>🪪</span>} title="Identify" sub="phone → person, role, sites" />
          <Flow i={5} />
          <Node i={6} tone="ink" icon={<Logo name="claude" size={20} />} title="Think" sub="Claude Opus 5.5, sees photos" />
          <Flow i={7} />
          <Node i={8} tone="oak" icon={<span>🛠</span>} title="Tools" sub="only this role's; out of scope → 🗿" />
          <Flow i={9} />
          <Node i={10} tone="marigold" icon={<span>📝</span>} title="Draft or booking" sub="staff accept; Whop confirms" />
        </div>
        <div className="mt-10 grid gap-6 text-[15px] text-ink/75 md:grid-cols-3">
          <p className="s-item" style={I(11)}>
            <b className="text-ink">17 tools</b>: site briefings, trap nights, counts, warnings, clinic availability, bookings, refunds, live clinic search.
          </p>
          <p className="s-item" style={I(12)}>
            <b className="text-ink">Guardrails in code</b>: hurt cats get the 24-hour vet first, only FFSC-approved numbers, no medical advice.
          </p>
          <p className="s-item" style={I(13)}>
            <b className="text-ink">Every run traced</b> step by step with timings and tokens, live for coordinators.
          </p>
        </div>
      </div>
    ),
  },
  {
    key: "demo",
    render: () => (
      <div className="flex flex-1 flex-col justify-center">
        <h2 className="s-item font-display text-6xl font-semibold tracking-tight">Live demo</h2>
        <p className="s-item mt-4 max-w-2xl text-xl text-ink/70" style={I(1)}>
          Real messages, the real assistant, real Whop sandbox payments. Every site, cat and person is made-up demo data.
        </p>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          <Node
            i={2}
            icon={<Logo name="telegram" size={22} />}
            title="A neighbor on Telegram"
            sub="Asks a question, reports cats, checks a photo for an ear tip, then signs in and books a clinic spot"
          />
          <Node i={3} tone="oak" icon={<span className="text-xl">🪤</span>} title="Maria, a trapper" sub="Pulls tonight's site briefing, logs a trap night, gets blocked on someone else's site" />
          <Node i={4} tone="ink" icon={<span className="text-xl">📋</span>} title="Sam, the coordinator" sub="Watches it all in Live ops and accepts the drafts in one tap" />
        </div>
      </div>
    ),
  },
  {
    key: "system",
    render: () => (
      <div className="flex flex-1 flex-col justify-center">
        <h2 className="s-item font-display text-4xl font-semibold tracking-tight">System design</h2>
        <div className="mt-6 grid items-center gap-2 md:grid-cols-[1fr_auto_1.45fr_auto_1.15fr]">
          <div className="space-y-2">
            <div className="s-item text-sm text-ink/50" style={I(1)}>
              Channels
            </div>
            <Node i={2} icon={<Logo name="telegram" size={18} />} title="Telegram bot" sub="phone sign-in, photos, pins, reactions" />
            <Node i={4} icon={<span>💬</span>} title="Web simulator" sub="any role, no phone needed" />
            <Node i={5} icon={<span>📋</span>} title="Coordinator dashboard" sub="review queue, Live Ops, people" />
          </div>
          <Flow i={6} />
          <div className="space-y-1">
            <div className="s-item flex items-center gap-2 text-sm text-ink/50" style={I(7)}>
              <Logo name="netlify" size={16} /> Netlify, <Logo name="nextjs" size={14} /> Next.js
            </div>
            <Node i={8} tone="ink" title="Webhook functions" sub="signature checks, dedupe" />
            <Flow i={9} down />
            <Node i={10} tone="ink" title="Inbound pipeline" sub="identify by phone, rate limit, LOGIN, traced run" />
            <Flow i={11} down />
            <Node i={12} tone="oak" icon={<Logo name="claude" size={18} />} title="Agent loop" sub="Claude via Netlify AI Gateway, role-scoped tools" />
            <Node i={13} title="Scheduled Function" sub="retries queued refunds every 10 min" />
          </div>
          <Flow i={14} />
          <div className="space-y-2">
            <div className="s-item text-sm text-ink/50" style={I(15)}>
              Data and services
            </div>
            <Node i={16} icon={<Logo name="postgres" size={18} />} title="Netlify Database" sub="people, sites, drafts, bookings, runs, audit" />
            <Node i={17} icon={<Logo name="netlify" size={18} />} title="Netlify Blobs" sub="photos, staff-only" />
            <Node i={18} tone="marigold" icon={<Wordmark name="Whop" bg="#FF6243" />} title="" sub="checkout links, webhooks, refunds" />
            <Node i={19} tone="marigold" icon={<Wordmark name="String" bg="#1E2A3A" />} title="" sub="live web search for other clinics" />
          </div>
        </div>
      </div>
    ),
  },
  {
    key: "stack",
    render: () => (
      <div className="flex flex-1 flex-col justify-center">
        <h2 className="s-item font-display text-5xl font-semibold tracking-tight">What we used</h2>
        <div className="mt-10 grid gap-x-10 gap-y-7 md:grid-cols-2">
          {(
            [
              [<Logo key="n" name="netlify" size={30} />, "Netlify", "Next.js runtime, Functions, a Scheduled Function, Database with migrations, Blobs, AI Gateway, secret env vars."],
              [<Wordmark key="w" name="Whop" bg="#FF6243" />, "Whop", "A checkout link per booking (id in metadata), signed payment webhooks, refunds with a retry queue."],
              [<Wordmark key="s" name="String" bg="#1E2A3A" />, "String", "Live web search for clinics FFSC doesn't cover, filtered, labeled as not vetted, cached per town."],
              [<Logo key="c" name="claude" size={30} />, "Claude", "Opus 5.5 on our own tool loop: role-scoped tools, photo understanding for ear tips, every step traced."],
              [<Logo key="t" name="telegram" size={30} />, "Telegram", "Webhook with a secret header, verified phone sign-in, photos, pins, emoji reactions."],
              [<EarTipMark key="e" className="h-8 w-8 text-oak-600" />, "Design", "Bricolage Grotesque and Atkinson Hyperlegible, an ear-tip mark, live updates with toasts."],
            ] as const
          ).map(([logo, t, d], n) => (
            <div key={t} className="s-item flex gap-4" style={I(n + 1)}>
              <div className="flex h-12 w-24 shrink-0 items-center justify-center rounded-2xl bg-white ring-1 ring-ink/10">{logo}</div>
              <div>
                <div className="font-display text-2xl font-semibold">{t}</div>
                <p className="mt-0.5 text-ink/70">{d}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    key: "next",
    render: () => (
      <div className="flex flex-1 flex-col justify-center">
        <h2 className="s-item font-display text-5xl font-semibold tracking-tight">What&apos;s next for FFSC</h2>
        <ol className="mt-10 grid max-w-4xl gap-5 text-lg text-ink/80 md:grid-cols-2">
          {(
            [
              ["This week", "Walk FFSC's staff through it", "The front desk and trapping coordinator try the review queue and Live ops on a copy of real data."],
              ["Next two weeks", "Field pilot with trappers", "3 to 5 volunteer trappers use the bot. We measure drafts accepted as-is vs. edited, and staff minutes saved."],
              ["Then", "Send drafts into Beacon", "Accepted drafts flow into FFSC's own database and review queues, starting on staging."],
              ["After that", "Phone line and Spanish", "FFSC's phone intake into the same queue, and a Spanish-language line for neighbors."],
            ] as const
          ).map(([when, t, d], n) => (
            <li key={t} className="s-item rounded-2xl bg-white p-5 ring-1 ring-ink/10" style={I(n + 1)}>
              <div className="text-sm font-bold text-oak-600">{when}</div>
              <div className="mt-1 font-display text-xl font-semibold text-ink">{t}</div>
              <p className="mt-1 text-[15px] text-ink/70">{d}</p>
            </li>
          ))}
        </ol>
        <div className="s-item mt-10 flex flex-wrap items-center gap-4" style={I(5)}>
          <Link href="/" className="rounded-full bg-oak-600 px-5 py-3 font-bold text-white">
            colony-line.netlify.app
          </Link>
          <span className="flex items-center gap-2 text-ink/60">
            <Logo name="telegram" size={18} /> @ffsc_colony_line_bot
          </span>
        </div>
      </div>
    ),
  },
];

export function Slides() {
  const [i, setI] = useState(() => {
    if (typeof window === "undefined") return 0;
    const n = Number(window.location.hash.replace("#", ""));
    return n >= 1 && n <= SLIDES.length ? n - 1 : 0;
  });
  const go = useCallback((d: number) => setI((n) => Math.max(0, Math.min(SLIDES.length - 1, n + d))), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) {
        e.preventDefault();
        go(1);
      } else if (["ArrowLeft", "PageUp", "Backspace"].includes(e.key)) {
        e.preventDefault();
        go(-1);
      }
    };
    const onHash = () => {
      const n = Number(window.location.hash.replace("#", ""));
      if (n >= 1 && n <= SLIDES.length) setI(n - 1);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("hashchange", onHash);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("hashchange", onHash);
    };
  }, [go]);

  useEffect(() => {
    history.replaceState(null, "", `#${i + 1}`);
  }, [i]);

  return (
    <div className="flex min-h-screen flex-col bg-fog">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-8 py-8">
        <div className="relative flex-1 overflow-hidden rounded-[2rem] bg-chalk shadow-[0_30px_80px_-40px_rgba(30,42,58,0.45)] ring-1 ring-ink/10">
          {SLIDES.map((s, n) => (
            <section
              key={s.key}
              aria-hidden={n !== i}
              data-active={n === i}
              className="slide absolute inset-0 flex flex-col px-12 py-10"
              style={{ "--dir": n < i ? -1 : n > i ? 1 : 0 } as CSSProperties}
            >
              {s.render()}
            </section>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-3 text-sm text-ink/60">
          <button onClick={() => go(-1)} disabled={i === 0} className="rounded-full px-3 py-1.5 hover:bg-white disabled:opacity-30">
            Back
          </button>
          <div className="flex gap-1.5">
            {SLIDES.map((s, n) => (
              <button
                key={s.key}
                onClick={() => setI(n)}
                aria-label={`Slide ${n + 1}`}
                className={`h-2 rounded-full transition-all duration-300 ${n === i ? "w-6 bg-oak-600" : "w-2 bg-ink/20 hover:bg-ink/40"}`}
              />
            ))}
          </div>
          <button onClick={() => go(1)} disabled={i === SLIDES.length - 1} className="rounded-full px-3 py-1.5 hover:bg-white disabled:opacity-30">
            Next
          </button>
          <span className="ml-auto">
            {i + 1} / {SLIDES.length}, arrow keys to move
          </span>
        </div>
      </div>
    </div>
  );
}
