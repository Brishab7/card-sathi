# Card Sathi — Security

Backend: PHP 8.2+ / MySQL 8 (MariaDB ok), PDO with native prepared
statements (`ATTR_EMULATE_PREPARES=false`), vanilla JS/CSS, no framework.
This document describes what is implemented today and the rules future
code must keep. Run the automated checks with:

```bash
php backend/tests/security_test.php            # warnings allowed
php backend/tests/security_test.php --strict   # warnings fail too
```

No database is needed for the tests. They audit tenant scoping of SQL,
CSRF coverage, password hashing, absence of `localStorage` auth state,
superglobal-to-SQL flows, hardcoded secrets, and pure helper logic.

## Tenant isolation (the core rule)

- Every tenant table (`businesses`, `cards`, `card_social_links`,
  `qr_codes`, `qr_scans`, `business_hours`, `product_categories`,
  `products`, `enquiries`, `analytics_events`, `subscriptions`) carries
  `organization_id` and `UNIQUE(organization_id, id)`. Child rows use
  **composite foreign keys** `(organization_id, parent_id) →
  parent(organization_id, id)`, so a row can never point at another
  tenant's parent even if application code has a bug (migration 002).
- The current organization is resolved **only** from the authenticated
  user's membership (`current_org()` in `backend/app/auth.php`), never
  from a client-supplied organization id. If a client sends an
  `organization_id` that does not match the membership-resolved org, the
  request is rejected (403); switching orgs requires an active membership
  row for the target org.
- Every tenant query in `backend/app/*` and `backend/public/*` must be
  scoped `organization_id = ?` (inserts included). The only exceptions:
  - **Public lookups** by globally-unique `slug` or QR `token`, which only
    ever expose `published` rows and strip internal fields
    (`organization_id`, registration numbers, IP hashes, SKUs) before
    output. QR tokens are printed public codes, not credentials; the
    destination can be changed/paused/revoked without reprinting.
  - **Platform admin** (`backend/app/admin.php`), which is cross-tenant by
    design and gated as described below.
  - Id-only writes derived from a prior scoped/token lookup (flagged as
    warnings by the test suite so a human re-verifies the derivation).
- Role permissions (`owner/admin/manager/staff/viewer` × permission
  slugs) are checked server-side per action (`can()`); hiding a button in
  the UI is never the control.

## Authentication & sessions

- Passwords: `password_hash()` / `password_verify()` only. `md5`/`sha1`
  are banned in the backend (test-enforced). Minimum 8 characters.
- Login is rate-limited per email+IP (5 failures / 15 minutes,
  `login_attempts` table); failures return a generic message.
- Suspended users (`users.status='suspended'`) cannot log in and are
  signed out on their next request (`current_user()` re-checks status).
- Session cookie: `HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS. Session
  id is regenerated on register/login. Auth and tenant state live
  server-side only — **no `localStorage`/`sessionStorage`** anywhere in
  the backend (test-enforced). The legacy frontend's localStorage cards
  are a migration source, never an auth store.
- Password reset / email verification tokens are random 32-byte values,
  stored only as SHA-256 hashes, single-use, 1-hour expiry. Forgot
  password always returns the same message whether the email exists.
- Known gap: email verification is not yet enforced before use, and mail
  is sent with PHP `mail()` — move to authenticated SMTP (SPF/DKIM)
  before relying on reset/verification mail in production. No 2FA yet.

## CSRF

Every state-changing request requires a per-session token
(`random_bytes(32)`, compared with `hash_equals`): form field `_csrf` for
HTML pages, `X-CSRF-Token` header or `_csrf` field for `api.php`.
Mutations are POST-only and redirect after success (PRG). The test suite
fails any public file that handles POST without CSRF verification or
renders a POST form without the token field.

## Platform (super) admin

- A platform admin is a normal user with `users.is_platform_admin = 1`
  (migration `003_admin.sql`). There is **no separate admin password, PIN,
  or web UI to grant the flag** — promotion/revocation is SQL-only, by
  whoever controls the database:
  ```sql
  UPDATE users SET is_platform_admin = 1 WHERE email = 'owner@example.com';
  UPDATE users SET is_platform_admin = 0 WHERE email = 'owner@example.com'; -- revoke
  ```
- `require_platform_admin()` re-reads the flag **from the database on
  every request** (never from the session), so revocation is immediate.
  Denied access returns 403 and is audit-logged (`admin.access_denied`).
- Admin UI: `backend/public/admin.php` (overview stats, users
  suspend/activate, organizations suspend/activate, business moderation
  status, plans CRUD, subscription assignment, analytics overview, audit
  log). All actions POST + CSRF. Guards: an admin cannot suspend
  themselves or the last active platform admin. Plan "delete" deactivates
  (`is_active=0`) so existing subscriptions keep their plan. Assigning a
  live subscription cancels the org's previous live subscription in one
  transaction.
- Every admin mutation writes `audit_logs` (`admin.user.*`, `admin.org.*`,
  `admin.business.*`, `admin.plan.*`, `admin.subscription.assign`) with
  actor, organization (when applicable), meta and IP.

## Injection, output, secrets

- All values reach SQL as bound parameters. Dynamic identifiers (table /
  column names) come only from hardcoded whitelists or
  `INFORMATION_SCHEMA` and are re-validated (`admin_ident()`,
  `cs_unique_slug()`/`make_token()` literal-only callers — test-enforced).
  `LIMIT` values interpolated into SQL are clamped integers.
- Output is escaped with `e()` (`htmlspecialchars(..., ENT_QUOTES)`).
  URLs accepted from users must be `http(s)` (`cs_url()`).
- `config/config.php` holds DB credentials, is git-ignored, and must
  never be committed or pasted into chat. `app/`, `config/`, `database/`,
  `storage/` deny web access via `.htaccess`; point the web root at
  `backend/public/` and serve over HTTPS in production (security headers
  in `public/.htaccess`: `nosniff`, `X-Frame-Options`, `Referrer-Policy`).
- Uploads (future): store outside the web root or under
  `storage/uploads/` with random names, validate MIME by content, never
  execute. Nothing uploaded may be included as PHP.

## Privacy

- Analytics/enquiries store `ip_hash` (SHA-256), never raw IPs.
  `audit_logs` and `login_attempts` store raw IPs for abuse investigation;
  restrict DB access accordingly and prune old rows periodically.
- Public profiles expose only published business/card fields; enquiries
  are visible only to members of the owning organization.

## Operations checklist

1. HTTPS everywhere; redirect HTTP → HTTPS at the host.
2. Back up the database before every migration; migrations are additive
   and recorded in `schema_migrations` (`php database/migrate.php`).
3. After install, confirm `config/config.php` is not web-readable and
   `backend/public/` is the only web root. No setup/installer script is
   left exposed.
4. Keep the platform-admin list tiny; review `admin.*` audit entries.
5. Rotate DB credentials if they ever appear in a screenshot, chat, or
   commit; rotate any user's password via reset flow, never by hand.
6. Run `php backend/tests/security_test.php --strict` before deploys and
   after adding app/public files; review every WARN line.

## Incident basics

- Suspect account compromise: suspend the user (admin UI), revoke
  `is_platform_admin` in SQL if applicable, force password reset, review
  `audit_logs` + `login_attempts` for the account/IP.
- Suspect cross-tenant leak: suspend the affected organization, preserve
  audit logs, reproduce with two test orgs before re-enabling.
- Leaked DB credentials: rotate immediately, then audit `users` for
  unexpected `is_platform_admin = 1` rows.
