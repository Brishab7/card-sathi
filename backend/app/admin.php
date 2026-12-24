<?php
declare(strict_types=1);
require_once __DIR__.'/auth.php';

/*
 * Platform (super) admin layer.
 *
 * Authorization model:
 *  - A platform admin is a normal user whose users.is_platform_admin = 1
 *    (migration 003_admin.sql). There is no separate admin password/PIN and
 *    no web UI to grant the flag; promotion/revocation is SQL-only.
 *  - The flag is re-read from the database on EVERY admin request, never
 *    trusted from the session, so revoking it takes effect immediately.
 *  - Platform admins intentionally operate cross-tenant (moderation,
 *    billing). That is why queries in this file are not organization-scoped;
 *    every other app file must be (enforced/audited by tests/security_test.php).
 *  - Every mutation writes an audit_logs row via audit().
 *
 * Schema tolerance: migration 002 (businesses/cards/products/enquiries/
 * analytics_events/plans/subscriptions) is owned by another workstream, so
 * optional tables/columns are discovered via INFORMATION_SCHEMA and missing
 * pieces degrade to "not available yet" instead of a 500. Identifiers used
 * in dynamic SQL only ever come from hardcoded whitelists below or from
 * INFORMATION_SCHEMA, and are re-validated with admin_ident(); all values
 * are bound parameters.
 */

// ---------------------------------------------------------------- utilities

function admin_ident(string $name): string
{
    if (!preg_match('/^[a-z_][a-z0-9_]*$/', $name)) {
        throw new InvalidArgumentException('Invalid identifier.');
    }
    return $name;
}

/** @return array<string,string> column name => COLUMN_TYPE (empty if no table) */
function admin_columns(string $table): array
{
    static $cache = [];
    $table = admin_ident($table);
    if (isset($cache[$table])) {
        return $cache[$table];
    }
    $st = db()->prepare(
        'SELECT COLUMN_NAME, COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?'
    );
    $st->execute([$table]);
    $cols = [];
    foreach ($st->fetchAll() as $row) {
        $cols[(string)$row['COLUMN_NAME']] = (string)$row['COLUMN_TYPE'];
    }
    return $cache[$table] = $cols;
}

function admin_table_exists(string $table): bool
{
    return admin_columns($table) !== [];
}

/** First candidate column that exists on $table, or null. */
function admin_col(string $table, array $candidates): ?string
{
    $cols = admin_columns($table);
    foreach ($candidates as $c) {
        if (isset($cols[$c])) {
            return $c;
        }
    }
    return null;
}

/** ENUM values of a column, or [] when it is not an enum / does not exist. */
function admin_enum_values(string $table, string $column): array
{
    $type = admin_columns($table)[$column] ?? '';
    if (!str_starts_with(strtolower($type), 'enum(')) {
        return [];
    }
    preg_match_all("/'((?:[^']|'')*)'/", $type, $m);
    return array_map(static fn($v) => str_replace("''", "'", $v), $m[1]);
}

function admin_clamp_page($page, int $perPage = 25): array
{
    $page = max(1, (int)$page);
    $perPage = max(5, min(100, $perPage));
    return [$page, $perPage, ($page - 1) * $perPage];
}

function admin_like(string $q): string
{
    return '%' . addcslashes($q, '%_\\') . '%';
}

/** Count rows; $where is a hardcoded fragment with ? placeholders only. */
function admin_count(string $table, string $where = '', array $params = []): ?int
{
    if (!admin_table_exists($table)) {
        return null;
    }
    $sql = 'SELECT COUNT(*) FROM ' . admin_ident($table) . ($where !== '' ? ' WHERE ' . $where : '');
    $st = db()->prepare($sql);
    $st->execute($params);
    return (int)$st->fetchColumn();
}

/** Insert only the $data keys that are real columns of $table. Returns new id. */
function admin_insert(string $table, array $data): int
{
    $cols = admin_columns($table);
    $use = [];
    foreach ($data as $k => $v) {
        if (isset($cols[$k]) && $v !== null) {
            $use[admin_ident($k)] = $v;
        }
    }
    if ($use === []) {
        throw new RuntimeException("Nothing insertable for $table (schema mismatch).");
    }
    $names = array_keys($use);
    $sql = 'INSERT INTO ' . admin_ident($table)
        . ' (' . implode(',', $names) . ') VALUES (' . implode(',', array_fill(0, count($names), '?')) . ')';
    db()->prepare($sql)->execute(array_values($use));
    return (int)db()->lastInsertId();
}

