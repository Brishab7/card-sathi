-- Card Sathi Phase: platform (super) admin flag.
-- MySQL 8 / MariaDB 10.4+, InnoDB utf8mb4. Additive only; run after 001/002.
-- migrate.php records applied files in schema_migrations, so this runs once.
--
-- There is deliberately NO web UI to grant platform admin. Promote the first
-- (and any later) platform admin directly in MySQL/phpMyAdmin, e.g.:
--   UPDATE users SET is_platform_admin = 1 WHERE email = 'owner@example.com';
-- Revoke the same way with = 0. The check is re-read from the database on
-- every admin request (app/admin.php), so revocation takes effect immediately.
ALTER TABLE users
  ADD COLUMN is_platform_admin TINYINT(1) NOT NULL DEFAULT 0 AFTER status,
  ADD KEY idx_users_platform_admin (is_platform_admin, status);
