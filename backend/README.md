# Card Sathi Backend — Phase 2
PHP 8.2+ / MySQL 8 (MariaDB ok), PDO, vanilla JS/CSS. No frameworks.
## Install (XAMPP or PHP hosting)
1. Create empty MySQL database `card_sathi`.
2. Copy `config/config.example.php` → `config/config.php`, set DB host/name/user/pass + app_url. XAMPP port 3308 example: host `127.0.0.1:3308`. Never commit config.php.
3. Run `php database/migrate.php` (or import `database/migrations/001_phase2_foundation.sql` in phpMyAdmin).
4. Point web root to `backend/public` (or open `backend/public/` on XAMPP). HTTPS in production.
5. Test: register (creates user + organization + owner), logout/login, forgot/reset, create second organization, switch. Cross-tenant: switching to a non-member organization id must 403.
GitHub Pages cannot run PHP; live frontend stays as-is until cutover.
