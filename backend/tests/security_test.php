<?php
declare(strict_types=1);

/*
 * Card Sathi backend security tests — CLI only, NO database required.
 *
 *   php backend/tests/security_test.php            # warnings allowed
 *   php backend/tests/security_test.php --strict   # warnings also fail
 *
 * Static audits (tokenizer-based, so comments/HTML do not confuse them):
 *  1. Tenant isolation: every SQL literal touching a tenant table in app/
 *     or public/ must be organization-scoped, a published slug/token public
 *     lookup, or a documented warning (id-only write derived from a scoped
 *     or token lookup). app/admin.php is exempt by design (platform admin
 *     is cross-tenant) but must contain the is_platform_admin gate.
 *  2. CSRF: public files handling POST / rendering POST forms must verify
 *     and embed a token.
 *  3. Passwords: password_hash/password_verify present; no md5/sha1.
 *  4. No localStorage/sessionStorage anywhere in the backend (auth and
 *     tenant state are server-side only).
 *  5. No superglobal input interpolated/concatenated into SQL; no
 *     hardcoded secrets/PINs; session cookie flags; login regenerates id.
 *  6. Client-supplied organization_id may only be compared against the
 *     membership-resolved org (mismatch rejected), never trusted.
 * Logic tests: pure helpers from bootstrap/admin (escaping, slugify,
 * pagination clamp, identifier guard, enum parsing shape) without DB.
 */

if (PHP_SAPI !== 'cli') {
    exit("CLI only\n");
}
$strict = in_array('--strict', $argv ?? [], true);
$backend = dirname(__DIR__);
$root = dirname($backend);
$pass = $fail = $warn = 0;
$failures = [];
$warnings = [];

function ok(bool $cond, string $label): void
{
    global $pass, $fail, $failures;
    if ($cond) {
        $pass++;
        echo "PASS  $label\n";
    } else {
        $fail++;
        $failures[] = $label;
        echo "FAIL  $label\n";
    }
}
function note(bool $cond, string $label): void
{
    global $pass, $warn, $warnings;
    if ($cond) {
        $pass++;
        echo "PASS  $label\n";
    } else {
        $warn++;
        $warnings[] = $label;
        echo "WARN  $label\n";
    }
}

/** @return array<string,string> relative path => contents, for *.php under $dir */
function php_files(string $dir, string $base): array
{
    $out = [];
    if (!is_dir($dir)) {
        return $out;
    }
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir));
    foreach ($it as $file) {
        if ($file->isFile() && strtolower($file->getExtension()) === 'php') {
            $path = $file->getPathname();
            $out[str_replace($base . '/', '', $path)] = (string)file_get_contents($path);
        }
    }
    ksort($out);
    return $out;
}

/**
 * String literals via the PHP tokenizer (comments and inline HTML excluded).
 * Interpolated double-quoted strings are reassembled with $var placeholders.
 * @return array<int,array{sql:string,line:int}>
 */
function string_literals(string $code): array
{
    $out = [];
    $tokens = token_get_all($code);
    $inDouble = false;
    $buf = '';
    $bufLine = 1;
    foreach ($tokens as $tok) {
        if ($tok === '"') {
            if ($inDouble) {
                $out[] = ['sql' => $buf, 'line' => $bufLine];
                $buf = '';
            }
            $inDouble = !$inDouble;
            continue;
        }
        if (!is_array($tok)) {
            continue;
        }
        [$id, $text, $line] = $tok;
        if ($inDouble) {
            if ($id === T_ENCAPSED_AND_WHITESPACE) {
                if ($buf === '') {
                    $bufLine = $line;
                }
                $buf .= $text;
            } elseif ($id === T_VARIABLE) {
                $buf .= $text;
            }
        } elseif ($id === T_CONSTANT_ENCAPSED_STRING) {
            $quote = $text[0];
            $inner = substr($text, 1, -1);
            $inner = $quote === "'"
                ? str_replace(['\\\\', "\\'"], ['\\', "'"], $inner)
                : stripcslashes($inner);
            $out[] = ['sql' => $inner, 'line' => $line];
        }
    }
    return $out;
}

