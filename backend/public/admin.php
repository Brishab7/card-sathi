<?php
declare(strict_types=1);
require_once __DIR__.'/../app/admin.php';
start_session();

/*
 * Platform (super) admin UI. Access: users.is_platform_admin = 1 only
 * (migration 003; grant/revoke via SQL, see docs/SECURITY.md).
 * Every mutation is POST + CSRF + PRG redirect; no state changes on GET.
 */

$sections = [
    'dashboard'     => 'Overview',
    'users'         => 'Users',
    'orgs'          => 'Organizations',
    'businesses'    => 'Businesses',
    'plans'         => 'Plans',
    'subscriptions' => 'Subscriptions',
    'analytics'     => 'Analytics',
    'audit'         => 'Audit log',
];
$section = (string)($_GET['section'] ?? 'dashboard');
if (!isset($sections[$section])) {
    $section = 'dashboard';
}
$q = trim((string)($_GET['q'] ?? ''));
$page = max(1, (int)($_GET['page'] ?? 1));

function admin_url(string $section, array $extra = []): string
{
    return 'admin.php?' . http_build_query(['section' => $section] + $extra);
}
function badge($status): string
{
    $s = (string)($status ?? '—');
    $cls = match ($s) {
        'active', 'approved', 'trialing', 'published' => 'ok',
        'suspended', 'rejected', 'cancelled', 'expired' => 'bad',
        'pending', 'past_due', 'draft' => 'warn',
        default => 'muted',
    };
    return '<span class="badge ' . $cls . '">' . e($s) . '</span>';
}
function csrf_field(): string
{
    return '<input type="hidden" name="_csrf" value="' . e(csrf_token()) . '">';
}
/** Small POST action form (CSRF included); $confirm adds a JS confirm. */
function action_form(string $action, array $fields, string $label, string $class = '', string $confirm = ''): string
{
    $h = '<form method="post" class="inline"'
        . ($confirm !== '' ? ' onsubmit="return confirm(' . e(json_encode($confirm)) . ')"' : '') . '>'
        . csrf_field()
        . '<input type="hidden" name="action" value="' . e($action) . '">';
    foreach ($fields as $k => $v) {
        $h .= '<input type="hidden" name="' . e($k) . '" value="' . e($v) . '">';
    }
    return $h . '<button class="btn sm ' . e($class) . '">' . e($label) . '</button></form>';
}
function search_form(string $section, string $q, string $placeholder): string
{
    return '<form method="get" class="search"><input type="hidden" name="section" value="' . e($section) . '">'
        . '<input name="q" value="' . e($q) . '" placeholder="' . e($placeholder) . '" aria-label="Search">'
        . '<button class="btn">Search</button></form>';
}
function pager(string $section, string $q, int $page, int $total, int $perPage): string
{
    $pages = max(1, (int)ceil($total / max(1, $perPage)));
    if ($pages <= 1) {
        return '<p class="muted">' . $total . ' record(s)</p>';
    }
    $h = '<nav class="pager" aria-label="Pages">';
    if ($page > 1) {
        $h .= '<a class="btn sm" href="' . e(admin_url($section, ['q' => $q, 'page' => $page - 1])) . '">← Prev</a>';
    }
    $h .= '<span>Page ' . $page . ' of ' . $pages . ' · ' . $total . ' record(s)</span>';
    if ($page < $pages) {
        $h .= '<a class="btn sm" href="' . e(admin_url($section, ['q' => $q, 'page' => $page + 1])) . '">Next →</a>';
    }
    return $h . '</nav>';
}
function num($v): string
{
    return $v === null ? '—' : number_format((int)$v);
}
function when($v): string
{
    return $v ? e(substr((string)$v, 0, 16)) : '—';
}