/** Update only real columns of $table for one id. Returns affected rows. */
function admin_update_by_id(string $table, int $id, array $data): int
{
    $cols = admin_columns($table);
    $sets = [];
    $params = [];
    foreach ($data as $k => $v) {
        if (isset($cols[$k])) {
            $sets[] = admin_ident($k) . ' = ?';
            $params[] = $v;
        }
    }
    if ($sets === []) {
        throw new RuntimeException("Nothing updatable for $table (schema mismatch).");
    }
    $params[] = $id;
    $st = db()->prepare('UPDATE ' . admin_ident($table) . ' SET ' . implode(',', $sets) . ' WHERE id = ?');
    $st->execute($params);
    return $st->rowCount();
}

// ------------------------------------------------------------- authorization

/** Fresh DB check; false when the flag column/migration is not there yet. */
function is_platform_admin(array $user): bool
{
    if (!isset(admin_columns('users')['is_platform_admin'])) {
        return false;
    }
    $st = db()->prepare(
        "SELECT is_platform_admin FROM users WHERE id = ? AND status = 'active'"
    );
    $st->execute([(int)$user['id']]);
    return (int)$st->fetchColumn() === 1;
}

/** Gate for every admin page/action. 403 (not a redirect loop) when denied. */
function require_platform_admin(): array
{
    $user = require_user();
    if (!is_platform_admin($user)) {
        audit(null, (int)$user['id'], 'admin.access_denied');
        http_response_code(403);
        exit('Forbidden. Platform admin access only.');
    }
    return $user;
}

// -------------------------------------------------------------------- stats

function admin_stats(): array
{
    $since30 = admin_col('analytics_events', ['created_at']);
    return [
        'users_total'        => admin_count('users'),
        'users_active'       => admin_count('users', "status = 'active'"),
        'users_suspended'    => admin_count('users', "status = 'suspended'"),
        'platform_admins'    => isset(admin_columns('users')['is_platform_admin'])
            ? admin_count('users', 'is_platform_admin = 1') : null,
        'organizations'      => admin_count('organizations'),
        'orgs_suspended'     => admin_count('organizations', "status = 'suspended'"),
        'businesses'         => admin_count('businesses'),
        'cards'              => admin_count('cards'),
        'products'           => admin_count('products'),
        'enquiries'          => admin_count('enquiries'),
        'plans'              => admin_count('plans'),
        'subscriptions'      => admin_count('subscriptions'),
        'subscriptions_active' => admin_col('subscriptions', ['status'])
            ? admin_count('subscriptions', "status IN ('active','trialing')") : null,
        'events_30d'         => ($since30 && admin_table_exists('analytics_events'))
            ? admin_count('analytics_events', "$since30 >= NOW() - INTERVAL 30 DAY") : null,
        'audit_entries'      => admin_count('audit_logs'),
    ];
}

// -------------------------------------------------------------------- users

function admin_list_users(string $search = '', int $page = 1, int $perPage = 25): array
{
    [$page, $perPage, $offset] = admin_clamp_page($page, $perPage);
    $flag = isset(admin_columns('users')['is_platform_admin']) ? 'u.is_platform_admin' : '0 AS is_platform_admin';
    $where = '';
    $params = [];
    if ($search !== '') {
        $where = 'WHERE u.name LIKE ? OR u.email LIKE ?';
        $params = [admin_like($search), admin_like($search)];
    }
    $total = admin_count('users', $search !== '' ? 'name LIKE ? OR email LIKE ?' : '', $params) ?? 0;
    $st = db()->prepare(
        "SELECT u.id, u.name, u.email, u.status, $flag, u.email_verified_at,
                u.last_login_at, u.created_at,
                (SELECT COUNT(*) FROM organization_members m WHERE m.user_id = u.id) AS org_count
         FROM users u $where ORDER BY u.id DESC LIMIT $perPage OFFSET $offset"
    );
    $st->execute($params);
    return ['rows' => $st->fetchAll(), 'total' => $total, 'page' => $page, 'per_page' => $perPage];
}

