# StampCraft

Multi-tenant QR loyalty cards for local shops. Customers scan a counter QR, verify their number once on WhatsApp, and claim a stamp on each visit. The shop approves each claim live from a phone or counter tablet.

- **Customer portal** `/s/[slug]`: bilingual (Gujarati/English) PWA with the stamp card, live waiting state, reward redemption and shop info.
- **Merchant dashboard** `/admin`: live approval queue (SSE + chime + Web Push), counter entry, offer builder with preview, customer CRM with CSV export, shop profile with QR standee generator, and staff accounts.
- **Super admin** `/super-admin`: create tenants, pause or resume shops, and see per-shop metrics.

Stack: Next.js 15 (App Router), TypeScript, Tailwind CSS v4, PostgreSQL 16 + Prisma, Redis 7 (OTP, rate limits, cooldowns, Pub/Sub for SSE), Zod, sharp, qrcode, web-push.

## Run locally

Requirements: Node 20.11+, Docker (for Postgres and Redis).

```bash
cp .env.example .env               # WHATSAPP_MOCK_MODE=true is already set
docker compose up -d postgres redis
npm install                        # also runs prisma generate
npx prisma db push                 # create tables
npm run db:seed                    # demo shop + logins
npm run dev
```

Open:

| URL | Who | Login |
| --- | --- | --- |
| http://localhost:3000/s/khodaldham-cover-house | Customer | WhatsApp OTP (mocked) |
| http://localhost:3000/login → /admin | Shop owner | `9876543210` / `Owner@123` |
| http://localhost:3000/super-admin/login → /super-admin | Super admin | `9999999999` / `Admin@123` |

Shops and the platform admin sign in on separate pages with separate cookies (`sc_session` and `sc_admin`). Each page only accepts its own accounts, so one browser can stay signed in to both, and signing out of one leaves the other alone.

Passwords: **Forgot password?** on either login page sends a 6-digit WhatsApp code to shop owners and super admins (reset codes use their own `pwd:*` Redis keys). Staff don't get codes; their shop owner resets them in Staff. Everyone signed in can use **Change password** (key icon in the menu); it needs the current password, keeps this device signed in and signs out the others.

If `docker compose` says a port is already allocated, set `POSTGRES_PORT` (or `REDIS_PORT`) in `.env` to a free port such as `5433`, and use the same port in `DATABASE_URL` (or `REDIS_URL`).

With `WHATSAPP_MOCK_MODE=true`, the OTP is printed in the terminal running `npm run dev`, and the customer page shows a small dev banner. Change the seeded passwords before going live. A super admin does this in `/super-admin` → **People**: add owners, staff or other super admins, reset passwords (typed, or generated and shown once), move someone to another shop, or disable them. A new password, role change or disable signs that person out on every device. From the command line, `npx tsx scripts/set-password.ts <mobile number>` asks for a new password (hidden input) and clears that number's failed sign-in counter, and `npx tsx scripts/add-user.ts <mobile> <super-admin|owner|staff> "<name>" [shop-slug]` sets a random temporary password and saves it to `logins.local.txt` (git-ignored) instead of printing it.

