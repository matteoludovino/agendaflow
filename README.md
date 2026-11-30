# AgendaFlow

Online booking for independent professionals (nail designers, personal trainers, nutritionists,
therapists). A professional sets their services and weekly hours; clients pick a time on a public
page, get a confirmation they can add to their calendar, and cancel or move the appointment
themselves from a link. Paid plans add day-before reminders, a custom link and an unbranded page,
billed through Stripe.

**Live:** [agendaflow-saas.vercel.app](https://agendaflow-saas.vercel.app) · The interface is in
Brazilian Portuguese, for Brazilian users.

![A client books from a professional's page, gets calendar and cancel links, and the professional
sees it in the dashboard; weekly hours with a lunch break](docs/demo.gif)

<sub>Recorded from the production build with `npm run docs:gif` (Playwright + ffmpeg).</sub>

## Features

- **Public booking page** per professional (`/<slug>`): services, a calendar of open days and the
  free times of each, always on the professional's clock and labelled as such.
- **Weekly hours** with up to four windows a day (a lunch break), blocked dates and a buffer
  between appointments.
- **Client self-service, no account:** the confirmation email carries an `.ics` file and a signed
  link to cancel or move the appointment up to 24 hours before.
- **Day-before reminders** (Pro and Business), sent by a daily cron.
- **Dashboard:** today's appointments, the month's revenue, notifications for new, moved and
  cancelled bookings; confirm, complete or mark no-shows.
- **Plans** through Stripe Checkout and the customer portal.
- **Privacy:** a privacy policy and terms (LGPD), and account deletion that cancels the
  subscription first.

| Plan                | Free | Pro (R$ 49) | Business (R$ 99) |
| ------------------- | ---- | ----------- | ---------------- |
| Services            | 3    | unlimited   | unlimited        |
| Appointments/mo     | 20   | 200         | unlimited        |
| Custom link         | –    | ✓           | ✓                |
| Reminders           | –    | ✓           | ✓                |
| Unbranded page      | –    | ✓           | ✓                |
| Client self-service | ✓    | ✓           | ✓                |

## How it works

```mermaid
flowchart LR
  C[Client] --> P[Public page / client link]
  PR[Professional] --> D[Dashboard]
  P & D --> SA[Server actions] --> DB[(PostgreSQL)]
  SA --> R[Resend]
  CR[Vercel Cron] --> J["/api/cron/reminders"] --> DB & R
  S[Stripe] -- webhook --> W["/api/webhooks/stripe"] -- reads back --> S
  W --> DB
```

Next.js 15 (App Router) renders the pages and runs the mutations as server actions; Prisma talks to
PostgreSQL. The parts worth reading:

- **Time zones** (`src/lib/time.ts`). Production runs in UTC, so nothing uses the server's clock:
  dates travel as `yyyy-MM-dd`, times as `HH:mm`, and both become instants only through the
  professional's `timezone`. Days, months (for plan limits) and slots are computed on their clock;
  blocked days are calendar dates stored at noon UTC.
- **No double booking** (`src/lib/booking.ts`). A booking takes a transaction-scoped advisory lock
  per professional, re-checks the slot and the monthly limit, then inserts. A PostgreSQL exclusion
  constraint on `(professionalId, tsrange(startAt, endAt))` for live appointments backs it up:
  ten clients racing for one slot, one gets it.
- **Signed client links** (`src/lib/manage-link.ts`). `/agendamento/<id>.<hmac>`: an HMAC of the
  appointment id with the Auth.js secret, checked in constant time. They can't be guessed, and
  bookings still go through (without the buttons) if the secret is ever missing.
- **Stripe as the source of truth** (`src/lib/billing.ts`). Webhooks only say which subscription
  changed; the app reads it back from Stripe and applies it, so late, repeated or out-of-order
  events can't leave anyone on the wrong plan.
- **Reminders** (`src/lib/reminders.ts`). Each appointment is claimed before its email goes out, so
  overlapping runs never send twice, and a failed send is released for the next run.
- **Abuse limits** (`src/lib/rate-limit.ts`). Fixed-window counters in PostgreSQL (one atomic
  upsert each), shared by every serverless instance: per IP, per client email and per
  professional, plus a honeypot field.
- **Money** is integer centavos end to end.

## Stack

**App:** Next.js 15, React 19, TypeScript, Tailwind CSS, shadcn/ui, Auth.js v5 (email + password,
Google), Zod 4. **Data:** PostgreSQL 17 (Neon in production), Prisma 5. **Services:** Stripe,
Resend, Vercel (hosting and cron). **Tests:** Vitest, Playwright, GitHub Actions.

## Running it

Requires Node 22 and Docker.

```bash
npm ci                       # also generates the Prisma client
docker compose up -d         # PostgreSQL 17 on port 5442
cp .env.example .env         # set DATABASE_URL=postgresql://agendaflow:agendaflow@localhost:5442/agendaflow
                             # and AUTH_SECRET (openssl rand -base64 32)
npx prisma migrate deploy
npm run dev                  # http://localhost:3000
```

Without Stripe, Resend or Google keys the app runs with email + password sign-up; checkout, emails
and Google sign-in are unavailable.

## Tests

```bash
npm run lint && npm run type-check && npm run format:check
npm run test:unit            # times, slots, weekly hours, plans, money, links, .ics, emails
npm run test:integration     # every booking rule against PostgreSQL (database agendaflow_test)
npm run test:e2e             # the production build in Chromium (database agendaflow_e2e)
```

- **Unit and integration** (Vitest, about 100 tests): the clock fixed in time, the server in UTC,
  emails recorded. They cover the edges that broke before: the professional's month at 23:30 on
  its last day, concurrent bookings and reminder runs, forged links, Stripe events arriving late.
- **End to end** (Playwright): sign-up and onboarding with a lunch break, a client booking from
  the public page, the `.ics`, moving and cancelling through the link while the professional's
  notifications follow, and account deletion.
- Every protection was checked by breaking it and watching a test fail (mutation testing by hand).

**CI** runs on every push: format, lint, types, unit tests and a build; migrations from scratch on
PostgreSQL 17 plus a check that they match `schema.prisma`; the integration tests; the end-to-end
suite. On `main`, after all of that, it applies the migrations to production.

## Deploying

Vercel deploys `main`; CI migrates the Neon database (`PRODUCTION_DIRECT_DATABASE_URL`, the direct,
non-pooler URL). Environment variables, all in `.env.example`:

| Variable                                                          | For                                   |
| ----------------------------------------------------------------- | ------------------------------------- |
| `DATABASE_URL`                                                    | Neon (pooled URL)                     |
| `AUTH_SECRET`                                                     | sessions and client links             |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`                            | Google sign-in                        |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_*_PRICE_ID` | plans                                 |
| `RESEND_API_KEY`, `EMAIL_FROM`                                    | emails (a domain verified in Resend)  |
| `CRON_SECRET`                                                     | the daily reminders job               |
| `CONTACT_EMAIL`                                                   | privacy requests, shown in the policy |
| `NEXT_PUBLIC_APP_URL`                                             | links in emails                       |

The Stripe webhook (`/api/webhooks/stripe`) needs `checkout.session.completed`,
`customer.subscription.created/updated/deleted` and `invoice.payment_succeeded/failed`.

## Layout

```
src/
├── actions/       server actions: booking, client changes, services, hours, account, billing
├── app/           pages: (auth), (onboarding), (dashboard), (booking) public pages,
│                  agendamento/ client links, (legal), api/ (auth, Stripe webhook, cron)
├── components/    UI by area; ui/ is shadcn
└── lib/           the rules: time, slots, booking, weekly-hours, billing, reminders,
                   rate-limit, manage-link, ics, email
prisma/            schema and migrations
test/integration/  Vitest against PostgreSQL
e2e/               Playwright
```