function admin_set_user_status(array $admin, int $userId, string $status): string
{
    if (!in_array($status, ['active', 'suspended'], true)) {
        throw new InvalidArgumentException('Invalid user status.');
    }
    if ($status === 'suspended' && $userId === (int)$admin['id']) {
        throw new RuntimeException('You cannot suspend your own account.');
    }
    $st = db()->prepare('SELECT id, email, status FROM users WHERE id = ?');
    $st->execute([$userId]);
    $target = $st->fetch();
    if (!$target) {
        throw new RuntimeException('User not found.');
    }
    if ($status === 'suspended'
        && isset(admin_columns('users')['is_platform_admin'])
        && is_platform_admin(['id' => $userId])) {
        $admins = admin_count('users', "is_platform_admin = 1 AND status = 'active'") ?? 0;
        if ($admins <= 1) {
            throw new RuntimeException('Cannot suspend the last active platform admin.');
        }
    }
    db()->prepare('UPDATE users SET status = ? WHERE id = ?')->execute([$status, $userId]);
    audit(null, (int)$admin['id'], 'admin.user.' . $status, ['user_id' => $userId, 'email' => $target['email']]);
    return 'User ' . $target['email'] . ' is now ' . $status . '.';
}

// ------------------------------------------------------------- organizations

function admin_list_orgs(string $search = '', int $page = 1, int $perPage = 25): array
{
    [$page, $perPage, $offset] = admin_clamp_page($page, $perPage);
    $where = '';
    $params = [];
    if ($search !== '') {
        $where = 'WHERE o.name LIKE ? OR o.slug LIKE ?';
        $params = [admin_like($search), admin_like($search)];
    }
    $total = admin_count('organizations', $search !== '' ? 'name LIKE ? OR slug LIKE ?' : '', $params) ?? 0;
    $biz = admin_table_exists('businesses') && admin_col('businesses', ['organization_id'])
        ? '(SELECT COUNT(*) FROM businesses b WHERE b.organization_id = o.id) AS business_count'
        : 'NULL AS business_count';
    $st = db()->prepare(
        "SELECT o.id, o.name, o.slug, o.status, o.timezone, o.currency, o.created_at,
                (SELECT COUNT(*) FROM organization_members m WHERE m.organization_id = o.id) AS member_count,
                $biz
         FROM organizations o $where ORDER BY o.id DESC LIMIT $perPage OFFSET $offset"
    );
    $st->execute($params);
    return ['rows' => $st->fetchAll(), 'total' => $total, 'page' => $page, 'per_page' => $perPage];
}

function admin_set_org_status(array $admin, int $orgId, string $status): string
{
    if (!in_array($status, ['active', 'suspended'], true)) {
        throw new InvalidArgumentException('Invalid organization status.');
    }
    $st = db()->prepare('SELECT id, name FROM organizations WHERE id = ?');
    $st->execute([$orgId]);
    $org = $st->fetch();
    if (!$org) {
        throw new RuntimeException('Organization not found.');
    }
    db()->prepare('UPDATE organizations SET status = ? WHERE id = ?')->execute([$status, $orgId]);
    audit($orgId, (int)$admin['id'], 'admin.org.' . $status, ['organization_id' => $orgId]);
    return 'Organization ' . $org['name'] . ' is now ' . $status . '.';
}

// --------------------------------------------------------------- businesses

/** Moderation status column: `status` preferred, `moderation_status` accepted. */
function admin_business_status_column(): ?string
{
    return admin_col('businesses', ['status', 'moderation_status']);
}

function admin_business_status_options(): array
{
    $col = admin_business_status_column();
    if ($col === null) {
        return [];
    }
    $enum = admin_enum_values('businesses', $col);
    return $enum !== [] ? $enum : ['pending', 'approved', 'active', 'suspended', 'rejected'];
}

