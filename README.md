# Luna 3D Printing – instant quote page

Next.js 14 (App Router) · React · TypeScript · Mongoose / MongoDB.
A minimalist, JLCPCB-style flow: **upload → 3D preview → configure → live quote → order → track**.

## Run

```bash
cp .env.example .env.local   # fill MONGODB_URI at minimum
npm install
npm run dev                  # http://localhost:3000/3d-printing
```

The first call to `/api/materials` seeds the `materials` collection (PLA, PETG, ABS, TPU enabled; Resin disabled).
Edit prices, colours and `inStock` flags directly in MongoDB – the page only offers colours that are in stock.

## Embedding in the main Luna site

Copy these into the main Next.js app and merge `package.json` dependencies:
`app/3d-printing/**`, `app/api/**`, `components/**`, `lib/**`, `models/**`.
Delete this project's `app/layout.tsx` and `app/page.tsx`. All CSS is scoped under `.l3d` and loaded by
`app/3d-printing/layout.tsx`, so it won't leak into the main site. Link to it from the main nav as `/3d-printing`.

## What is built

| Proposal item | Status |
|---|---|
| STL / OBJ upload, interactive viewer (rotate/zoom/pan) | Done |
| Material, colour (stock-aware), quality, infill, supports, wall, post-processing, quantity, notes | Done |
| Live quote with transparent breakdown + VAT + delivery | Done – **heuristic estimator** (see below) |
| Server re-measures the uploaded file; client price is never trusted | Done |
| Delivery options by zone (pickup, motorcycle, Uber/Bolt, courier) | Done – fees are placeholders in `lib/config.ts` |
| 50% deposit / 50% balance maths, order record, tracking number, 10-stage tracker | Done |
| Immediate WhatsApp + SMS + email alert to admins on every order | Done – needs env vars (below) |
| Alert for unfinished quotes | Done – `GET /api/cron/abandoned` on a cron |
| **M-Pesa STK Push** for the 50% deposit and the balance, with live status | Done – needs Daraja credentials (below) |
| Admin dashboard (orders, payments, materials/stock, analytics, unfinished quotes) | Done – `/admin` |
| Customer email/SMS on stage change | Done |
| AI print advisor (suggests material/infill/quality from the part's purpose) | Done – `/api/ai/advise` |

## Not built yet (be aware)

- **Card payments** are not built (M-Pesa only). Add a card gateway beside `app/api/payments/mpesa` and reuse `settle()` in `lib/payments.ts`.
- **Real slicer.** `lib/pricing.ts` estimates plastic from volume, surface area, wall and infill and time from a flow rate. For slicer-grade accuracy, run PrusaSlicer/CuraEngine CLI on the saved file (a worker, not a serverless function) and replace `computeQuote`'s grams/hours; the rest of the app is unchanged.
- **Customer accounts / dashboard, gallery, reviews, custom-design request form.** The data model (`Order`, `Lead`, `Material`) is ready for them.
- **Resin** is seeded disabled until Luna has a resin printer.
- File storage is local disk; use S3/R2/GridFS if you deploy to serverless.

## Admin alerts (Macharia, Brian, Alex + Luna info mailbox)

Set `ADMIN_EMAILS` (include `info.lunadynamics@gmail.com`) and `ADMIN_PHONES` (their numbers, `+2547…`).
- Email: any SMTP (Gmail app password works).
- SMS: Africa's Talking (`AT_USERNAME`, `AT_API_KEY`).
- WhatsApp: Meta WhatsApp Cloud API. Business-initiated messages require an **approved template** whose body has one variable (`{{1}}`); set `WHATSAPP_TEMPLATE`.

Cron example (every 10 min): `curl -H "Authorization: Bearer $CRON_SECRET" https://your-site/api/cron/abandoned`

## Admin dashboard (`/admin`)

Sign in with `ADMIN_PASSWORD` (session cookie signed with `ADMIN_SESSION_SECRET`, 12 h, httpOnly, SameSite=Strict; login is rate-limited).
It is one shared admin login, not per-person accounts.

- **Dashboard:** orders, collected revenue, awaiting deposits, balances due, print queue hours, material use (kg), popular configurations, repeat-customer rate, searchable/filterable order list.
- **Order page:** customer + one-click WhatsApp/call/email, **download the customer's model**, full quotation, M-Pesa attempts, activity log. Actions: update stage (customer notified), approve design, mark cash/bank payments, internal notes, **record printing failures/reprints**, **adjust quotation** (±KES with reason; customer notified), **reject design** (customer notified; flags if a refund is needed).
- **Materials & stock:** price per kg, offered on/off, add/remove colours, in-stock toggles – the customer page reads these live.
- **Unfinished quotes:** people who left contact details but never ordered, with WhatsApp/call/email links.

Not included: printer-availability monitoring and a printer-utilisation %, because Luna's printers aren't modelled yet (the dashboard shows queued print hours instead); refunds are manual.

Scripts can still use the API with `x-admin-token: $ADMIN_TOKEN`.

## Admin API example

```bash
curl -X PATCH https://your-site/api/admin/orders/LUNA-XXXXXXX \
  -H "x-admin-token: $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"depositPaid": true}'          # also: {"stage":"Printing in Progress"}, {"balancePaid":true}
```

## AI

`/api/ai/advise` uses the Anthropic API (`ANTHROPIC_API_KEY`, model via `ANTHROPIC_MODEL`). The answer is validated
against the allowed materials/options before it touches the form, and the endpoint is rate-limited.
Good next AI features: auto-flag risky designs (thin walls, big overhangs) for the technical-review stage, draft
replies in the customer chat, and reading a sketch/photo for the custom-design request.

## M-Pesa payments

Flow: customer taps **Pay with M-Pesa** (order confirmation screen, or the tracking page) → server starts an STK Push for the
**amount stored on the order** → customer enters their PIN → Safaricom calls
`/api/payments/mpesa/callback/<MPESA_CALLBACK_SECRET>` → the order is marked paid, a deposit moves it to *Payment Confirmed*,
and admins + customer are notified. The balance button appears once the deposit is paid.

Safety built in: amounts never come from the browser; the callback URL contains a secret and must match a payment we started;
a result whose amount differs from the order is parked as `review` and alerts the admins instead of marking it paid;
results apply exactly once even if Safaricom retries; if the callback is lost, the status poller asks Safaricom (STK Query);
max one prompt per minute and five per hour per order.

Setup: create an app on developer.safaricom.co.ke, fill the `MPESA_*` variables, and make `MPESA_CALLBACK_BASE_URL` a public
HTTPS address (`ngrok http 3000` while developing). Test in the sandbox with the shortcode/passkey Daraja gives you,
then switch `MPESA_ENV=production` with Luna's own Paybill/Till and passkey (Safaricom go-live approval required).
Payments are recorded in the `payments` collection (receipt number, status, phone, amount).
