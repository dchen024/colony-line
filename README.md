# Colony Line

**Every text from the field becomes a record.**

[![Watch the 3-minute demo](https://img.youtube.com/vi/iUn7alNt7dg/maxresdefault.jpg)](https://youtu.be/iUn7alNt7dg)

Colony Line is a messaging assistant for Forgotten Felines of Sonoma County (FFSC), a spay and neuter clinic for community cats. Trappers, caretakers and neighbors text it the way they already text staff. It answers questions from FFSC's approved facts, turns messy updates into draft records, books and takes deposits for clinic spots, and puts everything in front of staff to accept in one tap.

- Demo video (3 min): https://youtu.be/iUn7alNt7dg
- Live site: https://colony-line.netlify.app
- Try it on Telegram: [@ffsc_colony_line_bot](https://t.me/ffsc_colony_line_bot)
- Simulator (message as any role, no phone needed): https://colony-line.netlify.app/simulator
- Pitch slides: https://colony-line.netlify.app/pitch

All sites, cats and people in the app are made-up demo data. It never connects to FFSC's real systems.

## What it does

| Who | What they can do |
|---|---|
| **Neighbors** (anyone) | Ask about FFSC, report outdoor cats with a pin or photo, check a photo for an ear tip, book and prepay community clinic spots |
| **Caretakers** (invited) | Send counts and warnings for their own colony |
| **Trappers** (invited) | Get tonight's site briefing, log trap nights, add site warnings |
| **Coordinators** (invited) | Accept or edit drafts, manage clinic days, bookings and refunds, watch every run in Live ops |

Volunteers and staff are invited by phone number, and the role an admin assigns decides which tools the assistant can use for them. A request outside a person's role is refused in code, not just in the prompt. Nothing the assistant saves is official until staff accept it.

## How it works

```
Telegram / simulator
        │  webhook (secret header, dedupe)
        ▼
Inbound pipeline ── identify sender by phone → role, rate limit, LOGIN, traced run
        │
        ▼
Agent loop (Claude via Netlify AI Gateway)
        │  only the tools this role is allowed
        ▼
Drafts · bookings · referrals ──▶ Netlify Database ──▶ Review queue + Live ops
        │
        ├─ Whop: checkout link per booking, signed payment webhook, refunds
        └─ String: live web search for clinics FFSC doesn't cover
```

- **Agent:** a hand-written tool loop on the Anthropic SDK (`claude-opus-5-5`). 17 tools, each scoped by role. Photos go to Claude as image blocks for ear-tip checks.
- **Channels:** a Telegram bot (phone sign-in with `request_contact`, photos, location pins, emoji reactions: 👀 reading, ✍ draft saved, ⚡ booking, 🗿 out of scope, 👍 answered) and a web simulator.
- **Staff dashboard:** a review queue with editable drafts, plus Live ops, which shows every run step by step (sender, role, thinking, each tool call and its timing, tokens) and an event stream of payments and record changes.
- **Sign-in:** coordinators text `LOGIN` and get a one-time magic link. No passwords.
- **Payments:** Whop sandbox checkout per booking (a $50 deposit per cat), confirmed by a signed webhook. Refunds that fail because a payment hasn't settled yet go into a queue that a Netlify Scheduled Function retries every 10 minutes.

## Built with

- **Netlify:** Next.js runtime, Functions, a Scheduled Function, Netlify Database (Postgres, SQL migrations applied on deploy), Netlify Blobs for photos, AI Gateway for Claude, secret environment variables
- **Claude** (Anthropic SDK): the agent and photo understanding
- **Whop:** checkout configurations, Standard Webhooks signatures, refunds
- **String:** live web search for referrals, labeled as not vetted by FFSC
- **Telegram Bot API**
- Next.js 16 (App Router), TypeScript, Tailwind CSS v4, Drizzle ORM, zod, Vitest

## Run it locally

```bash
npm install
npm run dev
```

Environment variables (set them in `.env` locally and in Netlify for deploys):

| Variable | Used for |
|---|---|
| `NETLIFY_DB_URL` | Netlify Database (set automatically on Netlify) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Telegram bot and webhook verification |
| `WHOP_API_KEY`, `WHOP_WEBHOOK_SECRET`, `WHOP_COMPANY_ID`, `WHOP_BOOKING_PRODUCT_ID`, `WHOP_ENV` | Whop checkout and webhooks (`WHOP_ENV=sandbox`) |
| `STRING_API_KEY` | String web search |
| `INTERNAL_API_SECRET` | Protected admin endpoints |
| `BOOTSTRAP_ADMIN_PHONES`, `BOOTSTRAP_ADMIN_NAMES` | The first admin, created by the seed |
| `ALLOW_SEED` | Allows `POST /api/admin/seed` to reset demo data |
| `SIMULATOR_ENABLED` | Turns the web simulator on |
| `DEMO_OPEN_DASHBOARD` | Recording mode: signed-out visitors see the queue and Live ops as the coordinator. Keep off |
| `PUBLIC_BASE_URL` | Base URL for sign-in links (defaults to the Netlify URL) |

Claude calls go through Netlify AI Gateway, which injects credentials on Netlify. To run the agent locally, use `netlify dev`.

Checks:

```bash
npm test
npm run typecheck
npm run lint
```

## Project layout

- `src/lib/agent/`: the agent loop, system prompt, tools and FFSC knowledge
- `src/lib/inbound.ts`: the shared pipeline every channel goes through
- `src/lib/channels/`: Telegram (and a WhatsApp Cloud API adapter, not live)
- `src/app/staff/`: review queue and Live ops
- `src/app/api/`: webhooks and admin endpoints
- `netlify/database/migrations/`: SQL migrations
- `netlify/functions/retry-refunds.mts`: the scheduled refund retry
