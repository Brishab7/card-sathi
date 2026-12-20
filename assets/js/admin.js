/* Card Sathi local admin.
   HONESTY NOTE: this static admin only manages records stored in THIS
   browser. The PIN is a local device lock (hashed in localStorage),
   not server security. Real multi-user production needs backend auth
   (Supabase/Firebase/PHP-MySQL) — see README and supabase/schema.sql. */
(function () {
  'use strict';
  var S = window.CardSathi;
  var esc = S.escapeHtml;
  var $ = function (id) { return document.getElementById(id); };
  var PIN_KEY = 'cardsathi_admin_pin_hash_v1';
  var SESSION_KEY = 'cardsathi_admin_unlocked';

  function sha256(text) {
    var data = new TextEncoder().encode('cardsathi:' + text);
    return crypto.subtle.digest('SHA-256', data).then(function (buf) {
      return Array.from(new Uint8Array(buf)).map(function (b) {
        return b.toString(16).padStart(2, '0');
      }).join('');
    });
  }

  var storedHash = null;
  try { storedHash = localStorage.getItem(PIN_KEY); } catch (e) {}
  var firstUse = !storedHash;
  if (firstUse) {
    $('gateTitle').textContent = 'Set your admin PIN';
    $('gateText').textContent = 'First time here: choose a PIN to lock the admin panel on this device. ' +
      'This is a local lock only — records live in this browser until a backend is connected.';
    $('pinConfirmWrap').classList.remove('hidden');
    $('gateSubmit').textContent = 'Set PIN & open admin';
  }

  function gateAlert(msg) {
    $('gateAlert').innerHTML = '<div class="alert alert-error" role="alert">' + esc(msg) + '</div>';
  }

  function unlock() {
    try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (e) {}
    $('gate').classList.add('hidden');
    $('adminMain').classList.remove('hidden');
    $('lockBtn').classList.remove('hidden');
    render();
  }

  $('gateForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var pin = $('pin').value.trim();
    if (!/^\d{4,12}$/.test(pin)) return gateAlert('PIN must be 4–12 digits.');
    sha256(pin).then(function (hash) {
      if (firstUse) {
        if (pin !== $('pinConfirm').value.trim()) return gateAlert('PINs do not match.');
        try { localStorage.setItem(PIN_KEY, hash); } catch (err) {}
        storedHash = hash; firstUse = false;
        unlock();
      } else if (hash === storedHash) {
        unlock();
      } else {
        gateAlert('Wrong PIN. Try again.');
      }
    });
  });

  $('lockBtn').addEventListener('click', function () {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
    location.reload();
  });

  /* ---------- Records ---------- */
  $('categoryFilter').innerHTML = '<option value="all">All categories</option>' +
    S.CATEGORIES.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  $('e-category').innerHTML = S.CATEGORIES.map(function (c) {
    return '<option>' + esc(c) + '</option>';
  }).join('');

  function adminAlert(type, msg) {
    $('adminAlert').innerHTML = '<div class="alert alert-' + type + '" role="alert">' + esc(msg) + '</div>';
  }

  function render() {
    var records = S.loadRecords();
    var cats = {};
    records.forEach(function (r) { cats[r.category] = true; });
    var stats = [
      [records.length, 'Total businesses'],
      [records.filter(function (r) { return r.status === 'pending'; }).length, 'Pending approval'],
      [records.filter(function (r) { return r.status === 'approved'; }).length, 'Approved / listed'],
      [Object.keys(cats).length, 'Categories']
    ];
    $('stats').innerHTML = stats.map(function (s) {
      return '<div class="stat"><b>' + s[0] + '</b><span>' + esc(s[1]) + '</span></div>';
    }).join('');
    $('toggleSamples').textContent = S.samplesHidden() ? 'Show samples' : 'Clear samples';

    var q = ($('adminSearch').value || '').trim().toLowerCase();
    var status = $('statusFilter').value;
    var cat = $('categoryFilter').value;
    var rows = records.filter(function (r) {
      var hay = [r.name, r.owner, r.phone, r.city, r.category].join(' ').toLowerCase();
      return (status === 'all' || r.status === status) &&
        (cat === 'all' || r.category === cat) && (!q || hay.indexOf(q) >= 0);
    }).sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });

    var allRecords = S.loadRecords();
    var viewsMap = S.loadViews();
    $('recordsBody').innerHTML = rows.map(function (r) {
      var dup = S.findDuplicate(allRecords, r);
      var link = S.cardLink(r, new URL('index.html', location.href).href);
      return '<tr><td><strong>' + esc(r.name) + '</strong>' +
        (r.featured ? ' <span class="badge badge-featured">Featured</span>' : '') +
        (r.verified ? ' <span class="badge badge-approved">✓ Verified</span>' : '') +
        (dup ? ' <span class="badge badge-pending">Possible duplicate</span>' : '') +
        '<br><span style="color:var(--muted)">' + esc(r.tagline) + '</span></td>' +
        '<td>' + esc(r.owner) + '<br>' + esc(S.formatPhoneNP(r.phone)) +
        (r.email ? '<br>' + esc(r.email) : '') + '</td>' +
        '<td>' + esc(r.category) + '<br>' + esc(r.city) + '</td>' +
        '<td><span class="badge badge-' + esc(r.status) + '">' + esc(r.status) + '</span></td>' +
        '<td>' + esc(String(r.createdAt || '').slice(0, 10)) +
        '<br><span style="color:var(--muted)">' + (viewsMap[r.id] || 0) + ' views · ' +
        (r.paymentQr ? esc(r.paymentLabel) + ' QR ✓' : 'No payment QR') + '</span></td>' +
        '<td><div class="row-actions">' +
          '<a href="' + esc(link) + '" target="_blank" rel="noopener"><button type="button">View card</button></a>' +
          (r.status !== 'approved' ? '<button type="button" data-act="approve" data-id="' + esc(r.id) + '">Approve</button>' : '') +
          (r.status !== 'rejected' ? '<button type="button" data-act="reject" data-id="' + esc(r.id) + '">Reject</button>' : '') +
          '<button type="button" data-act="feature" data-id="' + esc(r.id) + '">' + (r.featured ? 'Unfeature' : 'Feature') + '</button>' +
          '<button type="button" data-act="verify" data-id="' + esc(r.id) + '">' + (r.verified ? 'Unverify' : 'Verify') + '</button>' +
          '<button type="button" data-act="edit" data-id="' + esc(r.id) + '">Edit</button>' +
          '<button type="button" data-act="delete" data-id="' + esc(r.id) + '">Delete</button>' +
        '</div></td></tr>';
    }).join('');
    $('adminEmpty').classList.toggle('hidden', rows.length > 0);
  }

  ['adminSearch', 'statusFilter', 'categoryFilter'].forEach(function (id) {
    $(id).addEventListener('input', render);
    $(id).addEventListener('change', render);
  });

  $('recordsBody').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-act]'); if (!btn) return;
    var records = S.loadRecords();
    var rec = records.find(function (r) { return r.id === btn.dataset.id; });
    if (!rec) return;
    var act = btn.dataset.act;
    if (act === 'reject' && rec.status !== 'rejected') {
      if (!window.confirm('Reject "' + rec.name + '"? It will be removed from the directory on this device.')) return;
    }
    if (act === 'delete') {
      if (!window.confirm('Delete "' + rec.name + '" permanently from this device?')) return;
      records = records.filter(function (r) { return r.id !== rec.id; });
    } else if (act === 'edit') {
      openEdit(rec); return;
    } else {
      if (act === 'approve') rec.status = 'approved';
      if (act === 'reject') rec.status = 'rejected';
      if (act === 'feature') rec.featured = !rec.featured;
      if (act === 'verify') rec.verified = !rec.verified;
      rec.updatedAt = new Date().toISOString();
    }
    S.saveRecords(records);
    adminAlert('ok', 'Updated ' + rec.name + '.');
    render();
  });

  function openEdit(r) {
    $('e-id').value = r.id; $('e-name').value = r.name; $('e-owner').value = r.owner;
    $('e-category').value = r.category; $('e-city').value = r.city;
    $('e-phone').value = r.phone; $('e-email').value = r.email;
    $('e-tagline').value = r.tagline; $('e-address').value = r.address;
    $('e-description').value = r.description; $('e-status').value = r.status;
    $('e-featured').value = r.featured ? 'yes' : 'no';
    $('editModal').classList.add('open');
  }
  function closeEdit() { $('editModal').classList.remove('open'); }
  $('editCancel').addEventListener('click', closeEdit);
  $('editModal').addEventListener('click', function (e) { if (e.target === this) closeEdit(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && $('editModal').classList.contains('open')) closeEdit();
  });
  $('adminClear').addEventListener('click', function () {
    $('adminSearch').value = ''; $('statusFilter').value = 'all'; $('categoryFilter').value = 'all';
    render();
  });
  $('editForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var records = S.loadRecords();
    var rec = records.find(function (r) { return r.id === $('e-id').value; });
    if (!rec) return;
    Object.assign(rec, {
      name: $('e-name').value, owner: $('e-owner').value,
      category: $('e-category').value, city: $('e-city').value,
      phone: $('e-phone').value, email: $('e-email').value,
      tagline: $('e-tagline').value, address: $('e-address').value,
      description: $('e-description').value, status: $('e-status').value,
      featured: $('e-featured').value === 'yes',
      updatedAt: new Date().toISOString()
    });
    var clean = S.sanitizeRecord(rec);
    var errs = S.validateBusiness(clean);
    if (errs.length) return adminAlert('error', errs.join(' '));
    records = records.map(function (r) { return r.id === clean.id ? clean : r; });
    S.saveRecords(records);
    $('editModal').classList.remove('open');
    adminAlert('ok', 'Saved changes for ' + clean.name + '.');
    render();
  });

  /* ---------- Export / import / samples ---------- */
  function download(filename, content, type) {
    var blob = new Blob([content], { type: type });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename; a.click();
    URL.revokeObjectURL(a.href);
  }
  $('exportCsv').addEventListener('click', function () {
    download('card-sathi-businesses.csv', S.toCSV(S.loadRecords()), 'text/csv;charset=utf-8');
  });
  $('exportJson').addEventListener('click', function () {
    download('card-sathi-businesses.json',
      JSON.stringify(S.loadRecords(), null, 2), 'application/json');
  });
  $('importJson').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    file.text().then(function (text) {
      var data = JSON.parse(text);
      if (!Array.isArray(data)) throw new Error('not an array');
      var existing = S.loadRecords();
      var ids = {};
      existing.forEach(function (r) { ids[r.id] = true; });
      var added = 0;
      data.map(S.sanitizeRecord).forEach(function (r) {
        if (!r.name) return;
        if (ids[r.id]) r.id = S.uid();
        existing.push(r); added += 1;
      });
      S.saveRecords(existing);
      adminAlert('ok', 'Imported ' + added + ' business record(s).');
      render();
    }).catch(function () {
      adminAlert('error', 'Import failed: please choose a valid Card Sathi JSON export.');
    });
    e.target.value = '';
  });
  $('toggleSamples').addEventListener('click', function () {
    S.setSamplesHidden(!S.samplesHidden());
    adminAlert('ok', S.samplesHidden()
      ? 'Sample cards cleared from the directory on this device.'
      : 'Sample cards are visible again.');
    render();
  });

  try {
    if (sessionStorage.getItem(SESSION_KEY) === '1' && storedHash) unlock();
  } catch (e) {}
})();