$appFiles = php_files($backend . '/app', $backend);
$publicFiles = php_files($backend . '/public', $backend);
$allFiles = $appFiles + $publicFiles;
ok($appFiles !== [] && $publicFiles !== [], 'backend app/ and public/ PHP files found');

// ------------------------------------------------------------ file presence
foreach (['app/admin.php', 'public/admin.php', 'database/migrations/003_admin.sql'] as $rel) {
    ok(is_file($backend . '/' . $rel), "exists: backend/$rel");
}
ok(is_file($root . '/docs/SECURITY.md'), 'exists: docs/SECURITY.md');
$migration003 = (string)@file_get_contents($backend . '/database/migrations/003_admin.sql');
ok(str_contains($migration003, 'is_platform_admin'), 'migration 003 adds users.is_platform_admin');
$adminApp = $appFiles['app/admin.php'] ?? '';
$adminUi = $publicFiles['public/admin.php'] ?? '';
ok(str_contains($adminApp, 'function is_platform_admin')
    && (bool)preg_match('/SELECT[^;]*is_platform_admin[^;]*FROM users/s', $adminApp),
    'admin.php re-reads users.is_platform_admin from DB');
ok(str_contains($adminApp, 'function require_platform_admin'), 'admin.php defines require_platform_admin()');
ok(str_contains($adminUi, 'require_platform_admin()'), 'public/admin.php gates on require_platform_admin()');
ok(str_contains($adminApp, "audit("), 'admin mutations write audit log entries');

// ------------------------------------------------- no browser-side state
$storageHits = [];
foreach ($allFiles as $rel => $code) {
    if (preg_match('/\b(localStorage|sessionStorage)\b/', $code)) {
        $storageHits[] = $rel;
    }
}
ok($storageHits === [], 'no localStorage/sessionStorage in backend'
    . ($storageHits ? ' (found in: ' . implode(', ', $storageHits) . ')' : ''));

// ------------------------------------------------------------- passwords
$joined = implode("\n", $allFiles);
ok(str_contains($joined, 'password_hash('), 'password_hash() used for stored passwords');
ok(str_contains($joined, 'password_verify('), 'password_verify() used at login');
$weak = [];
foreach ($allFiles as $rel => $code) {
    if (preg_match('/\b(md5|sha1)\s*\(/', $code)) {
        $weak[] = $rel;
    }
}
ok($weak === [], 'no md5()/sha1() anywhere in backend'
    . ($weak ? ' (found in: ' . implode(', ', $weak) . ')' : ''));

// ------------------------------------------------------- session hardening
$bootstrap = $appFiles['app/bootstrap.php'] ?? '';
ok(str_contains($bootstrap, "'httponly' => true") || str_contains($bootstrap, "'httponly'=>true"),
    'session cookie is HttpOnly');
ok(str_contains($bootstrap, 'samesite'), 'session cookie sets SameSite');
ok(str_contains($bootstrap, 'random_bytes'), 'CSRF tokens use random_bytes()');
ok(str_contains($bootstrap, 'hash_equals'), 'CSRF comparison uses hash_equals()');
ok(str_contains($joined, 'session_regenerate_id(true)'), 'session id regenerated on login/register');
ok(str_contains($joined, 'login_rate_limited') || str_contains($joined, 'login_attempts'),
    'login rate limiting present');

// ------------------------------------------------------------------- CSRF
foreach ($publicFiles as $rel => $code) {
    $handlesPost = str_contains($code, "'POST'") || str_contains($code, '"POST"')
        || preg_match('/method\s*=\s*["\']post["\']/i', $code);
    if (!$handlesPost) {
        continue;
    }
    $verifies = (bool)preg_match('/csrf_check\s*\(|api_csrf\s*\(|hash_equals\([^)]*_csrf/', $code);
    ok($verifies, "$rel: POST handling verifies CSRF token");
    if (preg_match('/method\s*=\s*["\']post["\']/i', $code)) {
        ok(str_contains($code, '_csrf'), "$rel: POST forms embed _csrf field");
    }
}