try {
    if (!current_user()) {
        redirect('index.php?r=login'); // require_user()'s ?r=login assumes index.php
    }
    $admin = require_platform_admin();

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        csrf_check();
        $action = (string)($_POST['action'] ?? '');
        try {
            $msg = match ($action) {
                'user_status' => admin_set_user_status($admin, (int)($_POST['user_id'] ?? 0), (string)($_POST['status'] ?? '')),
                'org_status' => admin_set_org_status($admin, (int)($_POST['org_id'] ?? 0), (string)($_POST['status'] ?? '')),
                'business_status' => admin_set_business_status($admin, (int)($_POST['business_id'] ?? 0), (string)($_POST['status'] ?? '')),
                'plan_save' => admin_save_plan($admin, !empty($_POST['plan_id']) ? (int)$_POST['plan_id'] : null, $_POST),
                'plan_delete' => admin_delete_plan($admin, (int)($_POST['plan_id'] ?? 0)),
                'subscription_assign' => admin_assign_subscription(
                    $admin, (int)($_POST['org_id'] ?? 0), (int)($_POST['plan_id'] ?? 0),
                    (string)($_POST['status'] ?? 'active'),
                    trim((string)($_POST['starts_at'] ?? '')), trim((string)($_POST['ends_at'] ?? '')),
                    (string)($_POST['billing_cycle'] ?? 'monthly')
                ),
                default => throw new InvalidArgumentException('Unknown action.'),
            };
            flash($msg);
        } catch (InvalidArgumentException|RuntimeException $ex) {
            flash($ex->getMessage(), 'error');
        }
        redirect(admin_url($section, $q !== '' ? ['q' => $q] : []));
    }

    // ------------------------------------------------------------- content
    $body = '';
    if ($section === 'dashboard') {
        $s = admin_stats();
        $cards = [
            ['Users', num($s['users_total']), num($s['users_active']) . ' active · ' . num($s['users_suspended']) . ' suspended'],
            ['Platform admins', num($s['platform_admins']), 'grant/revoke via SQL only'],
            ['Organizations', num($s['organizations']), num($s['orgs_suspended']) . ' suspended'],
            ['Businesses', num($s['businesses']), $s['businesses'] === null ? 'migration 002 pending' : 'moderate in Businesses'],
            ['Cards', num($s['cards']), $s['cards'] === null ? 'migration 002 pending' : ''],
            ['Products', num($s['products']), $s['products'] === null ? 'migration 002 pending' : ''],
            ['Enquiries', num($s['enquiries']), $s['enquiries'] === null ? 'migration 002 pending' : ''],
            ['Active subscriptions', num($s['subscriptions_active']), num($s['subscriptions']) . ' total · ' . num($s['plans']) . ' plans'],
            ['Analytics events (30d)', num($s['events_30d']), $s['events_30d'] === null ? 'migration 002 pending' : 'see Analytics'],
            ['Audit entries', num($s['audit_entries']), 'every admin action is logged'],
        ];
        $body .= '<div class="grid">';
        foreach ($cards as [$label, $value, $sub]) {
            $body .= '<section class="stat"><span>' . e($label) . '</span><strong>' . e($value)
                . '</strong><small>' . e($sub) . '</small></section>';
        }
        $body .= '</div><section class="card"><h2>Quick actions</h2><p>'
            . '<a class="btn" href="' . e(admin_url('users')) . '">Manage users</a> '
            . '<a class="btn" href="' . e(admin_url('businesses')) . '">Moderate businesses</a> '
            . '<a class="btn" href="' . e(admin_url('plans')) . '">Plans</a> '
            . '<a class="btn" href="' . e(admin_url('subscriptions')) . '">Assign subscription</a> '
            . '<a class="btn" href="' . e(admin_url('audit')) . '">Audit log</a></p>'
            . '<p class="muted">Signed in as ' . e($admin['email']) . '. Platform-admin access is checked '
            . 'against the database on every request; revoking the flag takes effect immediately.</p></section>';
    } elseif ($section === 'users') {
        $r = admin_list_users($q, $page);
        $body .= search_form('users', $q, 'Search name or email')
            . '<div class="tablewrap"><table><thead><tr><th>User</th><th>Status</th><th>Orgs</th>'
            . '<th>Verified</th><th>Last login</th><th>Joined</th><th>Action</th></tr></thead><tbody>';
        foreach ($r['rows'] as $u) {
            $isAdmin = (int)$u['is_platform_admin'] === 1;
            $body .= '<tr><td><strong>' . e($u['name']) . '</strong>'
                . ($isAdmin ? ' <span class="badge admin">platform admin</span>' : '')
                . '<br><span class="muted">' . e($u['email']) . ' · #' . (int)$u['id'] . '</span></td>'
                . '<td>' . badge($u['status']) . '</td><td>' . (int)$u['org_count'] . '</td>'
                . '<td>' . ($u['email_verified_at'] ? 'Yes' : 'No') . '</td>'
                . '<td>' . when($u['last_login_at']) . '</td><td>' . when($u['created_at']) . '</td><td>'
                . ($u['status'] === 'active'
                    ? action_form('user_status', ['user_id' => $u['id'], 'status' => 'suspended'], 'Suspend', 'danger',
                        'Suspend ' . $u['email'] . '? They will be signed out on next request.')
                    : action_form('user_status', ['user_id' => $u['id'], 'status' => 'active'], 'Activate', 'primary'))
                . '</td></tr>';
        }
        $body .= '</tbody></table></div>' . pager('users', $q, $page, $r['total'], $r['per_page']);
    } elseif ($section === 'orgs') {
        $r = admin_list_orgs($q, $page);
        $body .= search_form('orgs', $q, 'Search name or slug')
            . '<div class="tablewrap"><table><thead><tr><th>Organization</th><th>Status</th><th>Members</th>'
            . '<th>Businesses</th><th>Timezone / currency</th><th>Created</th><th>Action</th></tr></thead><tbody>';
        foreach ($r['rows'] as $o) {
            $body .= '<tr><td><strong>' . e($o['name']) . '</strong><br><span class="muted">'
                . e($o['slug']) . ' · #' . (int)$o['id'] . '</span></td>'
                . '<td>' . badge($o['status']) . '</td><td>' . (int)$o['member_count'] . '</td>'
                . '<td>' . num($o['business_count']) . '</td>'
                . '<td>' . e($o['timezone']) . ' / ' . e($o['currency']) . '</td>'
                . '<td>' . when($o['created_at']) . '</td><td>'
                . ($o['status'] === 'active'
                    ? action_form('org_status', ['org_id' => $o['id'], 'status' => 'suspended'], 'Suspend', 'danger',
                        'Suspend organization ' . $o['name'] . '? Its members lose access until reactivated.')
                    : action_form('org_status', ['org_id' => $o['id'], 'status' => 'active'], 'Activate', 'primary'))
                . '</td></tr>';
        }
        $body .= '</tbody></table></div>' . pager('orgs', $q, $page, $r['total'], $r['per_page']);
    } elseif ($section === 'businesses') {
        $r = admin_list_businesses($q, $page);
        if (!$r['available']) {
            $body .= '<section class="card"><h2>Not available yet</h2><p class="muted">The businesses '
                . 'table arrives with migration 002. Run <code>php database/migrate.php</code> after it lands.</p></section>';
        } else {
            $statusCol = admin_business_status_column();
            $options = admin_business_status_options();
            $body .= search_form('businesses', $q, 'Search business name')
                . '<div class="tablewrap"><table><thead><tr><th>Business</th><th>Organization</th>'
                . '<th>Status</th><th>Created</th><th>Moderation</th></tr></thead><tbody>';
            foreach ($r['rows'] as $b) {
                $name = $b[$r['name_col']] ?? ('#' . $b['id']);
                $cur = $statusCol ? (string)($b[$statusCol] ?? '') : '';
                $sel = '';
                if ($statusCol) {
                    $sel = '<form method="post" class="inline">' . csrf_field()
                        . '<input type="hidden" name="action" value="business_status">'
                        . '<input type="hidden" name="business_id" value="' . (int)$b['id'] . '">'
                        . '<select name="status" aria-label="Business status">';
                    foreach ($options as $opt) {
                        $sel .= '<option value="' . e($opt) . '"' . ($opt === $cur ? ' selected' : '') . '>' . e($opt) . '</option>';
                    }
                    $sel .= '</select> <button class="btn sm">Save</button></form>';
                } else {
                    $sel = '<span class="muted">no status column yet</span>';
                }
                $body .= '<tr><td><strong>' . e($name) . '</strong><br><span class="muted">#'
                    . (int)$b['id'] . (isset($b['slug']) ? ' · ' . e($b['slug']) : '') . '</span></td>'
                    . '<td>' . e($b['organization_name'] ?? '—') . '</td>'
                    . '<td>' . badge($cur !== '' ? $cur : null) . '</td>'
                    . '<td>' . when($b['created_at'] ?? null) . '</td><td>' . $sel . '</td></tr>';
            }
            $body .= '</tbody></table></div>' . pager('businesses', $q, $page, $r['total'], $r['per_page']);
        }
    } elseif ($section === 'plans') {
        $plans = admin_list_plans();
        $edit = !empty($_GET['edit']) ? admin_get_plan((int)$_GET['edit']) : null;
        $money = static function ($p, string $col): string {
            if (!isset($p[$col]) || $p[$col] === null || $p[$col] === '') {
                return 'not set';
            }
            return ($p['currency'] ?? 'NPR') . ' ' . number_format((float)$p[$col], 2);
        };
        $activeOf = static function ($p) {
            if (isset($p['is_active'])) {
                return (int)$p['is_active'] === 1;
            }
            if (isset($p['active'])) {
                return (int)$p['active'] === 1;
            }
            return ($p['status'] ?? 'active') === 'active';
        };
        $limitText = static function ($p): string {
            $parts = [];
            foreach (['max_businesses' => 'biz', 'max_cards' => 'cards',
                      'max_products' => 'products', 'max_qr_codes' => 'QR'] as $col => $label) {
                if (array_key_exists($col, $p)) {
                    $parts[] = $label . ': ' . ($p[$col] === null ? '∞' : (int)$p[$col]);
                }
            }
            return $parts ? implode(' · ', $parts) : '—';
        };
        $body .= '<div class="tablewrap"><table><thead><tr><th>Plan</th><th>Monthly</th><th>Yearly</th>'
            . '<th>Limits</th><th>Active</th><th>Sort</th><th>Actions</th></tr></thead><tbody>';
        foreach ($plans as $p) {
            $body .= '<tr><td><strong>' . e($p['name'] ?? '') . '</strong><br><span class="muted">'
                . e($p['slug'] ?? '') . ' · #' . (int)$p['id'] . '</span></td>'
                . '<td>' . e($money($p, 'price_monthly')) . '</td>'
                . '<td>' . e($money($p, 'price_yearly')) . '</td>'
                . '<td>' . e($limitText($p)) . '</td>'
                . '<td>' . badge($activeOf($p) ? 'active' : 'inactive') . '</td>'
                . '<td>' . (int)($p['sort_order'] ?? 0) . '</td><td>'
                . '<a class="btn sm" href="' . e(admin_url('plans', ['edit' => $p['id']])) . '">Edit</a> '
                . action_form('plan_delete', ['plan_id' => $p['id']], 'Deactivate', 'danger',
                    'Deactivate plan ' . ($p['name'] ?? '') . '? Existing subscriptions keep it.')
                . '</td></tr>';
        }
        if ($plans === []) {
            $body .= '<tr><td colspan="7" class="muted">No plans yet'
                . (admin_table_exists('plans') ? '.' : ' — plans table arrives with migration 002.') . '</td></tr>';
        }
        $f = $edit ?? [];
        $val = static fn($col) => isset($f[$col]) && $f[$col] !== null ? (string)$f[$col] : '';
        $body .= '</tbody></table></div><section class="card"><h2>'
            . ($edit ? 'Edit plan #' . (int)$edit['id'] : 'Create plan') . '</h2>'
            . '<p class="muted">Blank price = not set yet. Blank limit = unlimited.</p>'
            . '<form method="post" class="formgrid">' . csrf_field()
            . '<input type="hidden" name="action" value="plan_save">'
            . ($edit ? '<input type="hidden" name="plan_id" value="' . (int)$edit['id'] . '">' : '')
            . '<label>Name<input name="name" required maxlength="100" value="' . e($val('name')) . '"></label>'
            . '<label>Slug<input name="slug" value="' . e($val('slug')) . '" placeholder="auto from name"></label>'
            . '<label>Monthly price<input name="price_monthly" type="number" min="0" step="0.01" value="'
            . e($val('price_monthly')) . '" placeholder="not set"></label>'
            . '<label>Yearly price<input name="price_yearly" type="number" min="0" step="0.01" value="'
            . e($val('price_yearly')) . '" placeholder="not set"></label>'
            . '<label>Currency<input name="currency" maxlength="3" value="' . e($f['currency'] ?? 'NPR') . '"></label>'
            . '<label>Sort order<input name="sort_order" type="number" value="' . (int)($f['sort_order'] ?? 0) . '"></label>'
            . '<label>Max businesses<input name="max_businesses" type="number" min="0" value="'
            . e($val('max_businesses')) . '" placeholder="unlimited"></label>'
            . '<label>Max cards<input name="max_cards" type="number" min="0" value="'
            . e($val('max_cards')) . '" placeholder="unlimited"></label>'
            . '<label>Max products<input name="max_products" type="number" min="0" value="'
            . e($val('max_products')) . '" placeholder="unlimited"></label>'
            . '<label>Max QR codes<input name="max_qr_codes" type="number" min="0" value="'
            . e($val('max_qr_codes')) . '" placeholder="unlimited"></label>'
            . '<label class="wide">Features (JSON)'
            . '<textarea name="features" rows="3" placeholder=\'{"analytics": true}\'>'
            . e($val('features')) . '</textarea></label>'
            . '<label class="check"><input type="checkbox" name="is_active" value="1"'
            . ((!$edit || $activeOf($edit)) ? ' checked' : '') . '> Active</label>'
            . '<div class="wide"><button class="btn primary">' . ($edit ? 'Save plan' : 'Create plan') . '</button>'
            . ($edit ? ' <a class="btn" href="' . e(admin_url('plans')) . '">Cancel edit</a>' : '')
            . '</div></form></section>';
    } elseif ($section === 'subscriptions') {
        $r = admin_list_subscriptions($page);
        $plans = admin_list_plans();
        $orgs = admin_org_options();
        $body .= '<section class="card"><h2>Assign subscription</h2>'
            . '<p class="muted">Assigning an active/trialing plan cancels the organization\'s previous '
            . 'live subscription. Amount is snapshotted from the plan when the schema supports it.</p>'
            . '<form method="post" class="formgrid">' . csrf_field()
            . '<input type="hidden" name="action" value="subscription_assign">'
            . '<label>Organization<select name="org_id" required>';
        foreach ($orgs as $o) {
            $body .= '<option value="' . (int)$o['id'] . '">' . e($o['name']) . ' (#' . (int)$o['id'] . ')</option>';
        }
        $body .= '</select></label><label>Plan<select name="plan_id" required>';
        foreach ($plans as $p) {
            $body .= '<option value="' . (int)$p['id'] . '">' . e($p['name'] ?? ('#' . $p['id'])) . '</option>';
        }
        $body .= '</select></label><label>Status<select name="status">'
            . '<option>active</option><option>trialing</option><option>past_due</option>'
            . '<option>cancelled</option><option>expired</option></select></label>'
            . '<label>Billing cycle<select name="billing_cycle"><option>monthly</option>'
            . '<option>yearly</option><option>free</option></select></label>'
            . '<label>Starts<input type="date" name="starts_at" value="' . e(date('Y-m-d')) . '"></label>'
            . '<label>Ends (optional)<input type="date" name="ends_at"></label>'
            . '<div><button class="btn primary">Assign</button></div></form></section>';
        if (!$r['available']) {
            $body .= '<section class="card"><p class="muted">Subscriptions table arrives with migration 002.</p></section>';
        } else {
            $body .= '<div class="tablewrap"><table><thead><tr><th>#</th><th>Organization</th><th>Plan</th>'
                . '<th>Status</th><th>Period</th><th>Amount</th><th>Created</th></tr></thead><tbody>';
            foreach ($r['rows'] as $sub) {
                $start = $sub['current_period_start'] ?? $sub['starts_at'] ?? $sub['start_date'] ?? $sub['started_at'] ?? null;
                $end = $sub['current_period_end'] ?? $sub['ends_at'] ?? $sub['end_date'] ?? $sub['expires_at'] ?? null;
                $amount = $sub['amount'] ?? $sub['price'] ?? $sub['amount_npr'] ?? null;
                $body .= '<tr><td>' . (int)$sub['id'] . '</td>'
                    . '<td>' . e($sub['organization_name'] ?? ('#' . ($sub['organization_id'] ?? '—'))) . '</td>'
                    . '<td>' . e($sub['plan_name'] ?? ('#' . ($sub['plan_id'] ?? '—'))) . '</td>'
                    . '<td>' . badge($sub['status'] ?? null) . '<br><span class="muted">' . e($sub['billing_cycle'] ?? '') . '</span></td>'
                    . '<td>' . when($start) . ' → ' . when($end) . '</td>'
                    . '<td>' . ($amount === null ? '—' : e(($sub['currency'] ?? 'NPR') . ' ' . number_format((float)$amount, 2))) . '</td>'
                    . '<td>' . when($sub['created_at'] ?? null) . '</td></tr>';
            }
            $body .= '</tbody></table></div>' . pager('subscriptions', '', $page, $r['total'], $r['per_page']);
        }
    } elseif ($section === 'analytics') {
        $a = admin_analytics_overview();
        if (!$a['available']) {
            $body .= '<section class="card"><h2>Not available yet</h2><p class="muted">The '
                . 'analytics_events table arrives with migration 002.</p></section>';
        } else {
            $max = max(1, ...array_map(static fn($d) => (int)$d['n'], $a['daily'] ?: [['n' => 0]]));
            $body .= '<div class="grid"><section class="stat"><span>Events (30 days)</span><strong>'
                . num($a['total_30d']) . '</strong><small>all organizations</small></section></div>'
                . '<section class="card"><h2>Last 14 days</h2><div class="bars">';
            foreach ($a['daily'] as $d) {
                $pct = (int)round(((int)$d['n'] / $max) * 100);
                $body .= '<div class="bar" title="' . e($d['day'] . ': ' . $d['n']) . '">'
                    . '<i style="height:' . max(2, $pct) . '%"></i><span>' . e(substr($d['day'], 5))
                    . '</span><b>' . (int)$d['n'] . '</b></div>';
            }
            $body .= '</div></section><section class="card"><h2>Top event types (30 days)</h2>'
                . '<div class="tablewrap"><table><thead><tr><th>Event</th><th>Count</th></tr></thead><tbody>';
            foreach ($a['by_type'] as $t) {
                $body .= '<tr><td>' . e($t['event_type']) . '</td><td>' . number_format((int)$t['n']) . '</td></tr>';
            }
            if ($a['by_type'] === []) {
                $body .= '<tr><td colspan="2" class="muted">No events recorded yet.</td></tr>';
            }
            $body .= '</tbody></table></div></section>';
        }
    } elseif ($section === 'audit') {
        $r = admin_list_audit($q, $page, 50);
        $body .= search_form('audit', $q, 'Filter action, e.g. admin.user')
            . '<div class="tablewrap"><table><thead><tr><th>When</th><th>Action</th><th>Actor</th>'
            . '<th>Organization</th><th>Meta</th><th>IP</th></tr></thead><tbody>';
        foreach ($r['rows'] as $row) {
            $meta = (string)($row['meta'] ?? '');
            $body .= '<tr><td>' . when($row['created_at']) . '</td>'
                . '<td><code>' . e($row['action']) . '</code></td>'
                . '<td>' . e($row['user_email'] ?? ($row['user_id'] ? '#' . $row['user_id'] : 'system')) . '</td>'
                . '<td>' . e($row['organization_name'] ?? '—') . '</td>'
                . '<td class="meta">' . e(mb_strlen($meta) > 140 ? mb_substr($meta, 0, 140) . '…' : $meta) . '</td>'
                . '<td>' . e($row['ip_address'] ?? '—') . '</td></tr>';
        }
        $body .= '</tbody></table></div>' . pager('audit', $q, $page, $r['total'], $r['per_page']);
    }

    $flash = take_flash();
    $nav = '';
    foreach ($sections as $key => $label) {
        $nav .= '<a href="' . e(admin_url($key)) . '"' . ($key === $section ? ' class="on"' : '') . '>'
            . e($label) . '</a>';
    }
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        . '<meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<meta name="robots" content="noindex,nofollow">'
        . '<title>' . e($sections[$section]) . ' · Card Sathi Admin</title><style>'
        . ':root{--navy:#14233B;--navy2:#0D1830;--teal:#087F8C;--teal2:#0AA6B5;--bg:#F4F6F9;--text:#182230;'
        . '--muted:#687385;--border:#E2E8F0;--ok:#137333;--bad:#B3261E;--warn:#8A5A00}'
        . '*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,-apple-system,sans-serif;'
        . 'background:var(--bg);color:var(--text);display:flex;min-height:100vh}'
        . 'aside{width:232px;flex:0 0 232px;background:linear-gradient(180deg,var(--navy),var(--navy2));'
        . 'color:#DCE6F2;padding:22px 16px;display:flex;flex-direction:column;gap:4px}'
        . 'aside .brand{color:#fff;font-weight:800;font-size:19px;text-decoration:none;margin-bottom:2px}'
        . 'aside .sub{color:#8FB6C4;font-size:12px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:18px}'
        . 'aside nav{display:flex;flex-direction:column;gap:2px}aside nav a{color:#C9D6E8;text-decoration:none;'
        . 'padding:9px 12px;border-radius:8px;font-weight:600}aside nav a:hover{background:rgba(255,255,255,.08)}'
        . 'aside nav a.on{background:var(--teal);color:#fff}'
        . 'aside .foot{margin-top:auto;font-size:13px;color:#9FB2C9;word-break:break-all}'
        . 'aside .foot a{color:#C9D6E8}'
        . 'main{flex:1;min-width:0;padding:28px;max-width:1240px;margin:0 auto;width:100%}'
        . 'h1{margin:0 0 18px;color:var(--navy);font-size:26px}h2{color:var(--navy);margin:0 0 12px;font-size:18px}'
        . '.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px;margin-bottom:16px}'
        . '.stat{background:#fff;border:1px solid var(--border);border-top:3px solid var(--teal);border-radius:12px;'
        . 'padding:16px;display:flex;flex-direction:column;gap:2px}'
        . '.stat span{color:var(--muted);font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}'
        . '.stat strong{font-size:30px;color:var(--navy)}.stat small{color:var(--muted)}'
        . '.card{background:#fff;border:1px solid var(--border);border-radius:12px;padding:20px;margin:16px 0}'
        . '.tablewrap{overflow-x:auto;background:#fff;border:1px solid var(--border);border-radius:12px}'
        . 'table{border-collapse:collapse;width:100%;min-width:680px}th,td{text-align:left;padding:11px 14px;'
        . 'border-bottom:1px solid var(--border);vertical-align:top}th{background:#EEF3F7;color:var(--navy);'
        . 'font-size:12px;letter-spacing:.05em;text-transform:uppercase}tr:last-child td{border-bottom:0}'
        . '.badge{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:700;background:#EDF1F5;color:var(--muted)}'
        . '.badge.ok{background:#E2F2E6;color:var(--ok)}.badge.bad{background:#FBE7E5;color:var(--bad)}'
        . '.badge.warn{background:#FBF0D3;color:var(--warn)}.badge.admin{background:#D9EEF1;color:var(--teal)}'
        . '.btn{display:inline-block;padding:9px 15px;border:1px solid var(--border);border-radius:8px;background:#fff;'
        . 'color:var(--navy);cursor:pointer;text-decoration:none;font:inherit;font-weight:600}'
        . '.btn:hover{border-color:var(--teal)}.btn.primary{background:var(--teal);border-color:var(--teal);color:#fff}'
        . '.btn.danger{color:var(--bad)}.btn.sm{padding:5px 11px;font-size:13px}.inline{display:inline}'
        . '.search{display:flex;gap:8px;margin-bottom:14px}.search input{flex:1;max-width:420px}'
        . 'input,select,textarea{padding:10px 12px;border:1px solid var(--border);border-radius:8px;font:inherit;background:#fff}'
        . 'label{display:flex;flex-direction:column;gap:6px;font-weight:600}label input,label select,label textarea{font-weight:400}'
        . '.formgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px;align-items:end}'
        . '.formgrid .wide{grid-column:1/-1}.check{flex-direction:row;align-items:center;gap:8px}'
        . '.alert{padding:12px 16px;border-radius:10px;background:#E2F2E6;color:var(--ok);font-weight:600}'
        . '.alert.error{background:#FBE7E5;color:var(--bad)}.muted{color:var(--muted)}.meta{font-size:12px;word-break:break-all;max-width:280px}'
        . '.pager{display:flex;gap:14px;align-items:center;margin-top:14px;color:var(--muted)}'
        . '.bars{display:flex;gap:6px;align-items:flex-end;height:150px}.bar{flex:1;display:flex;flex-direction:column;'
        . 'align-items:center;justify-content:flex-end;height:100%;gap:3px}.bar i{display:block;width:100%;max-width:38px;'
        . 'background:linear-gradient(180deg,var(--teal2),var(--teal));border-radius:5px 5px 0 0}'
        . '.bar span{font-size:10px;color:var(--muted);writing-mode:vertical-rl}.bar b{font-size:11px;color:var(--navy)}'
        . ':focus-visible{outline:3px solid #9ADBE2;outline-offset:2px}'
        . '@media(max-width:760px){body{flex-direction:column}aside{width:auto;flex:none}aside nav{flex-direction:row;'
        . 'flex-wrap:wrap}main{padding:18px}}'
        . '</style></head><body>'
        . '<aside><a class="brand" href="' . e(admin_url('dashboard')) . '">Card Sathi</a>'
        . '<div class="sub">Platform admin</div><nav>' . $nav . '</nav>'
        . '<div class="foot">' . e($admin['email']) . '<br><a href="index.php?r=dashboard">← App dashboard</a></div></aside>'
        . '<main><h1>' . e($sections[$section]) . '</h1>'
        . ($flash ? '<p class="alert ' . e($flash[0]) . '">' . e($flash[1]) . '</p>' : '')
        . $body . '</main></body></html>';
} catch (PDOException $ex) {
    http_response_code(500);
    error_log('admin: ' . $ex->getMessage());
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Admin setup · Card Sathi</title></head>'
        . '<body style="font-family:system-ui;max-width:640px;margin:60px auto;padding:0 20px">'
        . '<h1>Admin setup needed</h1><p>The database is not reachable, or migrations have not run yet.</p>'
        . '<ol><li>Copy <code>config/config.example.php</code> to <code>config/config.php</code> with real DB settings.</li>'
        . '<li>Run <code>php database/migrate.php</code> (applies 001, 002, 003).</li>'
        . '<li>Register your account, then promote it in MySQL: '
        . '<code>UPDATE users SET is_platform_admin = 1 WHERE email = \'you@example.com\';</code></li>'
        . '<li>Reload this page.</li></ol></body></html>';
}
