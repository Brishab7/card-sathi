# Card Sathi — One QR. Your Entire Business.

**Free premium digital visiting cards for every business in Nepal.**
Register a business, pick a ready-made design, and instantly get a shareable
digital visiting card with a QR code. Anyone who scans the QR sees that
business's card — call, WhatsApp, directions, save contact, services with
prices, offers and payment QR, all in one tap.

Made in Pokhara, Nepal by **Brishab Chalise**.

## Next-generation platform (frontend testing)

Industry-specific profiles (restaurant/cafe, hotel, retail, photography,
clinic, salon, real estate, travel, education, professional services),
product catalogue with NPR prices, digital menu builder with veg/spicy/
popular badges and menu-only QR mode (`#/m/...`), catalogue-only mode
(`#/p/...`), structured weekly hours with Nepal-time Open Now, demo
enquiry inbox (browser-local, not transmitted), QR Studio (colours,
poster/table/counter/visiting-card downloads), advanced card editor with
undo/redo, demo-labelled reviews, offers with expiry, profile completeness
score, Business Identity Kit downloads, referral demo, owner dashboard and
expanded directory discovery. Still frontend-only: records live in
localStorage and inside share/QR links; reviews, gallery and item photos
do not travel in the QR payload. A shared backend remains the next phase
for nationwide sync, real enquiries/reviews and central admin security.

## Platform architecture

Card Sathi is two layers, deliberately kept separate until cutover:

| Layer | Where | What it does today |
|---|---|---|
| **Static frontend** (live) | `index.html`, `admin.html`, `assets/css/{style,platform}.css`, `assets/js/{store,app,platform,admin}.js` | Landing, 15 designs, 5-step registration, directory, owner dashboard, QR Studio, public card/menu/catalogue profiles. No build step; runs on GitHub Pages or any static host. Records live in the browser's localStorage and inside the share/QR link hash (`#/c/…`, `#/m/…`, `#/p/…`). |
| **PHP/MySQL backend** (Phase 2 foundation) | `backend/` — see [`backend/README.md`](backend/README.md) | Auth (register/login/logout/password reset), users, organizations, members, roles/permissions, audit log, CSRF + login rate limiting, server-side tenant (organization) resolution. **Cards/businesses are not in the backend yet** (Phase 3). |
| **Supabase schema** (alternative) | `supabase/schema.sql` | An alternative shared-backend path with Row Level Security. Not wired to the frontend; pick one backend path, not both. |

Design system: navy `#14233B`, teal `#087F8C`, off-white `#F7F8FA`,
Manrope for headings, Inter for body. Light theme only.

Data flow today: register → record saved on that device → QR/share link
carries a compact copy of the card → anyone scanning opens the card on any
phone. There is no central sync yet, so another phone's directory does not
automatically show the listing. Old QR/share links keep decoding.

## Install the backend (summary)

Full steps, XAMPP/shared-hosting notes and security checklist:
[`backend/README.md`](backend/README.md). In short: PHP 8.2+ / MySQL 8
(MariaDB ok) → create database `card_sathi` → copy
`backend/config/config.example.php` to `config.php` (never commit it) →
run `php backend/database/migrate.php` → point the web root at
`backend/public` over HTTPS.

## Honest hosting & payment limits

- **GitHub Pages is static only** — it cannot run PHP/MySQL, so the backend
  needs PHP hosting (e.g. existing shared hosting, a VPS, or XAMPP locally
  for testing). The live frontend stays on Pages until cutover is approved.
- **No online payments are processed.** The "payment QR" is only an image
  the business uploads (eSewa/Khalti/FonePay/bank); Card Sathi does not
  verify it, take a cut, confirm payment, or handle refunds/disputes.
  Customers must confirm the payee name in their own payment app.
- **No paid plans yet** — pricing shown is NPR 0 basics; Pro/billing is
  roadmap only, with no payment gateway (eSewa/Khalti merchant, Stripe…)
  integrated.
- **Email** uses PHP `mail()`; password-reset mail may land in spam until
  SMTP/host mail with SPF/DKIM is configured on the PHP host.
- **Admin PIN / demo reviews / demo enquiries are device-local**, not
  server security or transmitted messages. Real accounts, moderation,
  enquiries and reviews arrive with the backend phases.

## What's in this MVP (static v1)

Plain HTML/CSS/JavaScript, no build step. Works on GitHub Pages or any
static host.

- **Landing page** — hero, how it works, 15-template showcase (luxury, minimal, gradient, cafe, hotel, retail, studio, medical, corporate, real estate, beauty, travel + legacy designs), public directory with
  search + category/city filters, featured/newest/name sort, open-now filter.
- **Registration** — guided 5-step form (Basic / Details / Services / Design / Preview+Publish) with progress, inline validation and optional fields; business name, contact person, category, tagline,
  description, phone/WhatsApp (Nepal +977 formatting), email, address,
  city, opening hours, website, Facebook, Instagram, TikTok, YouTube,
  LinkedIn, Google Maps, services/tags, services with prices (one per
  line), established year, languages, areas served, home-delivery flag,
  current offer, enquiry preference, logo + cover + owner photos
  (validated, downscaled in-browser), optional payment QR upload
  (eSewa/Khalti/FonePay/bank), template + accent colour + typography + logo position, consent checkbox,
  honeypot anti-spam field and a simple rate-limit between registrations.
