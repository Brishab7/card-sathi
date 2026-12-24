# Card Sathi Backend — Phase 2

PHP 8.2+ / MySQL 8 (MariaDB ok), PDO, vanilla JS/CSS. No frameworks,
no Composer dependencies.

**Scope of this phase:** authentication (register / login / logout /
password reset), users, organizations, organization members,
roles/permissions, audit log, CSRF protection, login rate limiting, and
server-side tenant (organization) resolution. Cards/businesses, dynamic
QR, public profiles, catalogue, enquiries and billing are later phases —
the live static frontend keeps serving those from localStorage + QR links
until cutover.

## Requirements

- PHP 8.2+ with `pdo_mysql` (and `mbstring` recommended)
- MySQL 8 or MariaDB, one empty database (e.g. `card_sathi`)
- HTTPS in production (sessions/cookies assume a secure origin)
- A mail route for password reset (see Limits)

## Install — XAMPP (local test)

1. Start Apache + MySQL. Create an empty database `card_sathi`
   (phpMyAdmin or `CREATE DATABASE card_sathi;`).
2. Copy `config/config.example.php` → `config/config.php` and set DB
   host/name/user/password + `app_url`. XAMPP MySQL on port 3308 example:
   host `127.0.0.1:3308`. **Never commit `config.php` or share its
   password in chat/screenshots.**
   Alternatively set environment variables instead of editing the file:
   `CS_DB_HOST`, `CS_DB_NAME`, `CS_DB_USER`, `CS_DB_PASS`, `CS_APP_URL`,
   `CS_MAIL_FROM`.
3. Run the migration:
   `php database/migrate.php`
   (or import `database/migrations/001_phase2_foundation.sql` in
   phpMyAdmin). Back up the database before every future migration;
   migrations are additive.
4. Open `backend/public/` in the browser (or point a vhost's web root at
   `backend/public` — never expose `backend/` itself, `config/`, or
   `database/` as web-accessible).
5. Smoke test: register (creates user + organization + owner membership)
   → logout → login → forgot/reset password → create a second
   organization → switch between them. **Cross-tenant check:** switching
   to an organization id you are not a member of must return **403**.

## Install — PHP shared hosting / VPS

1. Create the MySQL database + user in the hosting panel; note the DB
   host the panel gives you (often not `localhost` — use exactly what the
   panel shows).
2. Upload `backend/` outside the public web root if the host allows it;
   point the domain/subdomain document root at `backend/public`. If the
   host forces everything under `public_html`, keep `config/`,
   `database/`, `app/` and `storage/` deny-ruled (`.htaccess`
   `Require all denied`) and verify by trying to open them in a browser —
   they must not load.
3. Create `config/config.php` on the server only (file manager / SFTP),
   with the real credentials and the production `app_url` (https).
4. Import `database/migrations/001_phase2_foundation.sql` via phpMyAdmin
   (or run `php database/migrate.php` over SSH if available).
5. Enable HTTPS (free Let's Encrypt on most hosts) before real users
   register. Run the same smoke test as XAMPP, including the 403
   cross-tenant check.

## Security checklist

- `config/config.php` never committed, never pasted in chat; rotate the
  DB password if it ever appears in a screenshot.
- `debug` stays `false` in production.
- Web root is `backend/public` only; `setup`/migration files are not
  reachable from the browser after install.
- Sessions over HTTPS only; CSRF tokens on every form (already wired —
  keep it that way for new forms).
- Back up the database before migrations and before any cutover.

## Honest limits

- **GitHub Pages cannot run this** — it is static-only. The live frontend
  stays on Pages until the backend is smoke-tested on PHP hosting and
  cutover is explicitly approved.
- **Email uses PHP `mail()`** — fine for local testing; production needs
  SMTP/host mail with SPF/DKIM or password-reset mail may land in spam.
- **No payments** — no gateway, no billing, no paid plans in this phase.
  The frontend "payment QR" remains a business-uploaded image; nothing
  here verifies or processes a payment.
- **Not runtime-tested yet** — built and statically checked (brace
  balance, SQL review) without a PHP/MySQL runtime. First real test is
  the XAMPP/hosting smoke test above; treat any 500 as a bug to report
  with the exact step, not something to work around by editing live.
- **No frontend integration yet** — registering here does not create a
  card, and existing localStorage cards are not imported. That is
  Phase 3 (cards + dynamic QR + public profiles + JSON import), keeping
  old QR links decoding in the frontend.