function admin_list_businesses(string $search = '', int $page = 1, int $perPage = 25): array
{
    if (!admin_table_exists('businesses')) {
        return ['rows' => [], 'total' => 0, 'page' => 1, 'per_page' => $perPage, 'available' => false];
    }
    [$page, $perPage, $offset] = admin_clamp_page($page, $perPage);
    $nameCol = admin_col('businesses', ['name', 'business_name', 'title']) ?? 'id';
    $hasOrg = admin_col('businesses', ['organization_id']) !== null;
    $where = '';
    $params = [];
    if ($search !== '') {
        $where = "WHERE b.$nameCol LIKE ?";
        $params = [admin_like($search)];
    }
    $total = admin_count('businesses', $search !== '' ? "$nameCol LIKE ?" : '', $params) ?? 0;
    $join = $hasOrg ? 'LEFT JOIN organizations o ON o.id = b.organization_id' : '';
    $orgName = $hasOrg ? 'o.name AS organization_name' : 'NULL AS organization_name';
    $order = admin_col('businesses', ['created_at']) ? 'b.created_at DESC' : 'b.id DESC';
    $st = db()->prepare(
        "SELECT b.*, $orgName FROM businesses b $join $where ORDER BY $order LIMIT $perPage OFFSET $offset"
    );
    $st->execute($params);
    return ['rows' => $st->fetchAll(), 'total' => $total, 'page' => $page,
            'per_page' => $perPage, 'available' => true, 'name_col' => $nameCol];
}

function admin_set_business_status(array $admin, int $businessId, string $status): string
{
    $col = admin_business_status_column();
    if ($col === null) {
        throw new RuntimeException('Businesses table has no status column yet (migration 002).');
    }
    if (!in_array($status, admin_business_status_options(), true)) {
        throw new InvalidArgumentException('Invalid business status.');
    }
    $st = db()->prepare('SELECT * FROM businesses WHERE id = ?');
    $st->execute([$businessId]);
    $biz = $st->fetch();
    if (!$biz) {
        throw new RuntimeException('Business not found.');
    }
    admin_update_by_id('businesses', $businessId, [$col => $status]);
    $orgId = isset($biz['organization_id']) ? (int)$biz['organization_id'] : null;
    audit($orgId, (int)$admin['id'], 'admin.business.' . $status, ['business_id' => $businessId]);
    return 'Business #' . $businessId . ' is now ' . $status . '.';
}

// -------------------------------------------------------------------- plans

function admin_list_plans(): array
{
    if (!admin_table_exists('plans')) {
        return [];
    }
    $order = admin_col('plans', ['sort_order']) ? 'sort_order ASC, id ASC' : 'id ASC';
    return db()->query("SELECT * FROM plans ORDER BY $order")->fetchAll();
}

function admin_get_plan(int $id): ?array
{
    if (!admin_table_exists('plans')) {
        return null;
    }
    $st = db()->prepare('SELECT * FROM plans WHERE id = ?');
    $st->execute([$id]);
    return $st->fetch() ?: null;
}

/**
 * Create ($id = null) or update a plan from form input. Only columns that
 * exist on `plans` are written, so this tolerates the final 002 shape:
 * price may be price / price_npr / amount / price_cents, period may be
 * billing_period / billing_interval / interval / period, active flag may be
 * is_active / active / status.
 */
