# Card Sathi — Project Audit (Phase 1 → Phase 2)

Audited 2026-12-24 against live repo Brishab7/card-sathi (GitHub Pages) and local site source.
Existing frontend tests: 35/35 pass (`tests/test.js` in workspace, not shipped to Pages root).

## Current architecture
- Static site: `index.html` (334 lines), `admin.html`, `assets/js/{app,store,platform,admin}.js` (~4,200 lines), `assets/css/{style,platform}.css`.
- No PHP/MySQL in production. `supabase/schema.sql` is an unused draft.
- Data: browser `localStorage` + self-contained compressed share/QR payload in URL hash. Directory, enquiries, reviews, referrals are browser-local demos (labelled as such).
- QR images generated via external `api.qrserver.com` (share URL sent to third party).
- Admin: fixed owner PIN, SHA-256 hash in client JS — UI gate only, not real authorization.

## Preserve
15 templates, 5-step registration + draft autosave, virtual visiting card (QR opens card, never vCard form), catalogue/menu QR, structured hours/Open Now (Asia/Kathmandu), Google Review button, NFC-ready link + TAP·SCAN·FOLLOW counter stand, Identity Kit downloads, old share-link compatibility (payload v1/v2).

## Critical risks
1. localStorage = no shared directory, no multi-device, data loss on browser clear.
2. Personal/business data encoded in share URLs (anyone with link/photo sees it; cannot revoke).
3. Client-side admin PIN hash is brute-forceable offline (4 digits).
4. QR generation leaks share URLs to qrserver.
5. Demo enquiries/reviews could be mistaken for transmitted data (mitigated by labels).

## Decision
Keep live static frontend untouched. Add `backend/` PHP 8.2+/MySQL (PDO) foundation beside it (Phase 2), migrate cards/businesses in Phase 3 with import of localStorage export. GitHub Pages cannot run PHP — backend needs PHP hosting; Pages remains marketing/demo frontend until cutover approved.