To try the full loop, open the customer page on your phone (same network, use your machine's IP in `APP_URL`) and the queue on your laptop. Tap **Claim visit stamp** and accept it in the queue.

### Everything in Docker

```bash
cp .env.example .env
docker compose up --build
```

The app container runs `prisma db push` and the seed on start (`SEED_ON_START=true` in `docker-compose.yml`; the seed is idempotent). Uploaded logos and banners persist in the `uploads` volume. Compose sets `COOKIE_SECURE=false` because it serves plain HTTP; set it to `true` once you're behind HTTPS.

### Checks

```bash
npx prisma generate
npm run typecheck
npm run build
```

## WhatsApp Business Cloud API

Customers verify only through WhatsApp. No SMS or email is used.

1. In [Meta for Developers](https://developers.facebook.com/), create an app with the **WhatsApp** product and add your business phone number.
2. In WhatsApp Manager, create an **Authentication** message template (for example `stampcraft_otp`) with the **Copy code** button. Add an English (`en`) version, and a Gujarati (`gu`) one if you want Gujarati messages.
3. Create a **System User** with `whatsapp_business_messaging` permission and generate a permanent access token.
4. Sign in as super admin, open **WhatsApp**, and enter the phone number ID, the access token and the template names. Use **Check connection** and **Send a test message**, then turn on **Live sending**.

The access token is stored encrypted (AES-256-GCM) with a key from `SETTINGS_ENCRYPTION_KEY`, or derived from `JWT_SECRET` when that isn't set. If you change the key, enter the token again. The token is never sent back to the browser; the page shows only its last 4 characters.

Until settings are saved on that page, the `WA_*` variables in `.env` apply, so existing setups keep working. The first save copies them, including the token, into the database:

   ```env
   WHATSAPP_MOCK_MODE=false
   WA_GRAPH_VERSION=v21.0
   WA_PHONE_NUMBER_ID=<Phone number ID from the WhatsApp API setup page>
   WA_ACCESS_TOKEN=<system user token>
   WA_OTP_TEMPLATE_NAME=stampcraft_otp
   WA_OTP_LANG_EN=en
   WA_OTP_LANG_GU=gu
   ```

The server calls `POST https://graph.facebook.com/{version}/{phone number ID}/messages` with the code as the body parameter and as the copy-code button parameter. The language matches the customer's current toggle.

OTP rules (Redis): the code is stored only as a SHA-256 hash for 5 minutes. Customers can resend after 60 seconds, get up to 5 codes per hour per number, and have 3 wrong attempts before the code is voided. There is also a per-IP cap of 20 sends per hour. After a successful verification the device keeps a signed, HttpOnly, SameSite=Lax cookie for 365 days, so later scans at any StampCraft shop skip the OTP.

**Reward alerts (optional).** Create a Utility template with three body variables: customer name, reward title and shop name, then turn on **Send reward alerts** on the super admin WhatsApp page. A message goes out when an approved stamp unlocks a milestone. Super admin can block alerts for a shop or set a monthly limit (gear button in the Shops table, column "WhatsApp"); owners can turn alerts off for their shop under **Shop profile › WhatsApp**. OTP codes are never limited per shop.

**Usage.** Every message attempt is logged (kind, result, shop, last 4 digits of the number only) and summarised on the WhatsApp page for the current month, with recent failures and Meta's error text.

## Web Push for merchants

```bash
npm run vapid   # prints a public/private key pair
```

Put the keys in `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`, then rebuild. On `/admin`, tap **Turn on alerts**. On iPhone, Web Push works only after the dashboard is added to the Home Screen (iOS 16.4+). The service worker registers in production builds; in `npm run dev`, append `?sw=1` to the URL to register it.

On Android and desktop Chrome, each request alert has **Accept** and **Decline** buttons, so a request can be handled without opening the dashboard. The alert then turns into "Stamped · name" with an **Undo** button for 30 seconds. iPhone alerts have no buttons; tapping one opens the queue.

## How stamps work

- **Claim:** the customer taps **Claim visit stamp**, which creates a `PENDING` request that expires after 10 minutes. The merchant queue receives it through Redis Pub/Sub and SSE.
- **Approve:** the request is claimed atomically (`PENDING → APPROVED`) inside a Prisma transaction that also updates the card and visit count. The customer's screen gets the update instantly and plays the stamp animation. If the shop has a Google review link, the customer is asked for a review at most once every 30 days, and never again after tapping **Write a review**.
- **Undo and reverse:** for a minute after Accept, Decline or a counter entry, whoever did it can undo it from the toast, the alert or **Today at the counter**. A request undone in time goes back to the queue; a counter entry is reversed. Later the same day, the owner can **Reverse** an accepted stamp or reward given by mistake (staff cannot). Reversing restores the card exactly, or takes off just that stamp or reward if the card changed since, and refuses once the card has started a new round. WhatsApp reward alerts wait a minute so an undone stamp never sends one.
- **Cooldown:** after an approved stamp, Redis blocks new stamp claims for that customer and offer for `cooldownHours` (default 12).
- **Geofence (optional):** if the shop sets `geofenceMeters` and a location, the browser's location is checked with the Haversine formula, allowing up to 100 m of GPS accuracy.
- **Milestones:** each reward is claimable once per card cycle. Redeeming the reward at the full stamp count (for example 5 of 5) resets the card and adds to `completedCycles`. Earlier milestones (for example 3 of 5) are marked used, and stamps keep counting. A full card with an unclaimed reward must be redeemed before more stamps are added.
- **Counter entry:** owners can look up a number, add a customer without a smartphone, and add stamps or redeem rewards directly.

## Roles

| Role | Can do |
| --- | --- |
| `SUPER_ADMIN` | Create, edit, pause or resume shops; manage every login (People); WhatsApp settings; metrics |
| `SHOP_OWNER` | Everything in `/admin` for their shop |
| `STAFF` | Live queue only: accept or decline, and undo their own for a minute. No CRM, export or settings |

Tenant isolation: every tenant table carries `shopId`. Authenticated routes take `shopId` from the session and re-check the user and shop in the database on every request, so disabling a user or shop takes effect immediately.

## Project layout

```
app/
  s/[slug]/            customer portal + per-shop PWA manifest
  admin/               merchant dashboard pages
  super-admin/         tenant management
  api/public/…         OTP, shop view, claim, customer SSE stream
  api/merchant/…       queue, SSE stream, offers, customers, shop, staff, upload, push
  api/super/…          tenants
components/            UI (stamp card, queue, builders, i18n)
lib/                   auth, OTP, WhatsApp, Redis, realtime, stamp engine, validation, i18n
prisma/                schema + seed
public/sw.js           service worker (push, offline page)
```

## Notes for deployment

- Set a strong `JWT_SECRET` (32+ characters) and `APP_URL` (used in printed QR codes).
- If a reverse proxy sits in front, disable response buffering for `/api/public/stream` and `/api/merchant/stream` (the app already sends `X-Accel-Buffering: no`).
- Each open SSE stream holds one Redis subscriber connection. That's fine for a counter screen and a few waiting customers per shop.
- Mount `UPLOAD_DIR` on persistent storage. Files are served from `/api/media/…`.