- **Live preview** — flip card (front/back) updates while typing.
- **Shareable card link + QR** — business essentials are encoded compactly
  in the URL hash (`#/c/...`), so scanning the QR opens that business's
  visiting card directly, no backend needed. Images and the payment QR are
  excluded from the QR payload to keep it scannable (a tiny logo may be
  included). Payload v2 (tuple items + compressed schedule + LZSS, `z2.`
  prefix) cut the rich sample-cafe link from 2,822 to 916 characters; if a
  link would still exceed ~1,000 characters, item descriptions/terms are
  dropped from the QR payload only (name/price/category/veg/spicy/popular
  stay, local record untouched). Old share links keep decoding; publish
  this version before printing QRs it generates. QR images use error
  correction level L with no logo overlaid on the code itself. **Download QR Card** saves a polished printable PNG visiting
  card/poster (name, category, phone, "Scan to view our digital visiting
  card", Card Sathi branding); plain QR PNG and SVG downloads are also available.
- **Card profile** — call / WhatsApp enquiry (prefilled) / email /
  directions / website / socials, Save Contact (.vcf), Share (Web Share
  API), Share on WhatsApp, copy link, print card, offer banner, gallery,
  services with prices, payment QR section, open-now indicator, areas,
  languages, verified/featured badges, local view counter, last-updated
  date, report-this-business link.
- **Admin panel** (`admin.html`) — dashboard stats, search/filter by
  status/category, approve/reject, feature, verify/unverify, edit, delete,
  view card, duplicate warnings, scan/view counts, payment-QR indicator,
  CSV + JSON export, JSON import, clear/show samples.
- **PWA basics** — manifest + theme colour; SEO/OG meta; privacy & terms
  modal; bilingual (English/Nepali) key labels.

## Honest limitations of the static MVP

- Records are stored in **this browser's localStorage**. A business
  registered on one phone does **not** automatically appear in the
  directory on another phone. The share/QR link itself works everywhere
  because the card data travels inside the link.
- The admin PIN is a **local device lock** (hashed in localStorage), not
  server security. Anyone with the device/browser profile can bypass it.
  Do not treat it as real authentication.
- View/scan counts are local to the device that opened the card.
- QR links are long compared with short URLs. Production should use
  short slug URLs like `cardsathi.example/b/revival-cafe` (backend phase).

## Run locally

```bash
# from the repository root (this folder)
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy free on GitHub Pages

1. Create a new GitHub repository (e.g. `card-sathi`) and push the contents
   of this `site/` folder to the `main` branch.
2. Repository **Settings → Pages → Source: Deploy from a branch →
   Branch: main → / (root) → Save**.
3. Your site goes live at `https://<username>.github.io/card-sathi/`.
   QR codes and share links automatically use whatever address the site
   is opened from, so they keep working after deployment.

## Phase 2 roadmap (shared backend)

To truly serve thousands of businesses with one shared directory:

1. **Backend** — Supabase (schema ready in `supabase/schema.sql`),
   Firebase, or PHP/MySQL on existing hosting.
2. **Owner accounts** — login + private edit link per business; claim flow.
3. **Short slug URLs** — `/b/revival-cafe` for cleaner, denser QR codes.
4. **Real scan analytics** — server-side view counts, daily scans, sources.
5. **Moderation queue** — reports table, spam checks, captcha/rate limits.
6. **Reviews & ratings**, appointments/orders, enquiry inbox.
7. **Multi-branch & staff cards**, NFC card support.
8. **Paid featured listings** and a custom domain.

### Supabase notes

- Run `supabase/schema.sql` in the Supabase SQL editor. It creates
  `businesses`, `admins`, `reports`, Row Level Security policies
  (public reads approved only; public inserts must be `pending` and cannot
  self-verify/feature; owners edit their own; admins manage all), and an
  `increment_business_views(slug)` RPC for scan counting.
- Use the **anon key + RLS** in the browser. Never ship the service-role key.
- Store logo/cover/payment-QR images in a public Storage bucket with
  owner-only write policies and size/type validation.
- Add captcha + rate limiting on registration before public launch.

## Privacy & moderation

- Only register a business you own or represent, with correct details.
- Contact details submitted are shown publicly on the card and instantly
  in the directory on the registering device — the form asks for consent.
  Drafts auto-save text fields only (no photos) in localStorage.
- Never upload passwords or identity/bank documents. Payment QR images
  are public if uploaded; customers should confirm the payee name.
- Admins can approve, reject, verify, feature or delete listings.

## Project structure

```
index.html              Landing + registration + directory + dashboard + card profile
admin.html              Local (device) admin panel
manifest.json           PWA basics
favicon.svg
assets/css/style.css    Design system (navy/teal/off-white, Manrope/Inter)
assets/css/platform.css Dashboard, QR Studio, public profile sections
assets/js/store.js      Shared data layer (validation, QR hash, vCard, CSV)
assets/js/app.js        Public app
assets/js/platform.js   Dashboard / catalogue / menu / QR Studio
assets/js/admin.js      Admin panel
backend/                Phase-2 PHP/MySQL backend (auth + organizations)
docs/                   Audit, current features, migration plan, status
supabase/schema.sql     Alternative backend schema + RLS (not wired up)
```

## Licence

MIT © 2026 Brishab Chalise. See `LICENSE`.