// ------------------------------------------- superglobals never reach SQL
$sqlInputHits = [];
foreach ($allFiles as $rel => $code) {
    if (preg_match('/(prepare|query|exec)\s*\([^;]*\$_(GET|POST|REQUEST|COOKIE|FILES)/s', $code)
        || preg_match('/\.\s*\$_(GET|POST|REQUEST|COOKIE)\b/', $code)
        || preg_match('/\$_(GET|POST|REQUEST|COOKIE)\b[^\n;]*\.\s*["\']\s*(SELECT|INSERT|UPDATE|DELETE)/i', $code)) {
        $sqlInputHits[] = $rel;
    }
}
ok($sqlInputHits === [], 'no superglobal input concatenated/interpolated into SQL'
    . ($sqlInputHits ? ' (check: ' . implode(', ', $sqlInputHits) . ')' : ''));

// --------------------------------------------------------- hardcoded secrets
$secretHits = [];
foreach ($allFiles as $rel => $code) {
    if (preg_match('/\b(password|passwd|secret|api_key|pin)\b\s*=\s*[\'"][^\'"]{3,}[\'"]/i', $code)
        || preg_match('/\bpin\b\s*===?\s*[\'"]?\d{4,}[\'"]?/i', $code)) {
        $secretHits[] = $rel;
    }
}
ok($secretHits === [], 'no hardcoded passwords/secrets/PINs in backend code'
    . ($secretHits ? ' (check: ' . implode(', ', $secretHits) . ')' : ''));

// --------------------------------------- client organization_id never trusted
foreach ($allFiles as $rel => $code) {
    if ($rel === 'app/admin.php' || $rel === 'public/admin.php') {
        continue; // platform admin intentionally acts on a chosen org
    }
    if (preg_match('/\$_(GET|POST|REQUEST)\s*\[\s*[\'"]organization_id[\'"]\s*\]/', $code)
        || preg_match('/\$(in|_POST|_GET)\s*\[\s*[\'"]organization_id[\'"]\s*\]/', $code)) {
        $guarded = str_contains($code, 'current_org(') || str_contains($code, 'memberships(');
        ok($guarded, "$rel: client organization_id only checked against membership-resolved org");
    }
}

// ------------------------------------------------- tenant isolation audit
$tenantTables = ['businesses', 'cards', 'card_social_links', 'qr_codes', 'qr_scans',
    'business_hours', 'product_categories', 'products', 'enquiries',
    'analytics_events', 'subscriptions'];
$exempt = ['app/admin.php', 'app/auth.php', 'app/bootstrap.php', 'public/admin.php'];
$scoped = $publicLookup = $tenantQueries = 0;
foreach ($allFiles as $rel => $code) {
    if (in_array($rel, $exempt, true)) {
        continue;
    }
    foreach (string_literals($code) as $lit) {
        $sql = preg_replace('/\s+/', ' ', trim($lit['sql']));
        if (!preg_match('/^(SELECT|INSERT INTO|UPDATE|DELETE FROM)\b/i', $sql)) {
            continue;
        }
        $hit = null;
        foreach ($tenantTables as $table) {
            if (preg_match('/\b' . $table . '\b/i', $sql)) {
                $hit = $table;
                break;
            }
        }
        if ($hit === null) {
            continue;
        }
        $tenantQueries++;
        $where = "$rel:{$lit['line']} $hit";
        $isScoped = (bool)preg_match('/\borganization_id\b/', $sql);
        if (preg_match('/^INSERT INTO/i', $sql)) {
            if ($isScoped) {
                $scoped++;
            } elseif (preg_match('/\b(business_id|card_id|qr_code_id)\b/', $sql)) {
                note(false, "$where INSERT has parent id but no organization_id — verify org is derived server-side");
            } else {
                ok(false, "$where INSERT is not organization-scoped");
            }
        } elseif (preg_match('/^(UPDATE|DELETE FROM)/i', $sql)) {
            if ($isScoped) {
                $scoped++;
            } elseif (!preg_match('/\bWHERE\b/i', $sql)) {
                ok(false, "$where write has no WHERE clause");
            } else {
                note(false, "$where write is id-only — verify id came from a scoped/token lookup");
            }
        } else { // SELECT
            if ($isScoped) {
                $scoped++;
            } elseif (preg_match('/\b(slug|token)\s*=\s*\?/', $sql)) {
                $publicLookup++; // published public profile / QR token lookup
            } else {
                note(false, "$where SELECT is not organization-scoped and not a slug/token lookup");
            }
        }
    }
}
ok($tenantQueries > 0, "tenant query audit scanned $tenantQueries tenant-table SQL literals");
echo "INFO  tenant queries: $scoped organization-scoped, $publicLookup public slug/token lookups, "
    . ($tenantQueries - $scoped - $publicLookup) . " flagged above\n";
