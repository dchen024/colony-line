import Link from "next/link";
import { AgentLoopHero } from "./agent-loop-hero";
import { EarTipMark } from "./ear-tip-mark";
import { PlayWhenVisible } from "./play-when-visible";

const BOT = "https://t.me/ffsc_colony_line_bot";

const ROLES: { who: string; does: string; sees: string }[] = [
  { who: "Neighbors", does: "Ask questions, report outdoor cats with a location pin, book and pay for clinic spots", sees: "FFSC's approved answers and open clinic days" },
  { who: "Colony caretakers", does: "Send counts and warnings for their colony", sees: "Their own colony's status" },
  { who: "Trappers", does: "Get a briefing for tonight's site, log trap nights, reserve trapper clinic spots", sees: "Only the sites they're assigned to" },
  { who: "Coordinators", does: "Review drafts, assign trappers, manage clinic days and refunds", sees: "Everything, plus a live view of what the assistant is doing" },
];

const STEPS = [
  { title: "Someone messages FFSC", body: "On Telegram today, with WhatsApp and FFSC's phone line next. No new app to learn." },
  { title: "Colony Line knows who they are", body: "Invited staff and volunteers are recognized by phone number. Everyone else gets the public assistant." },
  { title: "It does only what their role allows", body: "A trapper can pull a briefing for their own site and no one else's. Out-of-scope requests are blocked and logged." },
  { title: "Nothing is official until staff accept it", body: "Reports, counts and warnings arrive as drafts. Clinic bookings confirm when the Whop payment clears." },
];

export default function Home() {
  return (
    <div className="flex-1 bg-chalk">
      <header className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-5">
        <EarTipMark className="h-9 w-9 text-oak-700" />
        <span className="font-display text-xl font-semibold">Colony Line</span>
        <nav className="ml-auto flex items-center gap-1 text-sm">
          <Link href="/simulator" className="rounded-full px-3 py-1.5 text-ink/70 hover:bg-fog hover:text-ink">
            Try it
          </Link>
          <Link href="/login" className="rounded-full px-3 py-1.5 text-ink/70 hover:bg-fog hover:text-ink">
            Staff sign-in
          </Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-8 lg:grid-cols-[1.1fr_1fr] lg:pt-16">
          <div>
            <h1 className="font-display text-[2.6rem] font-semibold leading-[1.05] tracking-tight text-ink sm:text-6xl">
              Trappers text from the field. Staff stop retyping it.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink/75">
              Forgotten Felines of Sonoma County has one goal: spay and neuter every unowned cat in the county. Its volunteer trappers send
              updates as texts and calls, and staff retype each one by hand. Colony Line is an assistant that reads those messages, works out
              what they mean, and drafts the records for staff to accept.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href={BOT} className="rounded-full bg-oak-600 px-5 py-3 font-bold text-white hover:bg-oak-700">
                Message it on Telegram
              </a>
              <Link href="/simulator" className="rounded-full bg-white px-5 py-3 font-bold text-ink ring-1 ring-ink/15 hover:ring-ink/30">
                Try it as a trapper or neighbor
              </Link>
            </div>
            <p className="mt-4 text-sm text-ink/55">Every site, cat and person here is made-up demo data.</p>
          </div>
          <PlayWhenVisible>
            <AgentLoopHero />
          </PlayWhenVisible>
        </section>

        <section className="border-y border-ink/10 bg-white">
          <div className="mx-auto max-w-6xl px-5 py-16">
            <h2 className="font-display text-3xl font-semibold">One number, four kinds of people</h2>
            <p className="mt-2 max-w-2xl text-ink/70">
              Colony Line is invite-only for volunteers and staff. An admin adds a phone number and picks a role. The role decides what the
              assistant will do and what it will show.
            </p>
            <div className="mt-8 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left">
                <thead>
                  <tr className="border-b border-ink/15 text-sm text-ink/55">
                    <th className="py-3 pr-6 font-normal">Who</th>
                    <th className="py-3 pr-6 font-normal">Can do</th>
                    <th className="py-3 font-normal">Can see</th>
                  </tr>
                </thead>
                <tbody>
                  {ROLES.map((r) => (
                    <tr key={r.who} className="border-b border-ink/10 align-top">
                      <td className="py-4 pr-6 font-display text-lg font-semibold">{r.who}</td>
                      <td className="py-4 pr-6 text-ink/80">{r.does}</td>
                      <td className="py-4 text-ink/80">{r.sees}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="font-display text-3xl font-semibold">What happens to a message</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="border-l-2 border-oak-300 pl-4">
                <span className="font-display text-sm font-semibold text-oak-600">Step {i + 1}</span>
                <h3 className="mt-1 font-display text-lg font-semibold leading-snug">{s.title}</h3>
                <p className="mt-2 text-ink/70">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-ink text-chalk">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-3">
            <div>
              <h2 className="font-display text-2xl font-semibold">Try it now</h2>
              <p className="mt-2 text-chalk/70">Three ways in, all on the same assistant and the same demo data.</p>
            </div>
            <ul className="space-y-5 md:col-span-2">
              <li>
                <a href={BOT} className="font-display text-xl font-semibold text-marigold-400 underline-offset-4 hover:underline">
                  Telegram: @ffsc_colony_line_bot
                </a>
                <p className="mt-1 text-chalk/70">Ask anything, report cats, or book a clinic spot and pay with Whop&apos;s test card.</p>
              </li>
              <li>
                <Link href="/simulator" className="font-display text-xl font-semibold text-marigold-400 underline-offset-4 hover:underline">
                  The simulator
                </Link>
                <p className="mt-1 text-chalk/70">Message as a neighbor, a caretaker, a trapper or a coordinator, no phone needed.</p>
              </li>
              <li>
                <Link href="/login" className="font-display text-xl font-semibold text-marigold-400 underline-offset-4 hover:underline">
                  The coordinator dashboard
                </Link>
                <p className="mt-1 text-chalk/70">
                  In the simulator, message as Sam Ortega and send LOGIN. Then watch the review queue and Live ops while you text.
                </p>
              </li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-8 text-sm text-ink/55">
        <span className="flex items-center gap-2">
          <EarTipMark className="h-5 w-5 text-oak-600" /> Built at EEG/HACK 2026 for Forgotten Felines of Sonoma County
        </span>
        <span>Netlify, Whop, String, Claude</span>
      </footer>
    </div>
  );
}