function admin_save_plan(array $admin, ?int $id, array $in): string
{
    if (!admin_table_exists('plans')) {
        throw new RuntimeException('Plans table not available yet (migration 002).');
    }
    $name = trim((string)($in['name'] ?? ''));
    if ($name === '' || mb_strlen($name) > 120) {
        throw new InvalidArgumentException('Plan name is required (max 120 characters).');
    }
    $priceOrNull = static function (string $key) use ($in): ?float {
        $raw = trim((string)($in[$key] ?? ''));
        if ($raw === '') {
            return null; // blank = price not set yet, never invented (see 002)
        }
        if (!is_numeric($raw) || (float)$raw < 0) {
            throw new InvalidArgumentException('Prices must be numbers of 0 or more, or blank.');
        }
        return (float)$raw;
    };
    $period = trim((string)($in['billing_period'] ?? 'monthly'));
    if (!in_array($period, ['monthly', 'yearly', 'one_time', 'lifetime', 'free'], true)) {
        throw new InvalidArgumentException('Invalid billing period.');
    }
    $data = [
        'name' => $name,
        'slug' => slugify(trim((string)($in['slug'] ?? '')) ?: $name),
        'description' => trim((string)($in['description'] ?? '')) ?: null,
        'currency' => strtoupper(substr(trim((string)($in['currency'] ?? 'NPR')), 0, 3)) ?: 'NPR',
        'sort_order' => (int)($in['sort_order'] ?? 0),
    ];
    if (admin_col('plans', ['price_monthly'])) {
        $data['price_monthly'] = $priceOrNull('price_monthly');
    }
    if (admin_col('plans', ['price_yearly'])) {
        $data['price_yearly'] = $priceOrNull('price_yearly');
    }
    $priceCol = admin_col('plans', ['price', 'price_npr', 'amount', 'price_cents']);
    if ($priceCol === 'price_cents') {
        $data['price_cents'] = (int)round(($priceOrNull('price') ?? 0) * 100);
    } elseif ($priceCol !== null) {
        $data[$priceCol] = $priceOrNull('price') ?? 0;
    }
    foreach (['max_businesses', 'max_cards', 'max_products', 'max_qr_codes'] as $limitCol) {
        if (admin_col('plans', [$limitCol])) {
            $raw = trim((string)($in[$limitCol] ?? ''));
            if ($raw !== '' && (!ctype_digit($raw))) {
                throw new InvalidArgumentException('Plan limits must be whole numbers, or blank for unlimited.');
            }
            $data[$limitCol] = $raw === '' ? null : (int)$raw;
        }
    }
    $periodCol = admin_col('plans', ['billing_period', 'billing_interval', 'interval', 'period']);
    if ($periodCol !== null) {
        $enum = admin_enum_values('plans', $periodCol);
        if ($enum === [] || in_array($period, $enum, true)) {
            $data[$periodCol] = $period;
        }
    }
    $active = !empty($in['is_active']) ? 1 : 0;
    $activeCol = admin_col('plans', ['is_active', 'active']);
    if ($activeCol !== null) {
        $data[$activeCol] = $active;
    } elseif (admin_col('plans', ['status'])) {
        $enum = admin_enum_values('plans', 'status');
        $wanted = $active ? 'active' : 'inactive';
        if ($enum === [] || in_array($wanted, $enum, true)) {
            $data['status'] = $wanted;
        }
    }
    $limits = trim((string)($in['features'] ?? $in['limits'] ?? ''));
    $limitsCol = admin_col('plans', ['limits', 'features', 'limits_json', 'features_json']);
    if ($limitsCol !== null && $limits !== '') {
        $type = strtolower(admin_columns('plans')[$limitsCol]);
        if (str_contains($type, 'json') && json_decode($limits) === null && strtolower($limits) !== 'null') {
            throw new InvalidArgumentException('Features must be valid JSON for this schema.');
        }
        $data[$limitsCol] = $limits;
    }
    if ($id === null) {
        $id = admin_insert('plans', $data);
        $action = 'admin.plan.create';
    } else {
        if (!admin_get_plan($id)) {
            throw new RuntimeException('Plan not found.');
        }
        admin_update_by_id('plans', $id, $data);
        $action = 'admin.plan.update';
    }
    audit(null, (int)$admin['id'], $action, ['plan_id' => $id, 'name' => $name]);
    return 'Plan "' . $name . '" saved.';
}

/** Soft-delete (deactivate) when possible; hard delete only as a last resort. */
function admin_delete_plan(array $admin, int $id): string
{
    $plan = admin_get_plan($id);
    if (!$plan) {
        throw new RuntimeException('Plan not found.');
    }
    $activeCol = admin_col('plans', ['is_active', 'active']);
    if ($activeCol !== null) {
        admin_update_by_id('plans', $id, [$activeCol => 0]);
        $msg = 'Plan deactivated (kept for existing subscriptions).';
    } elseif (admin_col('plans', ['status'])
        && in_array('inactive', admin_enum_values('plans', 'status') ?: ['inactive'], true)) {
        admin_update_by_id('plans', $id, ['status' => 'inactive']);
        $msg = 'Plan deactivated (kept for existing subscriptions).';
    } else {
        try {
            db()->prepare('DELETE FROM plans WHERE id = ?')->execute([$id]);
            $msg = 'Plan deleted.';
        } catch (PDOException $ex) {
            throw new RuntimeException('Plan is referenced by subscriptions and cannot be deleted.');
        }
    }
    audit(null, (int)$admin['id'], 'admin.plan.delete', ['plan_id' => $id]);
    return $msg;
}

// ------------------------------------------------------------ subscriptions