note($tenantQueries === 0 || ($scoped + $publicLookup) / max(1, $tenantQueries) >= 0.9,
    'at least 90% of tenant queries are org-scoped or public slug/token lookups');

// Dynamic table-name interpolation must only ever receive internal literals:
// make_token($table) and cs_unique_slug($table) callers pass quoted names.
$dynamicTableBad = [];
foreach ($allFiles as $rel => $code) {
    // cs_unique_slug('table', ...) — first arg must be a literal table name.
    if (preg_match_all('/\bcs_unique_slug\s*\(\s*([^,\)]+)/', $code, $m, PREG_OFFSET_CAPTURE)) {
        foreach ($m[1] as [$arg, $offset]) {
            if (str_contains(substr($code, max(0, $offset - 30), 30), 'function')) {
                continue; // the definition itself
            }
            if (!preg_match('/^[\'"][a-z_]+[\'"]$/', trim($arg))) {
                $dynamicTableBad[] = "$rel cs_unique_slug($arg)";
            }
        }
    }
    // make_token($userId, 'table') — second arg must be a literal table name.
    if (preg_match_all('/\bmake_token\s*\([^,]+,\s*([^\)]+)\)/', $code, $m, PREG_OFFSET_CAPTURE)) {
        foreach ($m[1] as [$arg, $offset]) {
            if (str_contains(substr($code, max(0, $offset - 40), 40), 'function')) {
                continue;
            }
            if (!preg_match('/^[\'"][a-z_]+[\'"]$/', trim($arg))) {
                $dynamicTableBad[] = "$rel make_token(..., $arg)";
            }
        }
    }
}
ok($dynamicTableBad === [], 'dynamic table names only from internal string literals'
    . ($dynamicTableBad ? ' (check: ' . implode(', ', $dynamicTableBad) . ')' : ''));

// ------------------------------------------------------------ logic tests
// Including bootstrap/admin must not need a database connection.
require_once $backend . '/app/admin.php';
ok(e('<script>"x"</script>') === '&lt;script&gt;&quot;x&quot;&lt;/script&gt;', 'e() escapes HTML + quotes');
ok(slugify('Pokhara Cafe & Bakery!') === 'pokhara-cafe-bakery', 'slugify() normalizes names');
ok(slugify('!!!') === 'org', 'slugify() falls back for empty slugs');
ok(admin_clamp_page(0) === [1, 25, 0], 'admin_clamp_page() floors page at 1');
ok(admin_clamp_page(3, 10) === [3, 10, 20], 'admin_clamp_page() computes offset');
ok(admin_clamp_page(1, 10000)[1] === 100, 'admin_clamp_page() caps page size');
ok(admin_like('50%_off') === '%50\\%\\_off%', 'admin_like() escapes LIKE wildcards');
ok(admin_ident('organization_id') === 'organization_id', 'admin_ident() accepts safe identifiers');
$threw = false;
try {
    admin_ident('users; DROP TABLE users');
} catch (InvalidArgumentException $ex) {
    $threw = true;
}
ok($threw, 'admin_ident() rejects injected identifiers');
$hash = password_hash('correct horse battery staple', PASSWORD_DEFAULT);
ok(password_verify('correct horse battery staple', $hash)
    && !password_verify('wrong', $hash), 'password_hash/verify round-trip');
ok(hash_equals('abc', 'abc') && !hash_equals('abc', 'abd'), 'hash_equals sanity (CSRF compare)');

// ------------------------------------------------------------------ summary
echo str_repeat('-', 60) . "\n";
echo "PASS $pass · FAIL $fail · WARN $warn" . ($strict ? ' (strict)' : '') . "\n";
if ($failures) {
    echo "Failures:\n - " . implode("\n - ", $failures) . "\n";
}
if ($warnings) {
    echo "Warnings (review, not blocking" . ($strict ? ' — strict mode fails' : '') . "):\n - "
        . implode("\n - ", $warnings) . "\n";
}
exit(($fail > 0 || ($strict && $warn > 0)) ? 1 : 0);
