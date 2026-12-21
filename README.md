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
cd site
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
site/
  index.html            Landing + registration + directory + card profile
  admin.html            Local admin panel
  manifest.json         PWA basics
  favicon.svg
  assets/css/style.css
  assets/js/store.js    Shared data layer (validation, QR hash, vCard, CSV)
  assets/js/app.js      Public app
  assets/js/admin.js    Admin panel
  supabase/schema.sql   Phase-2 backend schema + RLS
```

## Licence

MIT © 2026 Brishab Chalise. See `LICENSE`.