function admin_list_subscriptions(int $page = 1, int $perPage = 25): array
{
    if (!admin_table_exists('subscriptions')) {
        return ['rows' => [], 'total' => 0, 'page' => 1, 'per_page' => $perPage, 'available' => false];
    }
    [$page, $perPage, $offset] = admin_clamp_page($page, $perPage);
    $total = admin_count('subscriptions') ?? 0;
    $hasOrg = admin_col('subscriptions', ['organization_id']) !== null;
    $hasPlan = admin_col('subscriptions', ['plan_id']) !== null;
    $joins = ($hasOrg ? 'LEFT JOIN organizations o ON o.id = s.organization_id ' : '')
        . ($hasPlan && admin_table_exists('plans') ? 'LEFT JOIN plans p ON p.id = s.plan_id' : '');
    $names = ($hasOrg ? 'o.name AS organization_name,' : 'NULL AS organization_name,')
        . ($hasPlan && admin_table_exists('plans') ? 'p.name AS plan_name' : 'NULL AS plan_name');
    $order = admin_col('subscriptions', ['created_at']) ? 's.created_at DESC' : 's.id DESC';
    $st = db()->prepare(
        "SELECT s.*, $names FROM subscriptions s $joins ORDER BY $order LIMIT $perPage OFFSET $offset"
    );
    $st->execute();
    return ['rows' => $st->fetchAll(), 'total' => $total, 'page' => $page,
            'per_page' => $perPage, 'available' => true];
}

/** Assign a plan to an organization, cancelling its previous live subscription. */
function admin_assign_subscription(array $admin, int $orgId, int $planId, string $status,
                                   string $startsAt, string $endsAt, string $billingCycle = 'monthly'): string
{
    if (!admin_table_exists('subscriptions')) {
        throw new RuntimeException('Subscriptions table not available yet (migration 002).');
    }
    if (!admin_col('subscriptions', ['organization_id']) || !admin_col('subscriptions', ['plan_id'])) {
        throw new RuntimeException('Subscriptions schema is missing organization_id/plan_id.');
    }
    $statusCol = admin_col('subscriptions', ['status']);
    $enum = $statusCol ? admin_enum_values('subscriptions', $statusCol) : [];
    $allowed = $enum !== [] ? $enum : ['active', 'trialing', 'past_due', 'cancelled', 'expired'];
    if (!in_array($status, $allowed, true)) {
        throw new InvalidArgumentException('Invalid subscription status.');
    }
    $st = db()->prepare('SELECT id, name FROM organizations WHERE id = ?');
    $st->execute([$orgId]);
    $org = $st->fetch();
    $plan = admin_get_plan($planId);
    if (!$org || !$plan) {
        throw new RuntimeException('Organization or plan not found.');
    }
    $fmt = static function (string $table, string $col, string $date): ?string {
        if ($date === '') {
            return null;
        }
        $d = DateTimeImmutable::createFromFormat('Y-m-d', $date);
        if (!$d || $d->format('Y-m-d') !== $date) {
            throw new InvalidArgumentException('Dates must be YYYY-MM-DD.');
        }
        $type = strtolower(admin_columns($table)[$col] ?? 'date');
        return str_contains($type, 'time') ? $date . ' 00:00:00' : $date;
    };
    $data = ['organization_id' => $orgId, 'plan_id' => $planId];
    if ($statusCol) {
        $data[$statusCol] = $status;
    }
    $startCol = admin_col('subscriptions', ['current_period_start', 'starts_at', 'start_date', 'started_at']);
    $endCol = admin_col('subscriptions', ['current_period_end', 'ends_at', 'end_date', 'expires_at']);
    if ($startCol) {
        $data[$startCol] = $fmt('subscriptions', $startCol, $startsAt ?: date('Y-m-d'));
    }
    if ($endCol && $endsAt !== '') {
        if ($startsAt !== '' && $endsAt < $startsAt) {
            throw new InvalidArgumentException('End date is before start date.');
        }
        $data[$endCol] = $fmt('subscriptions', $endCol, $endsAt);
    }
    $amountCol = admin_col('subscriptions', ['amount', 'price', 'amount_npr']);
    if ($amountCol) {
        foreach (['price', 'price_npr', 'amount', 'price_monthly', 'price_yearly'] as $pc) {
            if (isset($plan[$pc])) {
                $data[$amountCol] = $plan[$pc];
                break;
            }
        }
        if (!isset($data[$amountCol]) && isset($plan['price_cents'])) {
            $data[$amountCol] = ((int)$plan['price_cents']) / 100;
        }
    }
    if (admin_col('subscriptions', ['currency'])) {
        $data['currency'] = $plan['currency'] ?? 'NPR';
    }
    if (admin_col('subscriptions', ['billing_cycle'])) {
        $cycles = admin_enum_values('subscriptions', 'billing_cycle')
            ?: ['monthly', 'yearly', 'free'];
        if (!in_array($billingCycle, $cycles, true)) {
            throw new InvalidArgumentException('Invalid billing cycle.');
        }
        $data['billing_cycle'] = $billingCycle;
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        if ($statusCol && in_array($status, ['active', 'trialing'], true)
            && in_array('cancelled', $allowed, true)) {
            $pdo->prepare(
                "UPDATE subscriptions SET $statusCol = 'cancelled'
                 WHERE organization_id = ? AND $statusCol IN ('active','trialing')"
            )->execute([$orgId]);
        }
        $subId = admin_insert('subscriptions', $data);
        $pdo->commit();
    } catch (Throwable $ex) {
        $pdo->rollBack();
        throw $ex;
    }
    audit($orgId, (int)$admin['id'], 'admin.subscription.assign',
        ['subscription_id' => $subId, 'plan_id' => $planId, 'status' => $status]);
    return 'Assigned plan "' . ($plan['name'] ?? $planId) . '" to ' . $org['name'] . ' (' . $status . ').';
}

