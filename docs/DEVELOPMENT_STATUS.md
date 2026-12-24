# Development Status

Updated: 2026-12-24

## Where things stand

Card Sathi is a live static frontend (GitHub Pages) plus a Phase-2
PHP/MySQL backend foundation that is **not yet connected to the frontend**
and **not yet runtime-tested on PHP hosting**. Cards, catalogue, menu,
enquiries and reviews still live in the browser (localStorage + QR/share
link) until Phase 3.

## Done

- **Phase 1 audit docs** — `PROJECT_AUDIT.md`, `CURRENT_FEATURES.md`,
  `TECHNICAL_DEBT.md`, `MIGRATION_PLAN.md` in this folder.
- **Static platform (live)** — landing, 15 card designs, 5-step
  registration with draft autosave, directory (search/filter/sort,
  open-now in Asia/Kathmandu), owner dashboard, catalogue + digital menu,
  QR Studio (profile/menu/catalogue QR, PNG/SVG, poster/table/counter/
  visiting-card downloads, Google Review link, NFC copy-link + NTAG steps,
  TAP·SCAN·FOLLOW stand), offers, demo reviews/enquiries (labelled demo,
  device-local), completeness score, Identity Kit, local admin panel.
  QR payload v2 keeps rich links scannable (~916 chars for the sample
  cafe); old share links keep decoding.
- **Premium UI polish (2026-12-24, CSS only)** — design system consolidated
  on navy `#14233B` / teal `#087F8C` / off-white `#F7F8FA`, Manrope
  headings + Inter body, light theme only, text-only nav (no emoji).
  Added consistent `:focus-visible` rings, button/chip/tab active and
  disabled states, input hover/focus/invalid/disabled states, FAQ
  open/close affordance, hover lift on cards/templates (off under
  `prefers-reduced-motion`), `forced-colors` support, and responsive
  refinement at 1024/820/640/560/380/360px (16px inputs on mobile to stop
  iOS focus zoom). No JS hooks, IDs or classes were changed; the only
  `index.html` change was head metadata (`color-scheme`) and CSS cache
  version. Still needs a real-device visual check before calling it final.
- **Phase 2 backend foundation** in `backend/` — migrations (users,
  organizations, organization_members, roles, permissions,
  role_permissions, password_reset_tokens, email_verifications,
  login_attempts, audit_logs), auth register/login/logout/reset, CSRF,
  login rate limiting, server-side tenant resolution. See
  `backend/README.md`. Static checks only in the build VM (no PHP/MySQL
  runtime there): brace balance, SQL review, JS syntax.
- **Tests** — core-logic suite `tests/test.js` (in the
  digital-business-card workspace; its `store.js` is identical to
  `assets/js/store.js` here): **35/35 passed** on 2026-12-24, including QR
  round-trips, open-now logic and old-link backward compatibility.

## Pending / limits (honest)

- **Backend not runtime-tested** until PHP hosting/XAMPP: run migrations,
  register/login/reset, and the two-organization cross-tenant test
  (switching to a non-member organization must return 403).
- **GitHub Pages cannot run PHP** — the backend needs PHP/MySQL hosting;
  the live frontend stays static until cutover is approved.
- **Cards/business data migration = Phase 3** (cards + dynamic QR +
  public profiles + localStorage JSON import). Until then there is no
  central directory sync, no transmitted enquiries, no real reviews.
- **Email** uses PHP `mail()`; configure SMTP/host mail + SPF/DKIM for
  production or reset mail may land in spam.
- **Payments are not processed.** The payment QR is a business-uploaded
  image only — no verification, confirmation, refunds or gateway
  (eSewa/Khalti merchant etc.) integration. No paid plans yet.
- **Local admin PIN is a device lock**, not server authentication.

## Next task

1. Backend smoke test on XAMPP/PHP hosting (migrate → register → login →
   reset → second organization → cross-tenant 403).
2. Real-device visual check of the premium UI (phone + desktop, keyboard
   focus through nav/form/dashboard tabs).
3. Phase 3 after the smoke test: cards + dynamic QR + public profiles +
   import, keeping old QR links decoding in the frontend.

## Update 2026-12-24 — Meta-level Phase 3-4 build
- Backend: migrations 002 (businesses/cards/dynamic QR/catalogue/enquiries/analytics/plans/subscriptions, composite tenant FKs) + 003 (platform admin).
- Services: app/cards.php, app/business.php, app/admin.php; public card.php, qr.php, api.php, admin.php (super admin).
- Security: backend/tests/security_test.php, docs/SECURITY.md, CSRF empty-token fix.
- Premium UI polish v3 navy/teal. Frontend tests 35/35.
- NOT runtime-tested: no PHP/MySQL in build VM. Needs XAMPP/PHP hosting: config, migrate 001-003, register, promote admin SQL, two-org isolation test.
- Payment gateway NOT integrated (plans/subscriptions structure only); GitHub Pages cannot run PHP.