/** Dropdown data for the assign form. */
function admin_org_options(int $limit = 500): array
{
    $limit = max(1, min(1000, $limit));
    $st = db()->prepare("SELECT id, name FROM organizations ORDER BY name LIMIT $limit");
    $st->execute();
    return $st->fetchAll();
}

// ---------------------------------------------------------------- audit log

function admin_list_audit(string $actionFilter = '', int $page = 1, int $perPage = 50): array
{
    [$page, $perPage, $offset] = admin_clamp_page($page, $perPage);
    $where = '';
    $params = [];
    if ($actionFilter !== '') {
        $where = 'WHERE a.action LIKE ?';
        $params = [admin_like($actionFilter)];
    }
    $total = admin_count('audit_logs', $actionFilter !== '' ? 'action LIKE ?' : '', $params) ?? 0;
    $st = db()->prepare(
        "SELECT a.id, a.organization_id, a.user_id, a.action, a.meta, a.ip_address, a.created_at,
                u.email AS user_email, o.name AS organization_name
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.user_id
         LEFT JOIN organizations o ON o.id = a.organization_id
         $where ORDER BY a.id DESC LIMIT $perPage OFFSET $offset"
    );
    $st->execute($params);
    return ['rows' => $st->fetchAll(), 'total' => $total, 'page' => $page, 'per_page' => $perPage];
}

// ---------------------------------------------------------------- analytics

function admin_analytics_overview(): array
{
    $empty = ['available' => false, 'total_30d' => null, 'by_type' => [], 'daily' => []];
    if (!admin_table_exists('analytics_events')) {
        return $empty;
    }
    $typeCol = admin_col('analytics_events', ['event_type', 'type', 'event_name', 'name']);
    $dateCol = admin_col('analytics_events', ['created_at', 'occurred_at', 'event_at']);
    $out = ['available' => true, 'total_30d' => null, 'by_type' => [], 'daily' => []];
    if ($dateCol) {
        $out['total_30d'] = admin_count('analytics_events', "$dateCol >= NOW() - INTERVAL 30 DAY");
        $st = db()->prepare(
            "SELECT DATE($dateCol) AS day, COUNT(*) AS n FROM analytics_events
             WHERE $dateCol >= CURDATE() - INTERVAL 13 DAY GROUP BY DATE($dateCol)"
        );
        $st->execute();
        $found = [];
        foreach ($st->fetchAll() as $r) {
            $found[(string)$r['day']] = (int)$r['n'];
        }
        for ($i = 13; $i >= 0; $i--) {
            $day = date('Y-m-d', strtotime("-$i days"));
            $out['daily'][] = ['day' => $day, 'n' => $found[$day] ?? 0];
        }
    }
    if ($typeCol) {
        $where = $dateCol ? "WHERE $dateCol >= NOW() - INTERVAL 30 DAY" : '';
        $st = db()->prepare(
            "SELECT $typeCol AS event_type, COUNT(*) AS n FROM analytics_events
             $where GROUP BY $typeCol ORDER BY n DESC LIMIT 20"
        );
        $st->execute();
        $out['by_type'] = $st->fetchAll();
    }
    return $out;
}
