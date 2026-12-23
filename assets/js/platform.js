/* Card Sathi platform UI: dashboard, public profile sections, menu/catalogue
   routes, directory strips. Frontend only — data lives in this browser and
   inside share links. QR codes always open the virtual visiting card. */
(function () {
  'use strict';
  var S = window.CardSathi || {};
  var $ = function (id) { return document.getElementById(id); };
  var esc = S.escapeHtml || function (v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  function uid(p) {
    return (p || 'x') + (S.uid ? S.uid().slice(1) : Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
  }
  function clone(o) { try { return JSON.parse(JSON.stringify(o || {})); } catch (e) { return {}; } }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.]/g, '')); return isNaN(n) ? 0 : n; }
  function safeImg(v) {
    v = String(v || '');
    return /^(data:image\/(png|jpe?g|webp);base64,|https:\/\/)/.test(v) ? v : '';
  }
  function hex(v, fb) { return /^#[0-9a-f]{6}$/i.test(v || '') ? v : (fb || '#0e4d3c'); }
  function fmtNPR(v) {
    if (S.formatNPR) { try { var r = S.formatNPR(v); if (r) return String(r); } catch (e) {} }
    if (v === '' || v == null) return '';
    var n = num(v); if (!n) return String(v);
    return 'NPR ' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }
  function waLink(b, text) {
    var n = S.waNumber ? S.waNumber(b.whatsapp || b.phone) : '';
    return n ? 'https://wa.me/' + n + (text ? '?text=' + encodeURIComponent(text) : '') : '';
  }
  function initials(name) {
    return String(name || 'C').trim().split(/\s+/).slice(0, 2)
      .map(function (w) { return w[0]; }).join('').toUpperCase() || 'C';
  }
  function slug(b) { return String(b.name || 'business').replace(/[^\w-]+/g, '-').toLowerCase() || 'business'; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  var toastTimer = null;
  function toast(msg) {
    var t = $('platformToast');
    if (!t) { t = document.createElement('div'); t.id = 'platformToast'; t.className = 'pf-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 3600);
  }
  function copyText(text, btn) {
    function done() { toast('Copied ✓'); if (btn) { var o = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(function () { btn.textContent = o; }, 1600); } }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(function () { fallback(); });
    else fallback();
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('Copy failed — long-press to copy manually.'); }
      ta.remove();
    }
  }
  function downloadBlob(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  /* ---------- record shape / storage (defensive vs parallel store.js) ---------- */
  var PLATFORM_FIELDS = ['products', 'menuItems', 'schedule', 'offersList', 'reviews', 'editor',
    'visibility', 'gallery', 'rooms', 'doctors', 'packages', 'facilities', 'referralCode'];
  var DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'],
    ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];
  function defaultSchedule() {
    var s = { tempClosed: false, holidayNote: '' };
    DAYS.forEach(function (d) { s[d[0]] = { closed: d[0] === 'sat', periods: [['09:00', '20:00'], ['', '']] }; });
    return s;
  }
  function ensure(b) {
    b = clone(b);
    b.products = arr(b.products); b.menuItems = arr(b.menuItems); b.offersList = arr(b.offersList);
    b.reviews = arr(b.reviews); b.gallery = arr(b.gallery).map(safeImg).filter(Boolean);
    b.rooms = arr(b.rooms); b.doctors = arr(b.doctors); b.packages = arr(b.packages); b.facilities = arr(b.facilities);
    if (!b.schedule || typeof b.schedule !== 'object' ||
        (!DAYS.some(function (d) { return b.schedule[d[0]]; }) && !b.schedule.tempClosed)) b.schedule = null;
    else {
      var ds = defaultSchedule();
      DAYS.forEach(function (d) {
        var day = b.schedule[d[0]] || {};
        var periods = arr(day.periods).map(function (p) { return [String((p || [])[0] || ''), String((p || [])[1] || '')]; });
        while (periods.length < 2) periods.push(['', '']);
        b.schedule[d[0]] = { closed: b.schedule[d[0]] ? !!day.closed : true, periods: periods.slice(0, 2) };
      });
      b.schedule.tempClosed = !!b.schedule.tempClosed;
      b.schedule.holidayNote = String(b.schedule.holidayNote || ds.holidayNote);
    }
    b.editor = Object.assign({ fontSize: 'm', align: 'left', bg: '', buttonStyle: 'pill',
      borderStyle: 'none', displayMode: 'full',
      sections: { catalogue: true, menu: true, offers: true, reviews: true, gallery: true, hours: true } }, b.editor || {});
    b.editor.sections = Object.assign({ catalogue: true, menu: true, offers: true, reviews: true, gallery: true, hours: true },
      (b.editor && b.editor.sections) || {});
    b.visibility = Object.assign({ phone: true, whatsapp: true, email: true, paymentQr: true, photos: true }, b.visibility || {});
    return b;
  }
  function rawRecords() {
    try { var r = JSON.parse(lsGet(S.STORAGE_KEY || 'cardsathi_records_v1') || '[]'); return Array.isArray(r) ? r : []; }
    catch (e) { return []; }
  }
  function mergeRaw(records) {
    var raw = {}; rawRecords().forEach(function (r) { if (r && r.id) raw[r.id] = r; });
    return arr(records).map(function (r) {
      var out = Object.assign({}, r), src = raw[r.id];
      if (src) PLATFORM_FIELDS.forEach(function (f) { if (src[f] != null && (out[f] == null || (Array.isArray(out[f]) && !out[f].length))) out[f] = src[f]; });
      return ensure(out);
    });
  }
  function localRecords() {
    var list = [];
    try { list = S.loadRecords ? S.loadRecords() : rawRecords(); } catch (e) { list = rawRecords(); }
    return mergeRaw(list);
  }
  function directoryAll() {
    var list = [];
    try { list = S.directoryRecords ? S.directoryRecords() : localRecords(); } catch (e) { list = localRecords(); }
    return mergeRaw(list);
  }
  function saveBusiness(b, opts) {
    opts = opts || {};
    b = ensure(b);
    var records = localRecords();
    var exists = records.some(function (r) { return r.id === b.id; });
    var createdCopy = false;
    if (b.sample || !exists) {
      b.id = uid('b'); b.sample = false; b.status = 'approved'; b.verified = false;
      b.createdAt = new Date().toISOString(); createdCopy = true;
    }
    b.updatedAt = new Date().toISOString();
    var clean = b;
    if (S.sanitizeRecord) {
      clean = S.sanitizeRecord(b);
      PLATFORM_FIELDS.forEach(function (f) { clean[f] = b[f]; });
      clean.id = b.id; clean.status = b.status || clean.status; clean.sample = false;
      clean.featured = !!b.featured; clean.verified = !!b.verified && !createdCopy;
      clean.createdAt = b.createdAt || clean.createdAt; clean.updatedAt = b.updatedAt;
      /* preserve fields sanitize may not know about */
      ['cover', 'ownerPhoto', 'paymentQr'].forEach(function (f) { if (b[f]) clean[f] = b[f]; });
    }
    clean = ensure(clean);
    var idx = records.findIndex(function (r) { return r.id === clean.id; });
    if (idx >= 0) records[idx] = clean; else records.push(clean);
    var ok = true;
    if (S.saveRecords) { try { ok = S.saveRecords(records) !== false; } catch (e) { ok = false; } }
    else ok = lsSet(S.STORAGE_KEY || 'cardsathi_records_v1', JSON.stringify(records));
    if (!ok) { toast('Could not save — browser storage is full. Try smaller photos.'); return null; }
    lsSet('cardsathi_platform_selected', clean.id);
    if (createdCopy && !opts.quiet) toast('Saved as your local copy of the demo business ✓');
    else if (!opts.quiet) toast(opts.message || 'Saved ✓');
    return clean;
  }

  /* ---------- industry / completeness / open-now / offers ---------- */
  function industryFor(category) {
    if (S.industryFor) {
      try {
        var r = S.industryFor(category);
        if (r) return { id: r.id || '', label: r.label || category || 'Business',
          sections: arr(r.sections).map(function (x) { var t = typeof x === 'string' ? x : (x.label || x.title || x.id || ''); return t ? t[0].toUpperCase() + t.slice(1) : ''; }).filter(Boolean),
          catalogueLabel: r.catalogueLabel || 'Catalogue', primaryCta: r.primaryCta || 'Enquire Now' };
      } catch (e) {}
    }
    var c = String(category || '').toLowerCase();
    var map = [
      [/cafe|restaurant|food|bakery/, 'Cafe & Restaurant', ['Menu', 'Offers', 'Gallery', 'Hours', 'Reviews'], 'Menu', 'Order on WhatsApp'],
      [/hotel|travel|tour|lodge/, 'Hotel & Travel', ['Rooms', 'Packages', 'Facilities', 'Gallery', 'Reviews'], 'Packages', 'Book on WhatsApp'],
      [/health|pharmacy|clinic|medical/, 'Health & Care', ['Doctors', 'Services', 'Hours', 'Reviews'], 'Services', 'Book Appointment'],
      [/shop|retail|store/, 'Shop & Retail', ['Catalogue', 'Offers', 'Gallery', 'Reviews'], 'Catalogue', 'Order on WhatsApp'],
      [/beauty|salon|spa/, 'Beauty & Salon', ['Services', 'Offers', 'Gallery', 'Reviews'], 'Services', 'Book Appointment'],
      [/education|school|institute/, 'Education', ['Courses', 'Facilities', 'Gallery', 'Reviews'], 'Courses', 'Enquire Now'],
      [/it|tech|service/, 'IT & Services', ['Services', 'Packages', 'Reviews'], 'Services', 'Get a Quote']
    ];
    for (var i = 0; i < map.length; i++) if (map[i][0].test(c))
      return { id: map[i][1], label: map[i][1], sections: map[i][2], catalogueLabel: map[i][3], primaryCta: map[i][4] };
    return { id: 'general', label: category || 'Business', sections: ['Catalogue', 'Offers', 'Gallery', 'Hours', 'Reviews'], catalogueLabel: 'Catalogue', primaryCta: 'Enquire Now' };
  }
  function completeness(b) {
    b = ensure(b);
    if (S.profileCompleteness) {
      try {
        var r = S.profileCompleteness(b);
        if (r && typeof r.score === 'number') {
          var items = arr(r.items).map(function (x) {
            return typeof x === 'string' ? { label: x, done: false, tip: '' }
              : { label: x.label || x.title || x.name || 'Item', done: !!(x.done || x.complete || x.ok), tip: x.tip || '' };
          });
          var recs = arr(r.recommendations).map(function (x) { return typeof x === 'string' ? x : (x.label || x.title || ''); }).filter(Boolean);
          if (!recs.length) recs = items.filter(function (i) { return !i.done; }).map(function (i) { return i.tip || ('Add ' + i.label.toLowerCase()); });
          return { score: Math.max(0, Math.min(100, Math.round(r.score))), items: items, recommendations: recs };
        }
      } catch (e) {}
    }
    var checks = [
      ['Business name & category', !!(b.name && b.category)], ['Logo / photo', !!b.photo],
      ['About description', !!b.description], ['Phone number', !!b.phone], ['WhatsApp', !!b.whatsapp],
      ['Address & city', !!(b.address && b.city)], ['Opening hours', !!(b.schedule || b.hours)],
      ['Catalogue or menu items', !!(b.products.length || b.menuItems.length || arr(b.servicesDetailed).length)],
      ['An active offer', !!(b.offersList.length || b.offer)], ['Gallery photos', !!(b.gallery.length || b.cover)],
      ['Social / website link', !!(b.facebook || b.instagram || b.website)], ['Google Review link', !!b.googleReview], ['Services listed', !!arr(b.services).length]
    ].map(function (c) { return { label: c[0], done: c[1] }; });
    var done = checks.filter(function (c) { return c.done; }).length;
    return { score: Math.round(done / checks.length * 100), items: checks,
      recommendations: checks.filter(function (c) { return !c.done; }).map(function (c) { return 'Add ' + c.label.toLowerCase(); }) };
  }
  function nepalNow() {
    try {
      var parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kathmandu', weekday: 'short',
        hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
      var get = function (t) { var p = parts.find(function (x) { return x.type === t; }); return p ? p.value : ''; };
      return { day: get('weekday').toLowerCase().slice(0, 3), mins: (parseInt(get('hour'), 10) % 24) * 60 + parseInt(get('minute'), 10),
        label: new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kathmandu', weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date()) + ' (Nepal)' };
    } catch (e) { var d = new Date(); return { day: ['sun','mon','tue','wed','thu','fri','sat'][d.getDay()], mins: d.getHours() * 60 + d.getMinutes(), label: d.toLocaleString() }; }
  }
  function toMins(t) { var m = String(t || '').match(/^(\d{1,2}):(\d{2})/); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function fmtTime(t) {
    var m = toMins(t); if (m == null) return String(t || '');
    var h = Math.floor(m / 60), ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
    return h + ':' + String(m % 60).padStart(2, '0') + ' ' + ap;
  }
  function openNow(b) {
    b = ensure(b);
    if (b.schedule && b.schedule.tempClosed) return { open: false, label: 'Temporarily closed' + (b.schedule.holidayNote ? ' · ' + b.schedule.holidayNote : '') };
    /* Single source of truth in store.js, shared with directory/profile:
       structured schedule first, hours text fallback, Asia/Kathmandu. */
    var v = S.isOpenNowFor ? S.isOpenNowFor(b, new Date()) : null;
    if (v === true) return { open: true, label: 'Open now' };
    if (v === false) return { open: false, label: 'Closed now' };
    return { open: null, label: 'Hours not set' };
  }
  function offerState(o) {
    if (S.offerState) {
      try {
        var r = S.offerState(o, new Date());
        var s = typeof r === 'string' ? r : (r && (r.state || r.status)) || (r && r.active ? 'active' : r && r.expired ? 'expired' : '');
        if (s) return String(s).toLowerCase();
        if (typeof r === 'boolean') return r ? 'active' : 'expired';
      } catch (e) {}
    }
    var today = new Date(); today.setHours(0, 0, 0, 0);
    if (o.end && new Date(o.end + 'T23:59:59') < today) return 'expired';
    if (o.start && new Date(o.start + 'T00:00:00') > today) return 'upcoming';
    return 'active';
  }
  function filterItems(items, q, cat) {
    if (S.filterItems) { try { var r = S.filterItems(items, q, cat); if (Array.isArray(r)) return r; } catch (e) {} }
    q = String(q || '').trim().toLowerCase();
    return arr(items).filter(function (it) {
      var hay = [it.name, it.desc, it.description, it.category].join(' ').toLowerCase();
      return (!q || hay.indexOf(q) >= 0) && (!cat || cat === 'all' || it.category === cat);
    });
  }
  function referralCode(b) {
    if (b.referralCode) return String(b.referralCode);
    if (S.referralCodeFor) { try { var r = S.referralCodeFor(b); if (r) return String(r); } catch (e) {} }
    return (initials(b.name).replace(/[^A-Z]/g, '') || 'CS') + '-' + String(b.id || 'sathi').replace(/[^a-z0-9]/gi, '').slice(-6).toUpperCase();
  }
  function cardLink(b) { return S.cardLink ? S.cardLink(b, location.href) : location.href.split('#')[0] + '#/c/' + (S.encodeCard ? S.encodeCard(b) : ''); }
  function linkFor(b, mode) {
    var want = mode === 'menu' ? '#/m/' : mode === 'catalogue' ? '#/p/' : '#/c/';
    if (S.cardLinkMode) {
      var tries = [mode, mode === 'menu' ? 'm' : mode === 'catalogue' ? 'p' : 'card', mode === 'catalogue' ? 'products' : mode];
      for (var i = 0; i < tries.length; i++) {
        try { var r = S.cardLinkMode(b, tries[i]); if (typeof r === 'string' && r.indexOf(want) >= 0) return r; } catch (e) {}
      }
    }
    return cardLink(b).replace('#/c/', want);
  }
  function linkWarning(link) {
    if (S.linkSizeWarning) {
      try {
        var r = S.linkSizeWarning(link);
        if (typeof r === 'string' && r) return r;
        if (r && typeof r === 'object' && (r.message || r.warning)) return String(r.message || r.warning);
        if (r === true) return 'This share link is long — the QR may be dense. Smaller photos / fewer items help.';
        if (r === false || r === '') return '';
      } catch (e) {}
    }
    if (link.length > 2200) return 'Share link is very long (' + link.length + ' characters) — QR codes may be hard to scan. Reduce photos/items.';
    if (link.length > 1200) return 'Share link is long (' + link.length + ' characters) — test-scan the QR before printing.';
    return '';
  }

  /* ---------- enquiries (browser-local demo inbox) ---------- */
  var ENQ_KEY = 'cardsathi_enquiries_v1';
  function normEnquiry(e) {
    e = e || {};
    var status = e.status || (e.done ? 'done' : e.read ? 'read' : 'new');
    return { id: e.id || uid('e'), businessId: e.businessId || '', businessName: e.businessName || '',
      name: e.name || '', phone: e.phone || '', type: e.type || 'General', message: e.message || '',
      contactMethod: String(e.contactMethod || e.method || 'whatsapp').toLowerCase(), method: String(e.contactMethod || e.method || 'whatsapp').toLowerCase(),
      status: status, read: status !== 'new', done: status === 'done', demo: !!e.demo,
      createdAt: e.createdAt || e.date || new Date().toISOString(), date: e.date || e.createdAt || new Date().toISOString() };
  }
  function loadEnquiries() {
    var list = null;
    if (S.loadEnquiries) { try { list = S.loadEnquiries(); } catch (e) {} }
    if (!Array.isArray(list)) { try { list = JSON.parse(lsGet(ENQ_KEY) || '[]'); } catch (e) { list = []; } }
    return arr(list).map(normEnquiry);
  }
  function saveEnquiries(list) {
    list = arr(list).map(normEnquiry);
    if (S.saveEnquiries) { try { if (S.saveEnquiries(list) !== false) return true; } catch (e) {} }
    return lsSet(ENQ_KEY, JSON.stringify(list));
  }
  function addEnquiry(e) {
    e = normEnquiry(e);
    if (S.addEnquiry) { try { S.addEnquiry(e); return e; } catch (err) {} }
    var list = loadEnquiries(); list.unshift(e); saveEnquiries(list); return e;
  }
  function updateEnquiry(id, patch) {
    if (S.updateEnquiry) { try { S.updateEnquiry(id, patch); return; } catch (e) {} }
    saveEnquiries(loadEnquiries().map(function (x) { return x.id === id ? normEnquiry(Object.assign({}, x, patch)) : x; }));
  }
  function deleteEnquiry(id) {
    if (S.deleteEnquiry) { try { S.deleteEnquiry(id); return; } catch (e) {} }
    saveEnquiries(loadEnquiries().filter(function (x) { return x.id !== id; }));
  }
  function seedDemoEnquiries(b) {
    var list = loadEnquiries();
    if (list.some(function (e) { return e.businessId === b.id; })) return list;
    list = [
      normEnquiry({ businessId: b.id, businessName: b.name, name: 'Demo Customer (sample)', phone: '9840000000',
        type: 'Price enquiry', message: 'DEMO enquiry — Namaste, what is the price and is home delivery available?',
        contactMethod: 'whatsapp', status: 'new', demo: true }),
      normEnquiry({ businessId: b.id, businessName: b.name, name: 'Demo Visitor (sample)', phone: '9850000000',
        type: 'Booking', message: 'DEMO enquiry — Can I book for tomorrow morning?',
        contactMethod: 'call', status: 'read', demo: true })
    ].concat(list);
    saveEnquiries(list); return list;
  }

  /* ---------- effective catalogue / menu / offers / reviews ---------- */
  function derivedProducts(b) {
    return arr(b.servicesDetailed).map(function (s, i) {
      return { id: 'svc-' + i, name: s.name, desc: '', price: num(s.price), category: 'Services',
        available: true, featured: i === 0, discount: '', photo: '', order: i, derived: true };
    });
  }
  function effectiveProducts(b) {
    var list = arr(ensure(b).products).slice().sort(function (a, c) { return (a.order || 0) - (c.order || 0); });
    return list.length ? list : derivedProducts(b);
  }
  function effectiveMenu(b) {
    var list = arr(ensure(b).menuItems);
    if (list.length) return list;
    var ind = industryFor(b.category);
    if (/menu/i.test(ind.catalogueLabel) || /cafe|restaurant/i.test(b.category || ''))
      return arr(b.servicesDetailed).map(function (s, i) {
        return { id: 'msvc-' + i, name: s.name, desc: '', price: num(s.price), category: 'Popular',
          veg: '', spicy: 0, popular: i === 0, available: true, photo: '', derived: true };
      });
    return [];
  }
  function effectiveOffers(b) {
    var list = arr(ensure(b).offersList);
    if (list.length) return list;
    return b.offer ? [{ id: 'offer-main', title: b.offer, desc: '', discount: '', photo: '', start: '', end: '', terms: '', derived: true }] : [];
  }
  var DEMO_REVIEWS = [
    { id: 'demo-rev-1', name: 'Demo Reviewer', rating: 5, text: 'DEMO review — friendly service and a beautiful digital card. (Sample only, not a real customer.)', date: '2026-12-01', response: '', reported: false, hidden: false, demo: true },
    { id: 'demo-rev-2', name: 'Sample Visitor', rating: 4, text: 'DEMO review — easy to find on WhatsApp and directions were clear. (Sample only.)', date: '2026-12-05', response: '', reported: false, hidden: false, demo: true }
  ];
  function overlayReviews(bizId) {
    try { var all = JSON.parse(lsGet('cardsathi_public_reviews_v1') || '{}'); return arr(all[bizId]); } catch (e) { return []; }
  }
  function saveOverlayReview(bizId, review) {
    var all = {}; try { all = JSON.parse(lsGet('cardsathi_public_reviews_v1') || '{}'); } catch (e) {}
    all[bizId] = arr(all[bizId]).filter(function (r) { return r.id !== review.id; });
    if (review) all[bizId].unshift(review);
    lsSet('cardsathi_public_reviews_v1', JSON.stringify(all));
  }
  function effectiveReviews(b) {
    b = ensure(b);
    var seen = {}, out = [];
    b.reviews.concat(overlayReviews(b.id)).forEach(function (r) {
      if (r && r.id && !seen[r.id]) { seen[r.id] = 1; out.push(r); }
    });
    if (!out.length && b.sample) out = clone(DEMO_REVIEWS);
    return out;
  }
  function stars(n) { n = Math.max(0, Math.min(5, Math.round(num(n)))); return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n); }
  function galleryOf(b) {
    b = ensure(b);
    if (b.visibility.photos === false) return [];
    var seen = {}, out = [];
    b.gallery.concat([b.cover, b.ownerPhoto, b.photo]).forEach(function (src) {
      src = safeImg(src); if (src && !seen[src]) { seen[src] = 1; out.push(src); }
    });
    return out;
  }
  function priceHtml(item) {
    var p = num(item.price); if (!p) return item.price ? '<strong>' + esc(item.price) + '</strong>' : '';
    var dm = String(item.discount == null ? '' : item.discount).trim().match(/^(\d+(?:\.\d+)?)\s*%?\s*(off)?$/i);
    var d = dm ? parseFloat(dm[1]) : 0;
    if (d > 0 && d < 100) return '<strong>' + esc(fmtNPR(Math.round(p * (100 - d) / 100))) + '</strong> <s>' + esc(fmtNPR(p)) + '</s> <span class="pf-badge pf-badge-off">-' + esc(d) + '%</span>';
    return '<strong>' + esc(fmtNPR(p)) + '</strong>';
  }
  function badge(text, cls) { return '<span class="pf-badge ' + (cls || '') + '">' + esc(text) + '</span>'; }

  /* ================= DASHBOARD ================= */
  var TABS = [['overview', 'Overview'], ['card', 'My Card'], ['catalogue', 'Catalogue'], ['menu', 'Menu'],
    ['hours', 'Hours'], ['enquiries', 'Enquiries'], ['reviews', 'Reviews'], ['offers', 'Offers'],
    ['qr', 'QR Studio'], ['editor', 'Editor'], ['kit', 'Identity Kit'], ['referral', 'Referral'], ['settings', 'Settings']];
  var D = { biz: null, isDemo: false, tab: 'overview', catView: 'grid', catQ: '', catCat: 'all',
    menuQ: '', editProduct: null, editMenu: null, editOffer: null, pendingPhoto: {},
    enqFilter: 'all', enqQ: '', qr: { dest: 'profile', fg: '#0a382c', bg: '#ffffff', text: 'Scan to view our digital card' },
    editorDraft: null, undo: [], redo: [], previewWidth: 'mobile', flipped: false };
  function demoBiz() {
    var s = (S.SAMPLES && S.SAMPLES[0]) || { id: 'sample-demo', name: 'Demo Business', category: 'Cafe', sample: true };
    var b = ensure(s); b.sample = true; return b;
  }
  function pickBiz() {
    var records = localRecords(), wanted = lsGet('cardsathi_platform_selected');
    var found = records.find(function (r) { return r.id === wanted; }) || records[0];
    if (found) { D.biz = ensure(found); D.isDemo = false; }
    else { D.biz = demoBiz(); D.isDemo = true; }
  }
  function persist(opts) {
    var saved = saveBusiness(D.biz, opts);
    if (saved) { D.biz = saved; D.isDemo = false; renderShell(false); }
    return saved;
  }
  function renderShell(resetTab) {
    var host = $('platformDashboard'); if (!host) return;
    if (resetTab) D.tab = 'overview';
    var records = localRecords();
    var opts = records.map(function (r) {
      return '<option value="' + esc(r.id) + '"' + (!D.isDemo && D.biz.id === r.id ? ' selected' : '') + '>' +
        esc(r.name || 'Untitled business') + (r.city ? ' · ' + esc(r.city) : '') + '</option>';
    }).join('') + '<option value="__demo"' + (D.isDemo ? ' selected' : '') + '>Demo Business (sample)</option>';
    host.innerHTML =
      '<div class="pf-dash">' +
      '<div class="pf-dash-top"><div><label class="pf-label" for="pfBizSelect">Business</label>' +
      '<select class="input pf-biz-select" id="pfBizSelect">' + opts + '</select></div>' +
      '<div class="pf-dash-actions"><a class="btn btn-small" href="#create">+ New / edit registration</a>' +
      '<a class="btn btn-solid btn-small" target="_blank" rel="noopener" href="' + esc(cardLink(D.biz)) + '">View my card ↗</a></div></div>' +
      (D.isDemo ? '<div class="pf-note pf-note-demo" role="note"><strong>Demo mode.</strong> No business on this device yet, so you are exploring with a clearly-labelled sample. ' +
        'Anything you save here creates your own local copy — or <a href="#create">create your free card</a> first for your real details.</div>' : '') +
      '<div class="pf-tabs" role="tablist" aria-label="Dashboard sections">' +
      TABS.map(function (t) {
        return '<button type="button" role="tab" aria-selected="' + (D.tab === t[0]) + '" class="pf-tab' +
          (D.tab === t[0] ? ' active' : '') + '" data-act="tab" data-tab="' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div><div id="pfPanel" class="pf-panel"></div></div>';
    renderPanel();
  }
  function renderPanel() {
    var panel = $('pfPanel'); if (!panel) return;
    document.querySelectorAll('.pf-tab').forEach(function (t) {
      t.classList.toggle('active', t.dataset.tab === D.tab);
      t.setAttribute('aria-selected', String(t.dataset.tab === D.tab));
    });
    var fn = { overview: tabOverview, card: tabCard, catalogue: tabCatalogue, menu: tabMenu, hours: tabHours,
      enquiries: tabEnquiries, reviews: tabReviews, offers: tabOffers, qr: tabQr, editor: tabEditor,
      kit: tabKit, referral: tabReferral, settings: tabSettings }[D.tab] || tabOverview;
    panel.innerHTML = fn();
    if (D.tab === 'qr') updateQrPreview();
    if (D.tab === 'kit') renderKitPreviews();
    if (D.tab === 'editor') updateEditorPreview();
  }
  function openBadge(b) {
    var o = openNow(b);
    return '<span class="pf-badge ' + (o.open === true ? 'pf-badge-open' : o.open === false ? 'pf-badge-closed' : '') + '">' + esc(o.label) + '</span>';
  }
  function statCard(label, value, sub) {
    return '<div class="pf-stat"><strong>' + esc(value) + '</strong><span>' + esc(label) + '</span>' +
      (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
  }
  function tabOverview() {
    var b = D.biz, c = completeness(b), ind = industryFor(b.category);
    var reviews = effectiveReviews(b).filter(function (r) { return !r.hidden; });
    var avg = reviews.length ? (reviews.reduce(function (a, r) { return a + num(r.rating); }, 0) / reviews.length).toFixed(1) : '—';
    var allDemo = reviews.length && reviews.every(function (r) { return r.demo; });
    var enqs = loadEnquiries().filter(function (e) { return e.businessId === b.id; });
    var unread = enqs.filter(function (e) { return e.status === 'new'; }).length;
    var views = S.getViews ? S.getViews(b.id) : 0;
    var circ = 2 * Math.PI * 52;
    return '<div class="pf-grid pf-grid-2">' +
      '<div class="pf-card"><h3>Profile completeness</h3><div class="pf-ring-row">' +
      '<svg class="pf-ring" viewBox="0 0 120 120" role="img" aria-label="Profile ' + c.score + '% complete">' +
      '<circle cx="60" cy="60" r="52" class="pf-ring-bg"/><circle cx="60" cy="60" r="52" class="pf-ring-fg" ' +
      'stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + (circ * (1 - c.score / 100)).toFixed(1) + '"/>' +
      '<text x="60" y="66" text-anchor="middle">' + c.score + '%</text></svg>' +
      '<div><div class="pf-bar" aria-hidden="true"><span style="width:' + c.score + '%"></span></div>' +
      (c.recommendations.length ? '<p class="pf-label">Recommended next</p><ul class="pf-recs">' +
        c.recommendations.slice(0, 5).map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>'
        : '<p>Your profile looks complete. 🎉</p>') + '</div></div>' +
      '<ul class="pf-checks">' + c.items.map(function (i) {
        return '<li class="' + (i.done ? 'done' : '') + '">' + (i.done ? '✓ ' : '○ ') + esc(i.label) + '</li>';
      }).join('') + '</ul></div>' +
      '<div class="pf-card"><h3>' + esc(b.name) + (D.isDemo ? ' ' + badge('Demo', 'pf-badge-demo') : '') + '</h3>' +
      '<p class="pf-muted">' + esc(ind.label) + (b.city ? ' · ' + esc(b.city) : '') + '</p>' +
      '<p>' + openBadge(b) + ' <span class="pf-muted">' + esc(nepalNow().label) + '</span></p>' +
      '<p class="pf-muted">Industry sections: ' + esc(ind.sections.join(' · ') || 'Catalogue · Offers · Reviews') + '</p>' +
      '<div class="pf-stats">' +
      statCard('Catalogue items', effectiveProducts(b).length) + statCard('Menu items', effectiveMenu(b).length) +
      statCard('Active offers', effectiveOffers(b).filter(function (o) { return offerState(o) === 'active'; }).length) +
      statCard('Reviews', reviews.length, reviews.length ? avg + ' ★' + (allDemo ? ' (demo)' : '') : 'No reviews yet') +
      statCard('New enquiries', unread, 'demo inbox') + statCard('Card views', views, 'this device') +
      '</div><div class="pf-btn-row">' +
      '<a class="btn btn-solid btn-small" target="_blank" rel="noopener" href="' + esc(cardLink(b)) + '">Open my card</a>' +
      '<a class="btn btn-small" target="_blank" rel="noopener" href="' + esc(linkFor(b, 'menu')) + '">Menu link</a>' +
      '<a class="btn btn-small" target="_blank" rel="noopener" href="' + esc(linkFor(b, 'catalogue')) + '">Catalogue link</a>' +
      '<button class="btn btn-small" type="button" data-act="tab" data-tab="qr">QR Studio</button>' +
      '<button class="btn btn-small" type="button" data-act="tab" data-tab="catalogue">Add products</button>' +
      '</div></div></div>';
  }
  function tabCard() {
    var b = D.biz, link = cardLink(b), warn = linkWarning(link);
    var mode = b.editor.displayMode === 'compact' ? 'compact' : 'full';
    return '<div class="pf-grid pf-grid-2"><div class="pf-card"><h3>My Card</h3>' +
      '<p class="pf-muted">Your QR opens this virtual visiting card directly — never a contact form. Saving a contact stays an optional button on the card.</p>' +
      '<img class="pf-qr-img" alt="QR code for ' + esc(b.name) + '" src="' + esc(qrImageUrl(link, 480, D.qr.fg, D.qr.bg)) + '">' +
      '<p class="pf-linkbox">' + esc(link) + '</p>' +
      (warn ? '<div class="pf-note pf-note-warn">⚠️ ' + esc(warn) + '</div>' : '') +
      '<div class="pf-btn-row"><button class="btn btn-solid btn-small" type="button" data-act="copy" data-copy="' + esc(link) + '">Copy profile link</button>' +
      '<a class="btn btn-small" target="_blank" rel="noopener" href="' + esc(link) + '">Preview card ↗</a>' +
      '<button class="btn btn-small" type="button" data-act="tab" data-tab="qr">Design QR &amp; posters</button></div></div>' +
      '<div class="pf-card"><h3>Display mode</h3>' +
      '<p class="pf-muted">Compact shows a short summary first with a “View full profile” button. Full shows every section at once.</p>' +
      '<div class="pf-seg" role="group" aria-label="Display mode">' +
      '<button type="button" class="' + (mode === 'full' ? 'active' : '') + '" data-act="display-mode" data-mode="full">Full profile</button>' +
      '<button type="button" class="' + (mode === 'compact' ? 'active' : '') + '" data-act="display-mode" data-mode="compact">Compact</button></div>' +
      '<p class="pf-muted">Sections on/off, colours and typography live in the <button type="button" class="pf-inline-link" data-act="tab" data-tab="editor">Editor tab</button>.</p>' +
      '<h3>Quick links</h3><div class="pf-btn-row">' +
      '<button class="btn btn-small" type="button" data-act="copy" data-copy="' + esc(linkFor(b, 'menu')) + '">Copy menu-only link</button>' +
      '<button class="btn btn-small" type="button" data-act="copy" data-copy="' + esc(linkFor(b, 'catalogue')) + '">Copy catalogue-only link</button>' +
      '<a class="btn btn-small" href="#directory">See in directory</a></div></div></div>';
  }

  /* ----- catalogue ----- */
  function productCard(p, b, opts) {
    opts = opts || {};
    var showPhoto = b.visibility.photos !== false && safeImg(p.photo);
    var wa = waLink(b, 'Namaste ' + b.name + ', I want to enquire about "' + p.name + '"' + (num(p.price) ? ' (' + fmtNPR(p.price) + ')' : '') + '.');
    return '<article class="pf-item' + (opts.list ? ' pf-item-list' : '') + '">' +
      (showPhoto ? '<img class="pf-item-img" loading="lazy" src="' + esc(safeImg(p.photo)) + '" alt="' + esc(p.name) + '">'
        : '<div class="pf-item-img pf-item-ph" aria-hidden="true">' + esc(initials(p.name)) + '</div>') +
      '<div class="pf-item-body"><h4>' + esc(p.name) + '</h4>' +
      (p.desc ? '<p class="pf-muted">' + esc(p.desc) + '</p>' : '') +
      '<p class="pf-price">' + priceHtml(p) + '</p><p class="pf-badges">' +
      (p.category ? badge(p.category) : '') + (p.discount && !/^(\d+(?:\.\d+)?)\s*%?\s*(off)?$/i.test(String(p.discount).trim()) ? badge(String(p.discount), 'pf-badge-off') : '') + (p.featured ? badge('★ Featured', 'pf-badge-featured') : '') +
      (p.available === false ? badge('Unavailable', 'pf-badge-closed') : badge('Available', 'pf-badge-open')) +
      (p.derived ? badge('From services') : '') + '</p>' +
      '<div class="pf-btn-row">' +
      (opts.public ? '<button class="btn btn-small" type="button" data-pact="product" data-id="' + esc(p.id) + '">Details</button>' : '') +
      (wa && b.visibility.whatsapp !== false ? '<a class="btn btn-solid btn-small" target="_blank" rel="noopener" href="' + esc(wa) + '">WhatsApp enquiry</a>' : '') +
      (opts.admin ? '<button class="btn btn-small" type="button" data-act="prod-edit" data-id="' + esc(p.id) + '">Edit</button>' +
        '<button class="btn btn-small" type="button" data-act="prod-up" data-id="' + esc(p.id) + '" aria-label="Move up">↑</button>' +
        '<button class="btn btn-small" type="button" data-act="prod-down" data-id="' + esc(p.id) + '" aria-label="Move down">↓</button>' +
        '<button class="btn btn-small btn-danger" type="button" data-act="prod-del" data-id="' + esc(p.id) + '">Delete</button>' : '') +
      '</div></div></article>';
  }
  function catalogueListHtml(b, q, cat, view, admin, pub) {
    var items = filterItems(effectiveProducts(b), q, cat);
    if (!items.length) return '<div class="pf-empty">No items match. ' + (admin ? 'Add your first product with the form.' : 'Try another search.') + '</div>';
    return '<div class="' + (view === 'list' ? 'pf-list' : 'pf-items') + '">' +
      items.map(function (p) { return productCard(p, b, { list: view === 'list', admin: admin, public: pub }); }).join('') + '</div>';
  }
  function catOptions(items, current) {
    var cats = []; arr(items).forEach(function (i) { if (i.category && cats.indexOf(i.category) < 0) cats.push(i.category); });
    return '<option value="all">All categories</option>' + cats.map(function (c) {
      return '<option' + (c === current ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
  }
  function tabCatalogue() {
    var b = D.biz, p = D.editProduct || {};
    var derivedOnly = !b.products.length && derivedProducts(b).length;
    return '<div class="pf-grid pf-grid-side"><div class="pf-card"><h3>' + (p.id ? 'Edit product' : 'Add product') + '</h3>' +
      (derivedOnly ? '<div class="pf-note">Showing items imported from your priced services. <button type="button" class="pf-inline-link" data-act="prod-import">Import them into the catalogue</button> to edit, reorder and add photos.</div>' : '') +
      '<form data-form="product" class="pf-form">' +
      '<label class="pf-label">Name *<input class="input" name="name" required maxlength="80" value="' + esc(p.name || '') + '" placeholder="e.g. Cappuccino"></label>' +
      '<label class="pf-label">Description<textarea class="input" name="desc" rows="2" maxlength="300" placeholder="Short, tasty detail">' + esc(p.desc || '') + '</textarea></label>' +
      '<div class="pf-form-2"><label class="pf-label">Price (NPR)<input class="input" name="price" type="number" min="0" step="any" value="' + esc(p.price || '') + '" placeholder="320"></label>' +
      '<label class="pf-label">Category<input class="input" name="category" maxlength="40" value="' + esc(p.category || '') + '" placeholder="Coffee"></label></div>' +
      '<div class="pf-form-2"><label class="pf-label">Discount<input class="input" name="discount" maxlength="40" value="' + esc(p.discount || '') + '" placeholder="10% off"></label>' +
      '<label class="pf-label">Photo (square crop)<input class="input" type="file" accept="image/*" data-photo="product"></label></div>' +
      '<div id="pfPhotoPreview-product">' + ((D.pendingPhoto.product || p.photo) ? '<img class="pf-thumb" src="' + esc(safeImg(D.pendingPhoto.product || p.photo)) + '" alt="Product photo preview">' : '') + '</div>' +
      '<label class="check-label"><input type="checkbox" name="available"' + (p.available === false ? '' : ' checked') + '> Available</label>' +
      '<label class="check-label"><input type="checkbox" name="featured"' + (p.featured ? ' checked' : '') + '> Featured</label>' +
      '<div class="pf-btn-row"><button class="btn btn-solid btn-small" type="submit">' + (p.id ? 'Save product' : 'Add product') + '</button>' +
      (p.id ? '<button class="btn btn-small" type="button" data-act="prod-cancel">Cancel edit</button>' : '') + '</div></form></div>' +
      '<div class="pf-card"><div class="pf-toolbar"><h3>Catalogue preview</h3>' +
      '<div class="pf-seg" role="group" aria-label="Catalogue view">' +
      '<button type="button" class="' + (D.catView === 'grid' ? 'active' : '') + '" data-act="cat-view" data-view="grid">Grid</button>' +
      '<button type="button" class="' + (D.catView === 'list' ? 'active' : '') + '" data-act="cat-view" data-view="list">List</button></div></div>' +
      '<div class="pf-toolbar"><input class="input" type="search" id="pfCatSearch" placeholder="Search products…" value="' + esc(D.catQ) + '" aria-label="Search products">' +
      '<select class="input" id="pfCatFilter" aria-label="Filter by category">' + catOptions(effectiveProducts(b), D.catCat) + '</select></div>' +
      '<div id="pfCatList">' + catalogueListHtml(b, D.catQ, D.catCat, D.catView, true) + '</div></div></div>';
  }

  /* ----- menu ----- */
  function menuItemHtml(m, b, admin) {
    var wa = waLink(b, 'Namaste ' + b.name + ', I want to order "' + m.name + '"' + (num(m.price) ? ' (' + fmtNPR(m.price) + ')' : '') + '.');
    return '<div class="pf-menu-item">' +
      (b.visibility.photos !== false && safeImg(m.photo) ? '<img class="pf-thumb" loading="lazy" src="' + esc(safeImg(m.photo)) + '" alt="' + esc(m.name) + '">' : '') +
      '<div class="pf-menu-main"><strong>' + esc(m.name) + '</strong> ' +
      (m.veg === 'veg' || m.veg === true ? '<span class="pf-veg" title="Vegetarian" aria-label="Vegetarian">●</span>' :
        m.veg === 'nonveg' || m.veg === false ? '<span class="pf-nonveg" title="Non-vegetarian" aria-label="Non-vegetarian">●</span>' : '') +
      (num(m.spicy) > 0 ? badge('🌶'.repeat(Math.min(3, num(m.spicy))) + ' Spicy') : '') + (m.popular ? badge('★ Popular', 'pf-badge-featured') : '') +
      (m.available === false ? badge('Unavailable', 'pf-badge-closed') : '') + (m.derived ? badge('From services') : '') +
      (m.desc ? '<p class="pf-muted">' + esc(m.desc) + '</p>' : '') +
      (admin ? '<div class="pf-btn-row"><button class="btn btn-small" type="button" data-act="menu-edit" data-id="' + esc(m.id) + '">Edit</button>' +
        '<button class="btn btn-small btn-danger" type="button" data-act="menu-del" data-id="' + esc(m.id) + '">Delete</button></div>'
        : (wa && b.visibility.whatsapp !== false && m.available !== false
          ? '<div class="pf-btn-row"><a class="btn btn-small" target="_blank" rel="noopener" href="' + esc(wa) + '">Order on WhatsApp</a></div>' : '')) +
      '</div><div class="pf-price">' + priceHtml(m) + '</div></div>';
  }
  function menuGroupedHtml(b, admin, q) {
    var items = filterItems(effectiveMenu(b), q || '', 'all');
    if (!items.length) return '<div class="pf-empty">No menu items yet.' + (admin ? ' Add your first dish with the form.' : '') + '</div>';
    var groups = {}, order = [];
    items.forEach(function (m) { var c = m.category || 'Menu'; if (!groups[c]) { groups[c] = []; order.push(c); } groups[c].push(m); });
    return order.map(function (c) {
      return '<h4 class="pf-group-title">' + esc(c) + '</h4>' + groups[c].map(function (m) { return menuItemHtml(m, b, admin); }).join('');
    }).join('');
  }
  function tabMenu() {
    var b = D.biz, m = D.editMenu || {};
    var vegVal = (m.veg === 'veg' || m.veg === true) ? 'veg' : (m.veg === 'nonveg' || m.veg === false) ? 'nonveg' : '';
    return '<div class="pf-grid pf-grid-side"><div class="pf-card"><h3>' + (m.id ? 'Edit menu item' : 'Add menu item') + '</h3>' +
      '<form data-form="menu" class="pf-form">' +
      '<label class="pf-label">Dish name *<input class="input" name="name" required maxlength="80" value="' + esc(m.name || '') + '" placeholder="e.g. Chicken Momo"></label>' +
      '<label class="pf-label">Description<textarea class="input" name="desc" rows="2" maxlength="300">' + esc(m.desc || '') + '</textarea></label>' +
      '<div class="pf-form-2"><label class="pf-label">Price (NPR)<input class="input" name="price" type="number" min="0" step="any" value="' + esc(m.price || '') + '"></label>' +
      '<label class="pf-label">Category<input class="input" name="category" maxlength="40" value="' + esc(m.category || '') + '" placeholder="Momo"></label></div>' +
      '<div class="pf-form-2"><label class="pf-label">Veg / Non-veg<select class="input" name="veg">' +
      '<option value=""' + (!vegVal ? ' selected' : '') + '>Not marked</option>' +
      '<option value="veg"' + (vegVal === 'veg' ? ' selected' : '') + '>● Vegetarian</option>' +
      '<option value="nonveg"' + (vegVal === 'nonveg' ? ' selected' : '') + '>● Non-vegetarian</option></select></label>' +
      '<label class="pf-label">Photo<input class="input" type="file" accept="image/*" data-photo="menu"></label></div>' +
      '<div id="pfPhotoPreview-menu">' + ((D.pendingPhoto.menu || m.photo) ? '<img class="pf-thumb" src="' + esc(safeImg(D.pendingPhoto.menu || m.photo)) + '" alt="Dish photo preview">' : '') + '</div>' +
      '<label class="pf-label">Spice level<select class="input" name="spicy">' +
      [[0, 'Not spicy'], [1, '🌶 Mild'], [2, '🌶🌶 Medium'], [3, '🌶🌶🌶 Hot']].map(function (o) {
        return '<option value="' + o[0] + '"' + (num(m.spicy) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
      '<label class="check-label"><input type="checkbox" name="popular"' + (m.popular ? ' checked' : '') + '> ★ Popular</label>' +
      '<label class="check-label"><input type="checkbox" name="available"' + (m.available === false ? '' : ' checked') + '> Available</label>' +
      '<div class="pf-btn-row"><button class="btn btn-solid btn-small" type="submit">' + (m.id ? 'Save item' : 'Add item') + '</button>' +
      (m.id ? '<button class="btn btn-small" type="button" data-act="menu-cancel">Cancel edit</button>' : '') + '</div></form></div>' +
      '<div class="pf-card"><div class="pf-toolbar"><h3>Public menu preview</h3>' + openBadge(b) + '</div>' +
      '<input class="input" type="search" id="pfMenuSearch" placeholder="Search menu…" value="' + esc(D.menuQ) + '" aria-label="Search menu">' +
      '<div id="pfMenuList">' + menuGroupedHtml(b, true, D.menuQ) + '</div>' +
      '<div class="pf-note">Menu-only link (perfect for table QR): <span class="pf-linkbox">' + esc(linkFor(b, 'menu')) + '</span>' +
      '<div class="pf-btn-row"><button class="btn btn-small" type="button" data-act="copy" data-copy="' + esc(linkFor(b, 'menu')) + '">Copy menu link</button>' +
      '<a class="btn btn-small" target="_blank" rel="noopener" href="' + esc(linkFor(b, 'menu')) + '">Open menu ↗</a></div></div></div></div>';
  }

  /* ----- hours ----- */
  function hoursTableHtml(b) {
    b = ensure(b);
    if (!b.schedule) return b.hours ? '<p>' + esc(b.hours) + '</p>' : '<p class="pf-muted">Opening hours not set yet.</p>';
    var today = nepalNow().day;
    return (b.schedule.tempClosed ? '<div class="pf-note pf-note-warn">Temporarily closed' +
        (b.schedule.holidayNote ? ' — ' + esc(b.schedule.holidayNote) : '') + '</div>' : '') +
      '<table class="pf-table"><tbody>' + DAYS.map(function (d) {
        var day = b.schedule[d[0]];
        var txt = day.closed ? 'Closed' : day.periods.filter(function (p) { return p[0] && p[1]; })
          .map(function (p) { return fmtTime(p[0]) + ' – ' + fmtTime(p[1]); }).join(' · ') || 'Closed';
        return '<tr' + (d[0] === today ? ' class="pf-today"' : '') + '><th>' + d[1] + (d[0] === today ? ' (today)' : '') +
          '</th><td>' + esc(txt) + '</td></tr>';
      }).join('') + '</tbody></table>' +
      (b.schedule.holidayNote && !b.schedule.tempClosed ? '<p class="pf-muted">' + esc(b.schedule.holidayNote) + '</p>' : '');
  }
  function tabHours() {
    var b = D.biz, s = b.schedule || defaultSchedule();
    return '<div class="pf-grid pf-grid-2"><div class="pf-card"><h3>Opening hours</h3>' +
      '<p>' + openBadge(b) + ' <span class="pf-muted">' + esc(nepalNow().label) + '</span></p>' +
      '<form data-form="hours" class="pf-form">' + DAYS.map(function (d) {
        var day = s[d[0]];
        return '<fieldset class="pf-day"><legend>' + d[1] + '</legend>' +
          '<label class="check-label"><input type="checkbox" name="closed-' + d[0] + '"' + (day.closed ? ' checked' : '') + '> Closed</label>' +
          '<div class="pf-form-2"><label class="pf-label">Open<input class="input" type="time" name="o1-' + d[0] + '" value="' + esc(day.periods[0][0]) + '"></label>' +
          '<label class="pf-label">Close<input class="input" type="time" name="c1-' + d[0] + '" value="' + esc(day.periods[0][1]) + '"></label></div>' +
          '<div class="pf-form-2"><label class="pf-label">Second shift open <span class="optional">(optional)</span><input class="input" type="time" name="o2-' + d[0] + '" value="' + esc(day.periods[1][0]) + '"></label>' +
          '<label class="pf-label">Second shift close<input class="input" type="time" name="c2-' + d[0] + '" value="' + esc(day.periods[1][1]) + '"></label></div></fieldset>';
      }).join('') +
      '<label class="check-label"><input type="checkbox" name="tempClosed"' + (s.tempClosed ? ' checked' : '') + '> Temporarily closed (holiday / emergency)</label>' +
      '<label class="pf-label">Holiday note<input class="input" name="holidayNote" maxlength="160" value="' + esc(s.holidayNote || '') + '" placeholder="e.g. Closed for Dashain, reopening Sunday"></label>' +
      '<button class="btn btn-solid btn-small" type="submit">Save hours</button></form></div>' +
      '<div class="pf-card"><h3>How customers see it</h3>' + hoursTableHtml(b) +
      '<p class="pf-muted">“Open now” is calculated in Nepal time (Asia/Kathmandu), including split shifts and overnight closing.</p></div></div>';
  }
  function scheduleSummary(s) {
    var open = DAYS.filter(function (d) { return !s[d[0]].closed && s[d[0]].periods[0][0]; });
    if (!open.length) return 'Temporarily closed';
    var first = s[open[0][0]].periods[0];
    var uniform = open.length === 7 && open.every(function (d) {
      return s[d[0]].periods[0][0] === first[0] && s[d[0]].periods[0][1] === first[1]; });
    return (uniform ? 'Daily ' : open.map(function (d) { return d[1].slice(0, 3); }).join(', ') + ' ') +
      fmtTime(first[0]) + ' – ' + fmtTime(first[1]);
  }

  /* ----- enquiries ----- */
  function tabEnquiries() {
    var b = D.biz;
    var all = seedDemoEnquiries(b).filter(function (e) { return e.businessId === b.id; });
    var q = D.enqQ.toLowerCase();
    var list = all.filter(function (e) {
      return (D.enqFilter === 'all' || e.status === D.enqFilter) &&
        (!q || [e.name, e.phone, e.type, e.message].join(' ').toLowerCase().indexOf(q) >= 0);
    });
    return '<div class="pf-note pf-note-warn"><strong>Demo inbox — browser-local only.</strong> Enquiries here are saved in this browser to show how the inbox will work. ' +
      'They are <strong>not transmitted</strong> to the business or any server yet. Real customer enquiries should use WhatsApp/call on the card.</div>' +
      '<div class="pf-toolbar"><input class="input" type="search" id="pfEnqSearch" placeholder="Search enquiries…" value="' + esc(D.enqQ) + '" aria-label="Search enquiries">' +
      '<select class="input" id="pfEnqFilter" aria-label="Filter enquiries">' +
      [['all', 'All'], ['new', 'New'], ['read', 'Read'], ['done', 'Done']].map(function (o) {
        return '<option value="' + o[0] + '"' + (D.enqFilter === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select></div><div id="pfEnqList">' +
      (list.length ? list.map(function (e) {
        return '<article class="pf-card pf-enq pf-enq-' + esc(e.status) + '"><div class="pf-toolbar"><strong>' + esc(e.name) + '</strong>' +
          '<span class="pf-badges">' + (e.demo ? badge('DEMO', 'pf-badge-demo') : '') + badge(e.type) +
          badge(e.status === 'new' ? 'New' : e.status === 'done' ? 'Done' : 'Read', e.status === 'new' ? 'pf-badge-featured' : '') + '</span></div>' +
          '<p>' + esc(e.message) + '</p><p class="pf-muted">' + esc(e.phone) + ' · prefers ' + esc(e.contactMethod === 'whatsapp' ? 'WhatsApp' : e.contactMethod) +
          ' · ' + esc(String(e.createdAt).slice(0, 10)) + '</p><div class="pf-btn-row">' +
          (e.status === 'new' ? '<button class="btn btn-small" type="button" data-act="enq-read" data-id="' + esc(e.id) + '">Mark read</button>' : '') +
          (e.status !== 'done' ? '<button class="btn btn-small" type="button" data-act="enq-done" data-id="' + esc(e.id) + '">Mark done</button>' : '') +
          '<button class="btn btn-small btn-danger" type="button" data-act="enq-del" data-id="' + esc(e.id) + '">Delete</button></div></article>';
      }).join('') : '<div class="pf-empty">No enquiries match.</div>') + '</div>';
  }

  /* ----- reviews ----- */
  function reviewHtml(r, admin) {
    return '<article class="pf-card pf-review' + (r.hidden ? ' pf-hidden-item' : '') + '">' +
      '<div class="pf-toolbar"><strong>' + esc(r.name || 'Customer') + '</strong><span class="pf-stars" aria-label="' +
      esc(r.rating) + ' out of 5 stars">' + stars(r.rating) + '</span></div>' +
      '<p class="pf-badges">' + (r.demo ? badge('DEMO review', 'pf-badge-demo') : '') +
      (r.hidden ? badge('Hidden', 'pf-badge-closed') : '') + (r.reported ? badge('Reported', 'pf-badge-closed') : '') +
      '<span class="pf-muted">' + esc(String(r.date || '').slice(0, 10)) + '</span></p>' +
      '<p>' + esc(r.text) + '</p>' +
      (r.response ? '<div class="pf-response"><strong>Business response:</strong> ' + esc(r.response) + '</div>' : '') +
      (admin ? '<form data-form="review-response" data-id="' + esc(r.id) + '" class="pf-inline-form">' +
        '<input class="input" name="response" maxlength="400" placeholder="Reply as the business…" value="' + esc(r.response || '') + '" aria-label="Business response">' +
        '<button class="btn btn-small" type="submit">Save reply</button></form>' +
        '<div class="pf-btn-row"><button class="btn btn-small" type="button" data-act="rev-hide" data-id="' + esc(r.id) + '">' + (r.hidden ? 'Unhide' : 'Hide') + '</button>' +
        '<button class="btn btn-small" type="button" data-act="rev-report" data-id="' + esc(r.id) + '">' + (r.reported ? 'Unreport' : 'Report') + '</button>' +
        '<button class="btn btn-small btn-danger" type="button" data-act="rev-del" data-id="' + esc(r.id) + '">Delete</button></div>'
        : '<div class="pf-btn-row"><button class="btn btn-small" type="button" data-pact="review-report" data-id="' + esc(r.id) + '">' +
          (r.reported ? 'Reported ✓' : 'Report review') + '</button></div>') +
      '</article>';
  }
  function mutateReview(id, fn) {
    var b = D.biz, overlay = overlayReviews(b.id);
    var inOverlay = overlay.some(function (r) { return r.id === id; });
    var list = effectiveReviews(b).map(clone);
    var target = list.find(function (r) { return r.id === id; });
    if (!target) return;
    var result = fn(target);
    if (inOverlay) { saveOverlayReview(b.id, result === 'delete' ? null : target); if (result === 'delete') {
      var all = {}; try { all = JSON.parse(lsGet('cardsathi_public_reviews_v1') || '{}'); } catch (e) {}
      all[b.id] = arr(all[b.id]).filter(function (r) { return r.id !== id; });
      lsSet('cardsathi_public_reviews_v1', JSON.stringify(all)); } renderPanel(); return; }
    b.reviews = result === 'delete' ? list.filter(function (r) { return r.id !== id; }) : list;
    if (persist({ message: 'Review updated ✓' })) renderPanel();
  }
  function tabReviews() {
    var b = D.biz, reviews = effectiveReviews(b);
    var visible = reviews.filter(function (r) { return !r.hidden; });
    var avg = visible.length ? (visible.reduce(function (a, r) { return a + num(r.rating); }, 0) / visible.length) : 0;
    var allDemo = visible.length && visible.every(function (r) { return r.demo; });
    return '<div class="pf-grid pf-grid-side"><div class="pf-card"><h3>Add a review (local)</h3>' +
      '<p class="pf-muted">Reviews are stored on this device for now — no central review server yet. Demo reviews are always labelled.</p>' +
      '<form data-form="review-add" class="pf-form">' +
      '<label class="pf-label">Your name *<input class="input" name="name" required maxlength="60"></label>' +
      '<label class="pf-label">Rating<select class="input" name="rating">' +
      [5, 4, 3, 2, 1].map(function (n) { return '<option value="' + n + '">' + stars(n) + ' (' + n + ')</option>'; }).join('') + '</select></label>' +
      '<label class="pf-label">Review *<textarea class="input" name="text" required rows="3" maxlength="600"></textarea></label>' +
      '<button class="btn btn-solid btn-small" type="submit">Add review</button></form></div>' +
      '<div><div class="pf-card"><h3>Reviews ' + (visible.length ? '· ' + avg.toFixed(1) + ' ★ (' + visible.length + ')' + (allDemo ? ' ' + badge('demo average', 'pf-badge-demo') : '') : '') + '</h3>' +
      '<p class="pf-muted">Moderate below: reply, hide, report or delete. Hidden reviews never show on the public card.</p></div>' +
      (reviews.length ? reviews.map(function (r) { return reviewHtml(r, true); }).join('') : '<div class="pf-empty">No reviews yet.</div>') +
      '</div></div>';
  }

  /* ----- offers ----- */
  function offerHtml(o, b, admin) {
    var st = offerState(o);
    return '<article class="pf-item pf-offer-' + st + '">' +
      (b.visibility.photos !== false && safeImg(o.photo) ? '<img class="pf-item-img" loading="lazy" src="' + esc(safeImg(o.photo)) + '" alt="">' : '') +
      '<div class="pf-item-body"><h4>' + esc(o.title) + '</h4>' +
      (o.desc ? '<p class="pf-muted">' + esc(o.desc) + '</p>' : '') +
      '<p class="pf-badges">' + (o.discount ? badge(String(o.discount), 'pf-badge-off') : '') +
      badge(st === 'active' ? 'Active' : st === 'expired' ? 'Expired' : 'Starts ' + (o.start || 'soon'),
        st === 'active' ? 'pf-badge-open' : 'pf-badge-closed') +
      (o.derived ? badge('From card offer') : '') + '</p>' +
      ((o.start || o.end) ? '<p class="pf-muted">' + esc(o.start || '') + (o.end ? ' → ' + esc(o.end) : '') + '</p>' : '') +
      (o.terms ? '<p class="pf-muted">Terms: ' + esc(o.terms) + '</p>' : '') +
      (admin ? '<div class="pf-btn-row"><button class="btn btn-small" type="button" data-act="offer-edit" data-id="' + esc(o.id) + '">Edit</button>' +
        '<button class="btn btn-small btn-danger" type="button" data-act="offer-del" data-id="' + esc(o.id) + '">Delete</button></div>' : '') +
      '</div></article>';
  }
  function tabOffers() {
    var b = D.biz, o = D.editOffer || {};
    return '<div class="pf-grid pf-grid-side"><div class="pf-card"><h3>' + (o.id ? 'Edit offer' : 'Add offer') + '</h3>' +
      '<form data-form="offer" class="pf-form">' +
      '<label class="pf-label">Offer title *<input class="input" name="title" required maxlength="100" value="' + esc(o.title || '') + '" placeholder="10% off first coffee"></label>' +
      '<label class="pf-label">Description<textarea class="input" name="desc" rows="2" maxlength="300">' + esc(o.desc || '') + '</textarea></label>' +
      '<label class="pf-label">Discount label<input class="input" name="discount" maxlength="30" value="' + esc(o.discount || '') + '" placeholder="10% OFF"></label>' +
      '<div class="pf-form-2"><label class="pf-label">Start date<input class="input" type="date" name="start" value="' + esc(o.start || '') + '"></label>' +
      '<label class="pf-label">End date<input class="input" type="date" name="end" value="' + esc(o.end || '') + '"></label></div>' +
      '<label class="pf-label">Terms<input class="input" name="terms" maxlength="200" value="' + esc(o.terms || '') + '" placeholder="One per customer"></label>' +
      '<label class="pf-label">Photo<input class="input" type="file" accept="image/*" data-photo="offer"></label>' +
      '<div id="pfPhotoPreview-offer">' + ((D.pendingPhoto.offer || o.photo) ? '<img class="pf-thumb" src="' + esc(safeImg(D.pendingPhoto.offer || o.photo)) + '" alt="Offer photo preview">' : '') + '</div>' +
      '<div class="pf-btn-row"><button class="btn btn-solid btn-small" type="submit">' + (o.id ? 'Save offer' : 'Add offer') + '</button>' +
      (o.id ? '<button class="btn btn-small" type="button" data-act="offer-cancel">Cancel edit</button>' : '') + '</div></form></div>' +
      '<div class="pf-card"><h3>Your offers</h3><p class="pf-muted">Expired offers are marked automatically and greyed out on your public card.</p>' +
      (effectiveOffers(b).length ? '<div class="pf-items">' + effectiveOffers(b).map(function (x) { return offerHtml(x, b, true); }).join('') + '</div>'
        : '<div class="pf-empty">No offers yet.</div>') + '</div></div>';
  }

  /* ----- canvas helpers ----- */
  function qrImageUrl(link, size, fg, bg, format) {
    /* ecc=L: fewest modules, easiest scan; no logo overlays these QRs. */
    return 'https://api.qrserver.com/v1/create-qr-code/?size=' + size + 'x' + size + '&margin=12&ecc=L' +
      '&color=' + hex(fg, '#0a382c').slice(1) + '&bgcolor=' + hex(bg, '#ffffff').slice(1) +
      (format ? '&format=' + format : '') + '&data=' + encodeURIComponent(link);
  }
  function loadImg(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = function () { resolve(img); }; img.onerror = reject; img.src = src;
    });
  }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2); ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function wrapLines(ctx, text, maxW, maxLines) {
    var words = String(text || '').split(/\s+/).filter(Boolean), lines = [], line = '';
    words.forEach(function (w) {
      var test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    });
    if (line) lines.push(line);
    return lines.slice(0, maxLines || 3);
  }
  function drawCentered(ctx, text, cx, y, maxW, lineH, maxLines) {
    wrapLines(ctx, text, maxW, maxLines).forEach(function (l, i) { ctx.fillText(l, cx, y + i * lineH); });
    return y + Math.min(maxLines || 3, wrapLines(ctx, text, maxW, maxLines).length) * lineH;
  }
  /* Generic branded canvas: business name/logo/colours + QR. Layouts:
     poster (tall), table, counter, card (landscape), social (square/portrait/landscape) */
  function drawBranded(b, w, h, opts) {
    opts = opts || {};
    var link = opts.link || cardLink(b);
    var bg = hex(opts.bg || (b.editor && b.editor.bg), '#fffdf8');
    var dark = bg.toLowerCase() === '#fffdf8' || bg.toLowerCase() === '#ffffff' ? '#0a382c' : bg;
    var accent = hex(b.accent, '#e8a33d');
    var canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    var ctx = canvas.getContext('2d');
    var qrPromise = loadImg(qrImageUrl(link, 900, opts.fg || '#0a382c', opts.bgQr || '#ffffff')).catch(function () { return null; });
    var logoPromise = safeImg(b.photo) ? loadImg(safeImg(b.photo)).catch(function () { return null; }) : Promise.resolve(null);
    return Promise.all([qrPromise, logoPromise]).then(function (imgs) {
      var qr = imgs[0], logo = imgs[1];
      ctx.fillStyle = opts.darkBg ? dark : '#fffdf8'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = accent; ctx.fillRect(0, 0, w, Math.max(10, h * 0.014));
      ctx.fillRect(0, h - Math.max(10, h * 0.014), w, Math.max(10, h * 0.014));
      var ink = opts.darkBg ? '#f5efe2' : '#1a211c', sub = opts.darkBg ? '#cfe0d4' : '#5f6b63';
      var landscape = w > h * 1.15, cx = landscape ? w * 0.30 : w / 2;
      var scale = Math.min(w, h);
      var y = h * (landscape ? 0.16 : 0.09);
      /* logo / initials */
      var logoSize = scale * (landscape ? 0.20 : 0.15);
      ctx.save(); rr(ctx, cx - logoSize / 2, y, logoSize, logoSize, logoSize * 0.24); ctx.clip();
      if (logo) ctx.drawImage(logo, cx - logoSize / 2, y, logoSize, logoSize);
      else { ctx.fillStyle = dark; ctx.fillRect(cx - logoSize / 2, y, logoSize, logoSize);
        ctx.fillStyle = accent; ctx.font = '700 ' + logoSize * 0.44 + 'px Georgia,serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(initials(b.name), cx, y + logoSize / 2 + 2); }
      ctx.restore(); y += logoSize + scale * 0.045;
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = ink; ctx.font = '700 ' + scale * (landscape ? 0.075 : 0.062) + 'px Georgia,serif';
      y = drawCentered(ctx, b.name, cx, y + scale * 0.05, landscape ? w * 0.54 : w * 0.84, scale * 0.075, 2);
      ctx.fillStyle = sub; ctx.font = '600 ' + scale * 0.032 + 'px system-ui,sans-serif';
      var subLine = [b.tagline || b.category, b.city].filter(Boolean).join(' · ');
      if (subLine) y = drawCentered(ctx, subLine, cx, y + scale * 0.01, landscape ? w * 0.54 : w * 0.84, scale * 0.042, 2);
      if (opts.extra) { ctx.fillStyle = accent; ctx.font = '800 ' + scale * 0.036 + 'px system-ui,sans-serif';
        y = drawCentered(ctx, opts.extra, cx, y + scale * 0.02, landscape ? w * 0.54 : w * 0.84, scale * 0.045, 2); }
      /* contact lines (respect visibility) */
      var contacts = [];
      if (b.visibility.phone !== false && b.phone) contacts.push(S.formatPhoneNP ? S.formatPhoneNP(b.phone) : b.phone);
      if (b.visibility.email !== false && b.email) contacts.push(b.email);
      if (b.address) contacts.push([b.address, b.city].filter(Boolean).join(', '));
      ctx.fillStyle = sub; ctx.font = '500 ' + scale * 0.028 + 'px system-ui,sans-serif';
      contacts.slice(0, landscape ? 3 : 2).forEach(function (line) {
        y = drawCentered(ctx, line, cx, y + scale * 0.012, landscape ? w * 0.54 : w * 0.84, scale * 0.036, 1);
      });
      /* QR block */
      var qrSize = landscape ? h * 0.62 : Math.min(w * 0.62, h * 0.40);
      var qrX = landscape ? w * 0.63 : (w - qrSize) / 2;
      var qrY = landscape ? (h - qrSize) / 2 - h * 0.03 : Math.max(y + scale * 0.03, h - qrSize - h * 0.13);
      ctx.fillStyle = '#ffffff'; rr(ctx, qrX - 14, qrY - 14, qrSize + 28, qrSize + 28, 24); ctx.fill();
      ctx.strokeStyle = accent; ctx.lineWidth = 4; rr(ctx, qrX - 14, qrY - 14, qrSize + 28, qrSize + 28, 24); ctx.stroke();
      if (qr) ctx.drawImage(qr, qrX, qrY, qrSize, qrSize);
      else { ctx.fillStyle = '#b3261e'; ctx.font = '700 ' + scale * 0.03 + 'px system-ui,sans-serif';
        ctx.fillText('QR needs internet to generate', qrX + qrSize / 2, qrY + qrSize / 2); }
      ctx.fillStyle = ink; ctx.font = '800 ' + scale * 0.034 + 'px system-ui,sans-serif';
      drawCentered(ctx, opts.instruction || 'Scan to view our digital card',
        landscape ? qrX + qrSize / 2 : w / 2, qrY + qrSize + scale * 0.065, landscape ? w * 0.34 : w * 0.86, scale * 0.042, 2);
      ctx.fillStyle = sub; ctx.font = '700 ' + scale * 0.024 + 'px system-ui,sans-serif';
      ctx.fillText('ONE QR. YOUR ENTIRE BUSINESS. · Card Sathi', w / 2, h - scale * 0.035);
      return canvas;
    });
  }
  function downloadCanvas(canvas, name) {
    canvas.toBlob(function (blob) {
      if (blob) { downloadBlob(blob, name); toast('Downloaded ✓ Test-scan before printing.'); }
      else toast('Download failed — try again.');
    }, 'image/png');
  }
  function brandedDownload(w, h, opts, filename) {
    toast('Preparing image…');
    drawBranded(D.biz, w, h, opts).then(function (c) { downloadCanvas(c, filename); })
      .catch(function () { toast('Could not generate — check your internet (QR image) and try again.'); });
  }

  /* ----- QR studio ----- */
  function qrDestLink() { return linkFor(D.biz, D.qr.dest); }
  function tabQr() {
    var b = D.biz, link = qrDestLink(), warn = linkWarning(link);
    return '<div class="pf-grid pf-grid-2"><div class="pf-card"><h3>QR Studio</h3>' +
      '<p class="pf-muted">Every QR opens your virtual card / menu / catalogue page — never a contact form.</p>' +
      '<form class="pf-form" data-form="qr-settings">' +
      '<label class="pf-label">QR destination<select class="input" id="pfQrDest">' +
      [['profile', 'Profile (virtual visiting card)'], ['menu', 'Menu only'], ['catalogue', 'Catalogue only']].map(function (o) {
        return '<option value="' + o[0] + '"' + (D.qr.dest === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
      '<div class="pf-form-2"><label class="pf-label">QR colour<input class="input pf-color" type="color" id="pfQrFg" value="' + esc(hex(D.qr.fg)) + '"></label>' +
      '<label class="pf-label">Background<input class="input pf-color" type="color" id="pfQrBg" value="' + esc(hex(D.qr.bg, '#ffffff')) + '"></label></div>' +
      '<label class="pf-label">Scan instruction text<input class="input" id="pfQrText" maxlength="80" value="' + esc(D.qr.text) + '"></label></form>' +
      '<p class="pf-linkbox" id="pfQrLink">' + esc(link) + '</p>' +
      (warn ? '<div class="pf-note pf-note-warn">⚠️ ' + esc(warn) + '</div>' : '') +
      '<div class="pf-btn-row"><button class="btn btn-solid btn-small" type="button" data-act="qr-png">Download QR PNG</button>' +
      '<button class="btn btn-small" type="button" data-act="qr-svg">Download QR SVG</button>' +
      '<button class="btn btn-small" type="button" data-act="copy" data-copy="' + esc(link) + '" id="pfQrCopy">Copy link</button></div>' +
      '<h3>Print-ready designs</h3><div class="pf-btn-row">' +
      '<button class="btn btn-small" type="button" data-act="qr-canvas" data-kind="poster">A4 poster (1240×1754)</button>' +
      '<button class="btn btn-small" type="button" data-act="qr-canvas" data-kind="table">Table display</button>' +
      '<button class="btn btn-small" type="button" data-act="qr-canvas" data-kind="counter">Counter stand</button>' +
      '<button class="btn btn-small" type="button" data-act="qr-canvas" data-kind="visiting">Visiting card</button>' +
      '<button class="btn btn-small" type="button" data-act="qr-preview">Preview poster</button></div>' +
      '<div id="pfQrCanvasPreview"></div></div>' +
      '<div class="pf-card"><h3>📲 NFC card &amp; counter stand</h3>' +
      '<p class="pf-muted">Tap. Scan. Follow. Write your card link to any blank NFC card/sticker — customers tap their phone and this same card page opens with Instagram, WhatsApp, Facebook and Google Review in one place. No app needed; phones without NFC scan the QR instead.</p>' +
      '<p class="pf-linkbox">' + esc(cardLink(b)) + '</p>' +
      '<div class="pf-btn-row"><button class="btn btn-solid btn-small" type="button" data-act="copy" data-copy="' + esc(cardLink(b)) + '">Copy NFC link</button>' +
      '<button class="btn btn-small" type="button" data-act="qr-canvas" data-kind="counterstand">Download counter stand (TAP · SCAN · FOLLOW)</button></div>' +
      '<ol class="pf-muted"><li>Buy a blank NFC card/sticker (NTAG213/215).</li><li>Install a free NFC writer app (e.g. NFC Tools).</li><li>Write → Add a record → URL → paste the NFC link above → Write, hold phone on card.</li><li>Test: tap the card with another phone — your card page must open. Then lock the tag in the app so nobody overwrites it.</li></ol>' +
      (b.googleReview ? '<p class="pf-muted">⭐ Google Review button is live on your card.</p>' : '<p class="pf-muted">⭐ Add your Google Review link in registration/edit to show a review button on your card.</p>') +
      '</div>' +
      '<div class="pf-card"><h3>Preview</h3><div class="pf-qr-preview" id="pfQrPreview"></div>' +
      '<p class="pf-muted">No logo is overlaid on the QR itself (that weakens scanning); your logo still prints above the QR on posters. Always test-scan the printed QR with a phone camera before bulk printing. Dark QR on light background scans best.</p></div></div>';
  }
  function updateQrPreview() {
    var host = $('pfQrPreview'); if (!host) return;
    var b = D.biz, link = qrDestLink();
    host.innerHTML = '<div class="pf-qr-frame" style="background:' + esc(hex(D.qr.bg, '#ffffff')) + '">' +
      '<img alt="QR code preview for ' + esc(b.name) + '" src="' + esc(qrImageUrl(link, 560, D.qr.fg, D.qr.bg)) + '"></div>' +
      '<p class="pf-qr-instruction">' + esc(D.qr.text) + '</p><p class="pf-muted">' + esc(b.name) + '</p>';
    var linkEl = $('pfQrLink'); if (linkEl) linkEl.textContent = link;
    var copyBtn = $('pfQrCopy'); if (copyBtn) copyBtn.dataset.copy = link;
  }

  /* ----- editor ----- */
  function editorPreviewHtml(b, ed) {
    var align = ed.align === 'center' ? 'center' : 'left';
    var fontPx = { s: 14, m: 16, l: 19 }[ed.fontSize] || 16;
    var btnRadius = { pill: '999px', rounded: '14px', square: '4px' }[ed.buttonStyle] || '999px';
    var border = ed.borderStyle === 'thin' ? '1.5px solid ' + hex(b.accent, '#e8a33d')
      : ed.borderStyle === 'bold' ? '4px solid ' + hex(b.accent, '#e8a33d') : '1px solid var(--line)';
    var btnStyle = 'border-radius:' + btnRadius + ';background:#0e4d3c;color:#fff;';
    var sections = Object.keys(ed.sections).filter(function (k) { return ed.sections[k]; });
    if (!D.flipped) return '<div class="pf-editor-card" style="background:' + esc(hex(ed.bg, '#fffdf8')) +
      ';text-align:' + align + ';font-size:' + fontPx + 'px;border:' + border + '">' +
      (safeImg(b.photo) ? '<img class="pf-thumb" src="' + esc(safeImg(b.photo)) + '" alt="">' : '<div class="pf-item-ph pf-editor-ph">' + esc(initials(b.name)) + '</div>') +
      '<h3>' + esc(b.name) + '</h3><p class="pf-muted">' + esc(b.tagline || b.category || '') + '</p>' +
      '<p>' + openBadge(b) + '</p><div class="pf-btn-row" style="justify-content:' + (align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start') + '">' +
      '<span class="pf-editor-btn" style="' + btnStyle + '">Call</span><span class="pf-editor-btn" style="' + btnStyle + '">WhatsApp</span>' +
      '<span class="pf-editor-btn" style="' + btnStyle + '">' + esc(industryFor(b.category).primaryCta) + '</span></div>' +
      '<p class="pf-muted">Visible sections: ' + esc(sections.join(', ') || 'none') + ' · ' + esc(ed.displayMode) + ' mode</p></div>';
    return '<div class="pf-editor-card" style="background:' + esc(hex(ed.bg, '#fffdf8')) + ';text-align:' + align +
      ';font-size:' + fontPx + 'px;border:' + border + '"><h3>Back of card</h3>' +
      '<p>' + arr(b.services).map(function (s) { return badge(s); }).join(' ') + '</p>' +
      '<p class="pf-muted">' + esc(b.hours || '') + '</p>' +
      '<img class="pf-qr-img pf-qr-small" alt="QR code" src="' + esc(qrImageUrl(cardLink(b), 360, '#0a382c', '#ffffff')) + '">' +
      '<p class="pf-muted">On your public profile, customers tap the real card to flip it front ↔ back.</p></div>';
  }
  function tabEditor() {
    if (!D.editorDraft) { D.editorDraft = clone(D.biz.editor); D.undo = []; D.redo = []; }
    var ed = D.editorDraft;
    function sel(name, label, options, val) {
      return '<label class="pf-label">' + label + '<select class="input" data-editor="' + name + '">' +
        options.map(function (o) { return '<option value="' + o[0] + '"' + (val === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>';
    }
    return '<div class="pf-grid pf-grid-2"><div class="pf-card"><h3>Card editor</h3><form class="pf-form" data-form="editor">' +
      sel('fontSize', 'Font size', [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']], ed.fontSize) +
      '<div class="pf-form-2">' + sel('align', 'Alignment', [['left', 'Left'], ['center', 'Center']], ed.align) +
      '<label class="pf-label">Background colour<input class="input pf-color" type="color" data-editor="bg" value="' + esc(hex(ed.bg, '#fffdf8')) + '"></label></div>' +
      '<div class="pf-form-2">' + sel('buttonStyle', 'Button style', [['pill', 'Pill'], ['rounded', 'Rounded'], ['square', 'Square']], ed.buttonStyle) +
      sel('borderStyle', 'Border style', [['none', 'None'], ['thin', 'Thin accent'], ['bold', 'Bold accent']], ed.borderStyle) + '</div>' +
      sel('displayMode', 'Display mode', [['full', 'Full profile'], ['compact', 'Compact summary first']], ed.displayMode) +
      '<fieldset class="pf-day"><legend>Show sections on public card</legend>' +
      Object.keys(ed.sections).map(function (k) {
        return '<label class="check-label"><input type="checkbox" data-editor-section="' + k + '"' + (ed.sections[k] ? ' checked' : '') + '> ' +
          k[0].toUpperCase() + k.slice(1) + '</label>';
      }).join('') + '</fieldset>' +
      '<div class="pf-btn-row"><button class="btn btn-solid btn-small" type="submit">Save design</button>' +
      '<button class="btn btn-small" type="button" data-act="editor-undo"' + (D.undo.length ? '' : ' disabled') + '>↩ Undo</button>' +
      '<button class="btn btn-small" type="button" data-act="editor-redo"' + (D.redo.length ? '' : ' disabled') + '>↪ Redo</button>' +
      '<button class="btn btn-small" type="button" data-act="editor-reset">Reset</button></div>' +
      '<p class="pf-muted" id="pfEditorStatus">Preview updates live. Press Save design to publish changes to your card link.</p></form></div>' +
      '<div class="pf-card"><div class="pf-toolbar"><h3>Preview</h3><div class="pf-seg" role="group" aria-label="Preview width">' +
      '<button type="button" class="' + (D.previewWidth === 'mobile' ? 'active' : '') + '" data-act="preview-width" data-w="mobile">Mobile</button>' +
      '<button type="button" class="' + (D.previewWidth === 'desktop' ? 'active' : '') + '" data-act="preview-width" data-w="desktop">Desktop</button></div></div>' +
      '<div id="pfEditorPreview" class="pf-editor-wrap pf-preview-' + D.previewWidth + '"></div>' +
      '<div class="pf-btn-row"><button class="btn btn-small" type="button" data-act="editor-flip">Flip card (front/back)</button></div></div></div>';
  }
  function updateEditorPreview() {
    var host = $('pfEditorPreview');
    if (host && D.editorDraft) host.innerHTML = editorPreviewHtml(D.biz, D.editorDraft);
  }
  function editorPushUndo() { D.undo.push(clone(D.editorDraft)); if (D.undo.length > 40) D.undo.shift(); D.redo = []; }

  /* ----- identity kit / referral / settings ----- */
  var KIT = [
    ['digital', 'Digital card', 1050, 600, {}], ['poster', 'QR poster (A4)', 1240, 1754, {}],
    ['visiting', 'Printable visiting card', 1050, 600, { instruction: 'Scan for our digital card' }],
    ['instagram', 'Instagram post', 1080, 1350, { darkBg: true }], ['facebook', 'Facebook cover/post', 1200, 630, {}],
    ['whatsapp', 'WhatsApp share image', 1080, 1080, { darkBg: true }]
  ];
  function tabKit() {
    return '<div class="pf-card"><h3>Identity Kit</h3><p class="pf-muted">Branded downloads with your name, logo, colours and QR — generated on this device.</p>' +
      '<div class="pf-btn-row"><button class="btn btn-solid btn-small" type="button" data-act="kit-vcf">Download contact (.vcf)</button>' +
      '<button class="btn btn-small" type="button" data-act="copy" data-copy="' + esc(cardLink(D.biz)) + '">Copy profile link</button></div>' +
      '<div class="pf-kit-grid" id="pfKitGrid">' + KIT.map(function (k) {
        return '<figure class="pf-kit-item"><div class="pf-kit-thumb" id="pfKit-' + k[0] + '">Generating…</div>' +
          '<figcaption><strong>' + k[1] + '</strong><span>' + k[2] + '×' + k[3] + ' PNG</span>' +
          '<button class="btn btn-small" type="button" data-act="kit-download" data-kind="' + k[0] + '">Download</button></figcaption></figure>';
      }).join('') + '</div></div>';
  }
  function renderKitPreviews() {
    KIT.forEach(function (k) {
      drawBranded(D.biz, k[2], k[3], k[4]).then(function (canvas) {
        var host = $('pfKit-' + k[0]); if (!host) return;
        canvas.className = 'pf-kit-canvas'; canvas.setAttribute('aria-label', k[1] + ' preview');
        host.innerHTML = ''; host.appendChild(canvas);
      }).catch(function () { var host = $('pfKit-' + k[0]); if (host) host.textContent = 'Preview needs internet for the QR image.'; });
    });
  }
  function tabReferral() {
    var b = D.biz, code = referralCode(b);
    var base = location.href.split('#')[0].split('?')[0];
    var link = base + '?ref=' + encodeURIComponent(code) + '#create';
    var demoCount = 1 + (code.split('').reduce(function (a, c) { return a + c.charCodeAt(0); }, 0) % 4);
    return '<div class="pf-grid pf-grid-2"><div class="pf-card"><h3>Referral</h3>' +
      '<p class="pf-muted">Invite other businesses to Card Sathi with your code.</p>' +
      '<p class="pf-big-code">' + esc(code) + '</p><p class="pf-linkbox">' + esc(link) + '</p>' +
      '<div class="pf-btn-row"><button class="btn btn-solid btn-small" type="button" data-act="copy" data-copy="' + esc(code) + '">Copy code</button>' +
      '<button class="btn btn-small" type="button" data-act="copy" data-copy="' + esc(link) + '">Copy referral link</button></div>' +
      '<h3>Demo progress</h3><div class="pf-bar" role="progressbar" aria-valuenow="' + demoCount + '" aria-valuemin="0" aria-valuemax="5"><span style="width:' + (demoCount / 5 * 100) + '%"></span></div>' +
      '<p class="pf-muted"><strong>Demo only:</strong> ' + demoCount + ' of 5 sample referrals shown to preview the feature. Real referral tracking and premium unlocks arrive with the shared backend — nothing is counted or unlocked yet.</p></div>' +
      '<div class="pf-card"><h3>Promo images</h3><p class="pf-muted">Share-ready images with your referral code and QR.</p>' +
      '<div class="pf-btn-row">' +
      '<button class="btn btn-small" type="button" data-act="promo" data-w="1080" data-h="1350">Instagram 1080×1350</button>' +
      '<button class="btn btn-small" type="button" data-act="promo" data-w="1080" data-h="1080">WhatsApp 1080×1080</button>' +
      '<button class="btn btn-small" type="button" data-act="promo" data-w="1200" data-h="630">Facebook 1200×630</button></div></div></div>';
  }
  function tabSettings() {
    var b = D.biz, link = cardLink(b), warn = linkWarning(link), v = b.visibility;
    function toggle(key, label, note) {
      return '<label class="check-label pf-setting"><input type="checkbox" data-visibility="' + key + '"' + (v[key] !== false ? ' checked' : '') +
        '> <span><strong>' + label + '</strong>' + (note ? '<small>' + note + '</small>' : '') + '</span></label>';
    }
    return '<div class="pf-grid pf-grid-2"><div class="pf-card"><h3>Visibility</h3>' +
      '<p class="pf-muted">Controls the extra profile sections. The main card actions are part of your published card — re-register to change core contact details.</p>' +
      toggle('phone', 'Show phone', 'In profile contact strip') + toggle('whatsapp', 'Show WhatsApp', 'Enquiry buttons on items') +
      toggle('email', 'Show email', '') + toggle('paymentQr', 'Show payment QR', 'Only with your consent — anyone with the link can scan it') +
      toggle('photos', 'Show photos', 'Gallery and item photos') +
      '<div class="pf-note pf-note-warn"><strong>Payment QR consent:</strong> if enabled and uploaded, your ' + esc(b.paymentLabel || 'payment') +
      ' QR is public on your card so customers can pay you. Only ever upload your business payment QR, never personal banking documents.</div></div>' +
      '<div class="pf-card"><h3>Data &amp; sharing</h3>' +
      '<p class="pf-linkbox">' + esc(link) + '</p>' +
      (warn ? '<div class="pf-note pf-note-warn">⚠️ ' + esc(warn) + '</div>' : '<p class="pf-muted">Share-link size looks healthy for QR scanning.</p>') +
      '<div class="pf-btn-row"><button class="btn btn-small" type="button" data-act="export">Export data (JSON)</button>' +
      '<label class="btn btn-small pf-file-btn">Import JSON<input type="file" accept="application/json,.json" id="pfImportFile" hidden></label></div>' +
      '<p class="pf-muted"><strong>Duplicate / edit note:</strong> registering again with the same business name or phone updates your existing card instead of creating a duplicate. Dashboard edits save to the selected business; editing the Demo Business creates your own local copy.</p>' +
      '<h3>Danger zone</h3><p class="pf-muted">Reset removes Card Sathi records, enquiries and platform data from this browser only. Export first if you need a backup.</p>' +
      '<button class="btn btn-small btn-danger" type="button" data-act="reset-data">Reset local data</button></div></div>';
  }

  /* ----- dashboard events ----- */
  function cropPhoto(file, done) {
    if (!file) return;
    if (!/^image\//.test(file.type)) return toast('Please choose an image file.');
    if (file.size > 8 * 1024 * 1024) return toast('Photo is over 8 MB — please choose a smaller one.');
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var side = Math.min(img.naturalWidth, img.naturalHeight);
      var out = Math.min(600, side);
      var canvas = document.createElement('canvas'); canvas.width = out; canvas.height = out;
      canvas.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, out, out);
      URL.revokeObjectURL(url);
      done(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast('That image could not be read.'); };
    img.src = url;
  }
  function formData(form) {
    var out = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name) return;
      out[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    });
    return out;
  }
  function materializeProducts() {
    if (!D.biz.products.length) D.biz.products = derivedProducts(D.biz).map(function (p) { delete p.derived; p.id = uid('p'); return p; });
  }
  function materializeMenu() {
    if (!D.biz.menuItems.length) D.biz.menuItems = effectiveMenu(D.biz).map(function (m) { delete m.derived; m.id = uid('m'); return m; });
  }
  function materializeOffers() {
    if (!D.biz.offersList.length) D.biz.offersList = effectiveOffers(D.biz).map(function (o) { delete o.derived; o.id = uid('o'); return o; });
  }
  function onDashboardClick(e) {
    var btn = e.target.closest('[data-act]'); if (!btn) return;
    var act = btn.dataset.act, id = btn.dataset.id, b = D.biz;
    if (act === 'tab') { D.tab = btn.dataset.tab; renderPanel(); return; }
    if (act === 'copy') return copyText(btn.dataset.copy || '', btn);
    if (act === 'display-mode') { b.editor.displayMode = btn.dataset.mode; if (persist({ message: 'Display mode saved ✓' })) renderPanel(); return; }
    if (act === 'cat-view') { D.catView = btn.dataset.view; renderPanel(); return; }
    if (act === 'prod-import') { materializeProducts(); if (persist({ message: 'Services imported into catalogue ✓' })) renderPanel(); return; }
    if (act === 'prod-edit') { materializeProducts(); D.editProduct = clone(b.products.find(function (p) { return p.id === id; }) || effectiveProducts(b).find(function (p) { return p.id === id; })); D.pendingPhoto.product = ''; renderPanel(); return; }
    if (act === 'prod-cancel') { D.editProduct = null; D.pendingPhoto.product = ''; renderPanel(); return; }
    if (act === 'prod-del') {
      if (!window.confirm('Delete this product?')) return;
      materializeProducts(); b.products = b.products.filter(function (p) { return p.id !== id; });
      if (persist({ message: 'Product deleted' })) renderPanel(); return;
    }
    if (act === 'prod-up' || act === 'prod-down') {
      materializeProducts();
      var idx = b.products.findIndex(function (p) { return p.id === id; });
      var swap = act === 'prod-up' ? idx - 1 : idx + 1;
      if (idx < 0 || swap < 0 || swap >= b.products.length) return;
      var tmp = b.products[idx]; b.products[idx] = b.products[swap]; b.products[swap] = tmp;
      b.products.forEach(function (p, i) { p.order = i; });
      if (persist({ quiet: true })) { toast('Order updated ✓'); renderPanel(); } return;
    }
    if (act === 'menu-edit') { materializeMenu(); D.editMenu = clone(b.menuItems.find(function (m) { return m.id === id; })); D.pendingPhoto.menu = ''; renderPanel(); return; }
    if (act === 'menu-cancel') { D.editMenu = null; D.pendingPhoto.menu = ''; renderPanel(); return; }
    if (act === 'menu-del') {
      if (!window.confirm('Delete this menu item?')) return;
      materializeMenu(); b.menuItems = b.menuItems.filter(function (m) { return m.id !== id; });
      if (persist({ message: 'Menu item deleted' })) renderPanel(); return;
    }
    if (act === 'offer-edit') { materializeOffers(); D.editOffer = clone(b.offersList.find(function (o) { return o.id === id; })); D.pendingPhoto.offer = ''; renderPanel(); return; }
    if (act === 'offer-cancel') { D.editOffer = null; D.pendingPhoto.offer = ''; renderPanel(); return; }
    if (act === 'offer-del') {
      if (!window.confirm('Delete this offer?')) return;
      materializeOffers(); b.offersList = b.offersList.filter(function (o) { return o.id !== id; });
      if (persist({ message: 'Offer deleted' })) renderPanel(); return;
    }
    if (act === 'enq-read') { updateEnquiry(id, { status: 'read', read: true }); renderPanel(); return; }
    if (act === 'enq-done') { updateEnquiry(id, { status: 'done', read: true, done: true }); renderPanel(); return; }
    if (act === 'enq-del') { if (window.confirm('Delete this enquiry?')) { deleteEnquiry(id); renderPanel(); } return; }
    if (act === 'rev-hide') return mutateReview(id, function (r) { r.hidden = !r.hidden; });
    if (act === 'rev-report') return mutateReview(id, function (r) { r.reported = !r.reported; });
    if (act === 'rev-del') { if (window.confirm('Delete this review?')) mutateReview(id, function () { return 'delete'; }); return; }
    if (act === 'qr-png') {
      toast('Preparing QR PNG…');
      loadImg(qrImageUrl(qrDestLink(), 900, D.qr.fg, D.qr.bg)).then(function (qr) {
        var c = document.createElement('canvas'); c.width = 1000; c.height = 1000;
        var ctx = c.getContext('2d'); ctx.fillStyle = hex(D.qr.bg, '#ffffff'); ctx.fillRect(0, 0, 1000, 1000);
        ctx.drawImage(qr, 50, 50, 900, 900);
        var finish = function () { downloadCanvas(c, slug(b) + '-qr.png'); };
        if (safeImg(b.photo)) loadImg(safeImg(b.photo)).then(function (logo) {
          ctx.fillStyle = '#fff'; rr(ctx, 415, 415, 170, 170, 24); ctx.fill();
          ctx.save(); rr(ctx, 430, 430, 140, 140, 18); ctx.clip(); ctx.drawImage(logo, 430, 430, 140, 140); ctx.restore(); finish();
        }).catch(finish); else finish();
      }).catch(function () { toast('QR could not load — check internet and try again.'); });
      return;
    }
    if (act === 'qr-svg') {
      fetch(qrImageUrl(qrDestLink(), 900, D.qr.fg, D.qr.bg, 'svg')).then(function (r) {
        if (!r.ok) throw new Error('svg'); return r.blob();
      }).then(function (blob) { downloadBlob(blob, slug(b) + '-qr.svg'); toast('SVG downloaded ✓ (plain QR, no logo overlay)'); })
        .catch(function () { toast('SVG could not load — check internet and try again.'); });
      return;
    }
    if (act === 'qr-canvas' || act === 'qr-preview') {
      var kinds = { poster: [1240, 1754, 'a4-poster'], table: [900, 1200, 'table-display'],
        counter: [1000, 1400, 'counter-stand'], counterstand: [1080, 1620, 'tap-scan-follow-counter-stand'], visiting: [1050, 600, 'visiting-card'] };
      var k = kinds[btn.dataset.kind] || kinds.poster;
      var opts = { link: qrDestLink(), fg: D.qr.fg, bgQr: D.qr.bg, instruction: D.qr.text };
      if (btn.dataset.kind === 'counterstand') { opts.link = cardLink(b); opts.extra = 'TAP · SCAN · FOLLOW'; opts.instruction = 'Tap your phone here or scan — Instagram, WhatsApp & Google Review in one place'; }
      if (act === 'qr-preview') {
        toast('Preparing preview…');
        drawBranded(b, 1240, 1754, opts).then(function (c) {
          var host = $('pfQrCanvasPreview'); if (!host) return;
          c.className = 'pf-kit-canvas pf-poster-preview'; host.innerHTML = ''; host.appendChild(c);
        }).catch(function () { toast('Preview failed — check internet.'); });
      } else brandedDownload(k[0], k[1], opts, slug(b) + '-' + k[2] + '.png');
      return;
    }
    if (act === 'editor-flip') { D.flipped = !D.flipped; updateEditorPreview(); return; }
    if (act === 'preview-width') { D.previewWidth = btn.dataset.w; renderPanel(); return; }
    if (act === 'editor-undo') {
      if (!D.undo.length) return; D.redo.push(clone(D.editorDraft)); D.editorDraft = D.undo.pop(); renderPanel(); return;
    }
    if (act === 'editor-redo') {
      if (!D.redo.length) return; D.undo.push(clone(D.editorDraft)); D.editorDraft = D.redo.pop(); renderPanel(); return;
    }
    if (act === 'editor-reset') {
      editorPushUndo();
      D.editorDraft = ensure({}).editor; renderPanel(); toast('Design reset — Save to publish.'); return;
    }
    if (act === 'kit-download') {
      var item = KIT.find(function (x) { return x[0] === btn.dataset.kind; });
      if (item) brandedDownload(item[2], item[3], item[4], slug(b) + '-' + item[0] + '.png');
      return;
    }
    if (act === 'kit-vcf') {
      var vcf = S.makeVCard ? S.makeVCard(b, cardLink(b)) :
        'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:' + (b.owner || b.name) + '\r\nORG:' + b.name + '\r\nEND:VCARD';
      downloadBlob(new Blob([vcf], { type: 'text/vcard;charset=utf-8' }), slug(b) + '.vcf');
      toast('Contact downloaded ✓'); return;
    }
    if (act === 'promo') {
      brandedDownload(+btn.dataset.w, +btn.dataset.h,
        { darkBg: true, extra: 'Use referral code ' + referralCode(b), instruction: 'Scan & create your free card' },
        slug(b) + '-referral-promo.png');
      return;
    }
    if (act === 'export') {
      var data = null;
      if (S.exportData) { try { data = S.exportData(); } catch (e) {} }
      if (data == null) data = { app: 'Card Sathi', exportedAt: new Date().toISOString(),
        records: localRecords(), enquiries: loadEnquiries() };
      downloadBlob(new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)],
        { type: 'application/json' }), 'card-sathi-export.json');
      toast('Export downloaded ✓'); return;
    }
    if (act === 'reset-data') {
      if (!window.confirm('Reset ALL Card Sathi data on this browser (records + enquiries)? Export first if unsure.')) return;
      if (!window.confirm('Are you absolutely sure? This cannot be undone.')) return;
      if (S.saveRecords) { try { S.saveRecords([]); } catch (e) {} }
      lsDel(S.STORAGE_KEY || 'cardsathi_records_v1'); lsDel(ENQ_KEY);
      lsDel('cardsathi_platform_selected'); lsDel('cardsathi_public_reviews_v1');
      D.editorDraft = null; pickBiz(); renderShell(true);
      toast('Local data reset. Demo mode is showing.'); return;
    }
  }
  function onDashboardSubmit(e) {
    var form = e.target.closest('[data-form]'); if (!form) return;
    e.preventDefault();
    var kind = form.dataset.form, f = formData(form), b = D.biz;
    if (kind === 'product') {
      materializeProducts();
      var p = { id: (D.editProduct && D.editProduct.id) || uid('p'), name: String(f.name || '').trim(),
        desc: String(f.desc || '').trim(), price: num(f.price), category: String(f.category || '').trim() || 'General',
        discount: String(f.discount || '').trim(), available: !!f.available, featured: !!f.featured,
        photo: D.pendingPhoto.product || (D.editProduct && D.editProduct.photo) || '',
        order: D.editProduct ? (D.editProduct.order || 0) : b.products.length };
      if (!p.name) return toast('Product name is required.');
      var i = b.products.findIndex(function (x) { return x.id === p.id; });
      if (i >= 0) b.products[i] = p; else b.products.push(p);
      D.editProduct = null; D.pendingPhoto.product = '';
      if (persist({ message: 'Product saved ✓' })) renderPanel();
    } else if (kind === 'menu') {
      materializeMenu();
      var m = { id: (D.editMenu && D.editMenu.id) || uid('m'), name: String(f.name || '').trim(),
        desc: String(f.desc || '').trim(), price: num(f.price), category: String(f.category || '').trim() || 'Menu',
        veg: f.veg === 'veg' ? 'veg' : f.veg === 'nonveg' ? 'nonveg' : '',
        spicy: Math.min(3, Math.max(0, num(f.spicy))), popular: !!f.popular, available: !!f.available,
        photo: D.pendingPhoto.menu || (D.editMenu && D.editMenu.photo) || '' };
      if (!m.name) return toast('Dish name is required.');
      var j = b.menuItems.findIndex(function (x) { return x.id === m.id; });
      if (j >= 0) b.menuItems[j] = m; else b.menuItems.push(m);
      D.editMenu = null; D.pendingPhoto.menu = '';
      if (persist({ message: 'Menu item saved ✓' })) renderPanel();
    } else if (kind === 'offer') {
      materializeOffers();
      var o = { id: (D.editOffer && D.editOffer.id) || uid('o'), title: String(f.title || '').trim(),
        desc: String(f.desc || '').trim(), discount: String(f.discount || '').trim(),
        start: f.start || '', end: f.end || '', terms: String(f.terms || '').trim(),
        photo: D.pendingPhoto.offer || (D.editOffer && D.editOffer.photo) || '' };
      if (!o.title) return toast('Offer title is required.');
      if (o.start && o.end && o.end < o.start) return toast('Offer end date is before its start date.');
      var k = b.offersList.findIndex(function (x) { return x.id === o.id; });
      if (k >= 0) b.offersList[k] = o; else b.offersList.push(o);
      D.editOffer = null; D.pendingPhoto.offer = '';
      if (persist({ message: 'Offer saved ✓' })) renderPanel();
    } else if (kind === 'hours') {
      var s = { tempClosed: !!f.tempClosed, holidayNote: String(f.holidayNote || '').trim() };
      DAYS.forEach(function (d) {
        s[d[0]] = { closed: !!f['closed-' + d[0]],
          periods: [[f['o1-' + d[0]] || '', f['c1-' + d[0]] || ''], [f['o2-' + d[0]] || '', f['c2-' + d[0]] || '']] };
      });
      b.schedule = s; b.hours = s.tempClosed ? 'Temporarily closed' : scheduleSummary(s);
      if (persist({ message: 'Hours saved ✓' })) renderPanel();
    } else if (kind === 'review-add') {
      var r = { id: uid('r'), name: String(f.name || '').trim(), rating: Math.min(5, Math.max(1, num(f.rating) || 5)),
        text: String(f.text || '').trim(), date: new Date().toISOString().slice(0, 10),
        response: '', reported: false, hidden: false, demo: false };
      if (!r.name || !r.text) return toast('Name and review text are required.');
      b.reviews = effectiveReviews(b).filter(function (x) { return !x.demo; }).concat([r]);
      if (persist({ message: 'Review added ✓' })) renderPanel();
    } else if (kind === 'review-response') {
      mutateReview(form.dataset.id, function (rev) { rev.response = String(f.response || '').trim(); });
    } else if (kind === 'editor') {
      b.editor = clone(D.editorDraft);
      if (persist({ message: 'Design saved ✓ Your card link now uses it.' })) { D.editorDraft = clone(D.biz.editor); renderPanel(); }
    }
  }
  function onDashboardChange(e) {
    var t = e.target;
    if (t.id === 'pfBizSelect') {
      D.editProduct = D.editMenu = D.editOffer = null; D.editorDraft = null; D.undo = []; D.redo = [];
      if (t.value === '__demo') { D.biz = demoBiz(); D.isDemo = true; }
      else {
        var found = localRecords().find(function (r) { return r.id === t.value; });
        if (found) { D.biz = found; D.isDemo = false; lsSet('cardsathi_platform_selected', found.id); }
      }
      renderShell(false); return;
    }
    if (t.dataset && t.dataset.photo) {
      var key = t.dataset.photo;
      cropPhoto(t.files && t.files[0], function (dataUrl) {
        D.pendingPhoto[key] = dataUrl;
        var host = $('pfPhotoPreview-' + key);
        if (host) host.innerHTML = '<img class="pf-thumb" src="' + esc(dataUrl) + '" alt="Photo preview">';
        toast('Photo cropped square ✓ Save to publish.');
      });
      return;
    }
    if (t.id === 'pfCatFilter') { D.catCat = t.value; var l = $('pfCatList'); if (l) l.innerHTML = catalogueListHtml(D.biz, D.catQ, D.catCat, D.catView, true); return; }
    if (t.id === 'pfEnqFilter') { D.enqFilter = t.value; renderPanel(); return; }
    if (t.id === 'pfQrDest') { D.qr.dest = t.value; renderPanel(); return; }
    if (t.dataset && t.dataset.visibility) {
      D.biz.visibility[t.dataset.visibility] = t.checked;
      var wasDemo = D.isDemo;
      var saved = saveBusiness(D.biz, { message: 'Visibility saved ✓' });
      if (saved) { D.biz = saved; D.isDemo = false; if (wasDemo) renderShell(false); }
      return;
    }
    if (t.id === 'pfImportFile') {
      var file = t.files && t.files[0]; if (!file) return;
      file.text().then(function (text) {
        var data; try { data = JSON.parse(text); } catch (err) { return toast('That file is not valid JSON.'); }
        if (!window.confirm('Import this data? It may replace records on this browser.')) return;
        var done = false;
        if (S.importData) {
          try {
            var res = S.importData(data);
            if (res && typeof res === 'object') {
              if (!res.ok) return toast(res.error || 'Import failed.');
              done = true;
            } else done = res !== false;
          } catch (err) { done = false; }
        }
        if (!done) {
          var records = Array.isArray(data) ? data : arr(data.records);
          if (!records.length) return toast('No records found in that file.');
          records = records.map(function (r) { return ensure(r); });
          if (S.saveRecords) S.saveRecords(records); else lsSet(S.STORAGE_KEY || 'cardsathi_records_v1', JSON.stringify(records));
          if (data.enquiries) saveEnquiries(data.enquiries);
        }
        D.editorDraft = null; pickBiz(); renderShell(true); toast('Import complete ✓');
      }).catch(function () { toast('Import failed — could not read that file.'); });
      return;
    }
    if (t.dataset && (t.dataset.editor || t.dataset.editorSection)) {
      /* change = committed edit: snapshot for undo was taken on focus/input start */
      updateEditorPreview();
    }
  }
  var editorSnapshotTaken = false;
  function onDashboardInput(e) {
    var t = e.target;
    if (t.id === 'pfCatSearch') { D.catQ = t.value; var l = $('pfCatList'); if (l) l.innerHTML = catalogueListHtml(D.biz, D.catQ, D.catCat, D.catView, true); return; }
    if (t.id === 'pfMenuSearch') { D.menuQ = t.value; var m = $('pfMenuList'); if (m) m.innerHTML = menuGroupedHtml(D.biz, true, D.menuQ); return; }
    if (t.id === 'pfEnqSearch') { D.enqQ = t.value; renderPanel(); var s = $('pfEnqSearch'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } return; }
    if (t.id === 'pfQrFg') { D.qr.fg = t.value; updateQrPreview(); return; }
    if (t.id === 'pfQrBg') { D.qr.bg = t.value; updateQrPreview(); return; }
    if (t.id === 'pfQrText') { D.qr.text = t.value; updateQrPreview(); return; }
    if (t.dataset && (t.dataset.editor || t.dataset.editorSection)) {
      if (!editorSnapshotTaken) { editorPushUndo(); editorSnapshotTaken = true;
        setTimeout(function () { editorSnapshotTaken = false; }, 800); }
      if (t.dataset.editorSection) D.editorDraft.sections[t.dataset.editorSection] = t.checked;
      else D.editorDraft[t.dataset.editor] = t.value;
      var st = $('pfEditorStatus'); if (st) st.textContent = 'Unsaved changes — preview is live. Press Save design to publish.';
      updateEditorPreview();
    }
  }

  /* ================= PUBLIC PROFILE ================= */
  var PUB = { biz: null, hash: '', catQ: '', catCat: 'all', catView: 'grid', menuQ: '', expanded: false };
  function decodeFromCode(code) {
    var b = null;
    try { b = S.decodeCard ? S.decodeCard(decodeURIComponent(code)) : null; } catch (e) {}
    if (!b) return null;
    b = ensure(b);
    /* supplement platform fields from raw payload (full-key) or local copy */
    try {
      var raw = JSON.parse(decodeURIComponent(escape(atob(code.replace(/-/g, '+').replace(/_/g, '/') +
        '==='.slice((code.length + 3) % 4)))));
      PLATFORM_FIELDS.forEach(function (f) { if (raw[f] != null && (!arr(b[f]).length || typeof raw[f] === 'object')) b[f] = raw[f]; });
      b = ensure(b);
    } catch (e) {}
    var local = localRecords().concat(arr(S.SAMPLES).map(ensure)).find(function (r) {
      return r.id === b.id || (r.name === b.name && r.phone && r.phone === b.phone);
    });
    if (local) PLATFORM_FIELDS.forEach(function (f) {
      var empty = b[f] == null || (Array.isArray(b[f]) && !b[f].length);
      if (empty && local[f] != null) b[f] = clone(local[f]);
    });
    return ensure(b);
  }
  function contactStripHtml(b) {
    var bits = [];
    if (b.visibility.phone !== false && b.phone) bits.push('📞 ' + esc(S.formatPhoneNP ? S.formatPhoneNP(b.phone) : b.phone));
    if (b.visibility.whatsapp !== false && b.whatsapp) bits.push('💬 WhatsApp ' + esc(S.formatPhoneNP ? S.formatPhoneNP(b.whatsapp) : b.whatsapp));
    if (b.visibility.email !== false && b.email) bits.push('✉️ ' + esc(b.email));
    if (b.address) bits.push('📍 ' + esc([b.address, b.city].filter(Boolean).join(', ')));
    return bits.length ? '<p class="pf-contact-strip">' + bits.join(' &nbsp;·&nbsp; ') + '</p>' : '';
  }
  function genericListHtml(title, items) {
    if (!arr(items).length) return '';
    return '<section class="pf-public-section"><h3>' + esc(title) + '</h3><div class="pf-items">' +
      items.map(function (it) {
        if (typeof it === 'string') return '<article class="pf-item"><div class="pf-item-body"><h4>' + esc(it) + '</h4></div></article>';
        return '<article class="pf-item">' +
          (safeImg(it.photo) ? '<img class="pf-item-img" loading="lazy" src="' + esc(safeImg(it.photo)) + '" alt="">' : '') +
          '<div class="pf-item-body"><h4>' + esc(it.name || it.title || '') + '</h4>' +
          (it.desc || it.description ? '<p class="pf-muted">' + esc(it.desc || it.description) + '</p>' : '') +
          (it.price ? '<p class="pf-price">' + priceHtml(it) + '</p>' : '') + '</div></article>';
      }).join('') + '</div></section>';
  }
  function publicSectionsHtml(b) {
    var ind = industryFor(b.category), sec = b.editor.sections, out = '';
    out += '<section class="pf-public-section pf-industry"><p class="pf-badges">' + badge(ind.label, 'pf-badge-featured') +
      ind.sections.map(function (s) { return badge(s); }).join('') + '</p>' + contactStripHtml(b) +
      '<p>' + openBadge(b) + ' <span class="pf-muted">' + esc(nepalNow().label) + '</span></p></section>';
    if (sec.offers && effectiveOffers(b).length)
      out += '<section class="pf-public-section"><h3>Offers</h3><div class="pf-items">' +
        effectiveOffers(b).map(function (o) { return offerHtml(o, b, false); }).join('') + '</div></section>';
    if (sec.catalogue && effectiveProducts(b).length)
      out += '<section class="pf-public-section"><div class="pf-toolbar"><h3>' + esc(ind.catalogueLabel === 'Menu' ? 'Catalogue' : ind.catalogueLabel) + '</h3>' +
        '<div class="pf-seg" role="group" aria-label="Catalogue view">' +
        '<button type="button" class="' + (PUB.catView === 'grid' ? 'active' : '') + '" data-pact="cat-view" data-view="grid">Grid</button>' +
        '<button type="button" class="' + (PUB.catView === 'list' ? 'active' : '') + '" data-pact="cat-view" data-view="list">List</button></div></div>' +
        '<div class="pf-toolbar"><input class="input" type="search" id="pfPubCatSearch" placeholder="Search…" value="' + esc(PUB.catQ) + '" aria-label="Search catalogue">' +
        '<select class="input" id="pfPubCatFilter" aria-label="Filter catalogue">' + catOptions(effectiveProducts(b), PUB.catCat) + '</select></div>' +
        '<div id="pfPubCatList">' + catalogueListHtml(b, PUB.catQ, PUB.catCat, PUB.catView, false, true) + '</div></section>';
    if (sec.menu && effectiveMenu(b).length)
      out += '<section class="pf-public-section"><h3>Menu</h3>' +
        '<input class="input" type="search" id="pfPubMenuSearch" placeholder="Search menu…" value="' + esc(PUB.menuQ) + '" aria-label="Search menu">' +
        '<div id="pfPubMenuList">' + menuGroupedHtml(b, false, PUB.menuQ) + '</div></section>';
    out += genericListHtml('Rooms', b.rooms) + genericListHtml('Our Doctors', b.doctors) +
      genericListHtml('Packages', b.packages);
    if (arr(b.facilities).length)
      out += '<section class="pf-public-section"><h3>Facilities</h3><p class="pf-badges">' +
        b.facilities.map(function (f) { return badge(typeof f === 'string' ? f : (f.name || '')); }).join('') + '</p></section>';
    if (sec.gallery && galleryOf(b).length)
      out += '<section class="pf-public-section"><h3>Gallery</h3><div class="pf-gallery">' +
        galleryOf(b).map(function (src) {
          return '<button type="button" class="pf-gallery-item" data-lightbox="' + esc(src) + '" aria-label="Enlarge photo of ' +
            esc(b.name) + '"><img loading="lazy" src="' + esc(src) + '" alt="' + esc(b.name) + ' photo"></button>';
        }).join('') + '</div></section>';
    if (sec.hours && (b.schedule || b.hours))
      out += '<section class="pf-public-section"><h3>Opening Hours</h3><p>' + openBadge(b) + '</p>' + hoursTableHtml(b) + '</section>';
    if (sec.reviews) {
      var reviews = effectiveReviews(b).filter(function (r) { return !r.hidden; });
      var avg = reviews.length ? reviews.reduce(function (a, r) { return a + num(r.rating); }, 0) / reviews.length : 0;
      var allDemo = reviews.length && reviews.every(function (r) { return r.demo; });
      out += '<section class="pf-public-section"><h3>Reviews' +
        (reviews.length ? ' · ' + avg.toFixed(1) + ' ★ (' + reviews.length + ')' + (allDemo ? ' ' + badge('demo average', 'pf-badge-demo') : '') : '') + '</h3>' +
        (reviews.length ? reviews.map(function (r) { return reviewHtml(r, false); }).join('')
          : '<p class="pf-muted">No reviews yet — be the first.</p>') +
        '<form data-pform="review" class="pf-form pf-card"><h4>Write a review</h4>' +
        '<div class="pf-form-2"><label class="pf-label">Your name *<input class="input" name="name" required maxlength="60"></label>' +
        '<label class="pf-label">Rating<select class="input" name="rating">' +
        [5, 4, 3, 2, 1].map(function (n) { return '<option value="' + n + '">' + stars(n) + ' (' + n + ')</option>'; }).join('') + '</select></label></div>' +
        '<label class="pf-label">Review *<textarea class="input" name="text" required rows="3" maxlength="600"></textarea></label>' +
        '<p class="pf-muted">Stored in this browser only for now (no central review server yet).</p>' +
        '<button class="btn btn-solid btn-small" type="submit">Post review</button></form></section>';
    }
    var wa = waLink(b, 'Namaste ' + b.name + ', I found your Card Sathi card and want to enquire.');
    out += '<section class="pf-public-section" id="pfEnquire"><h3>' + esc(ind.primaryCta || 'Enquire Now') + '</h3>' +
      (wa && b.visibility.whatsapp !== false ? '<p><a class="btn btn-solid btn-small" target="_blank" rel="noopener" href="' + esc(wa) + '">Fastest: WhatsApp the business</a></p>' : '') +
      '<form data-pform="enquiry" class="pf-form pf-card">' +
      '<div class="pf-note pf-note-warn"><strong>Demo form:</strong> this saves to a demo inbox in this browser only — it is not sent to the business yet. Use WhatsApp/call above for a real enquiry.</div>' +
      '<div class="pf-form-2"><label class="pf-label">Your name *<input class="input" name="name" required maxlength="60"></label>' +
      '<label class="pf-label">Phone *<input class="input" name="phone" required inputmode="tel" maxlength="24" placeholder="9841234567"></label></div>' +
      '<div class="pf-form-2"><label class="pf-label">Enquiry type<select class="input" name="type">' +
      ['General', 'Order', 'Booking', 'Price', 'Other'].map(function (t) { return '<option>' + t + '</option>'; }).join('') + '</select></label>' +
      '<label class="pf-label">Preferred contact<select class="input" name="contactMethod">' +
      [['whatsapp', 'WhatsApp'], ['call', 'Call'], ['email', 'Email']].map(function (t) {
        return '<option value="' + t[0] + '">' + t[1] + '</option>'; }).join('') + '</select></label></div>' +
      '<label class="pf-label">Message *<textarea class="input" name="message" required rows="3" maxlength="600"></textarea></label>' +
      '<button class="btn btn-solid btn-small" type="submit">Save enquiry (demo)</button></form></section>';
    return out;
  }
  function renderPublicProfile() {
    var hash = location.hash || '';
    var m = hash.match(/^#\/c\/(.+)$/), m2 = hash.match(/^#\/card\/(.+)$/);
    if (!m && !m2) return;
    var details = $('profileDetails'); if (!details || !details.innerHTML.trim()) return;
    var existing = $('platformProfile');
    if (existing && existing.dataset.hash === hash) return;
    var b = null;
    if (m) b = decodeFromCode(m[1]);
    else {
      var id = decodeURIComponent(m2[1]);
      b = localRecords().concat(arr(S.SAMPLES).map(ensure)).find(function (r) { return r.id === id; });
    }
    if (!b || !b.name) return;
    PUB.biz = b; PUB.hash = hash; PUB.catQ = ''; PUB.catCat = 'all'; PUB.menuQ = ''; PUB.expanded = false;
    if (existing) existing.remove();
    var compact = b.editor.displayMode === 'compact';
    var section = document.createElement('div');
    section.id = 'platformProfile'; section.dataset.hash = hash;
    section.innerHTML = compact
      ? '<section class="pf-public-section"><h3>More about ' + esc(b.name) + '</h3>' + contactStripHtml(b) +
        '<p>' + openBadge(b) + '</p><button class="btn btn-solid btn-small" type="button" data-pact="expand">View full profile</button>' +
        '<div id="pfPubSections" class="hidden">' + publicSectionsHtml(b) + '</div></section>'
      : publicSectionsHtml(b);
    details.appendChild(section);
  }
  function showProductModal(p, b) {
    var modal = $('platformModal');
    if (!modal) {
      modal = document.createElement('div'); modal.id = 'platformModal';
      modal.className = 'pf-modal'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true');
      document.body.appendChild(modal);
    }
    var wa = waLink(b, 'Namaste ' + b.name + ', I want to enquire about "' + p.name + '"' + (num(p.price) ? ' (' + fmtNPR(p.price) + ')' : '') + '.');
    modal.innerHTML = '<div class="pf-modal-box"><button class="pf-modal-close" type="button" data-pact="modal-close" aria-label="Close">×</button>' +
      (b.visibility.photos !== false && safeImg(p.photo) ? '<img class="pf-modal-img" src="' + esc(safeImg(p.photo)) + '" alt="' + esc(p.name) + '">' : '') +
      '<h3>' + esc(p.name) + '</h3>' + (p.desc ? '<p>' + esc(p.desc) + '</p>' : '') +
      '<p class="pf-price">' + priceHtml(p) + '</p><p class="pf-badges">' +
      (p.category ? badge(p.category) : '') + (p.featured ? badge('★ Featured', 'pf-badge-featured') : '') +
      (p.available === false ? badge('Unavailable', 'pf-badge-closed') : badge('Available', 'pf-badge-open')) + '</p>' +
      (wa && b.visibility.whatsapp !== false ? '<a class="btn btn-solid btn-small" target="_blank" rel="noopener" href="' + esc(wa) + '">WhatsApp enquiry</a>' : '') +
      '</div>';
    modal.classList.add('open');
    var close = modal.querySelector('.pf-modal-close'); if (close) close.focus();
  }

  /* ----- menu-only / catalogue-only routes ----- */
  function renderStandalone(mode, code) {
    var b = decodeFromCode(code);
    var home = $('homeView'), view = $('profileView');
    if (!home || !view) return;
    home.classList.add('hidden'); view.classList.remove('hidden');
    if (!b || !b.name) {
      $('profileCover').innerHTML = ''; $('profileCard').innerHTML =
        '<div class="alert alert-error" role="alert"><strong>This link is damaged or incomplete.</strong><br>Please scan the QR again or ask the business for a fresh link.</div>';
      $('profileActions').innerHTML = ''; $('profileDetails').innerHTML = '';
      document.title = 'Card not found — Card Sathi'; return;
    }
    PUB.biz = b; PUB.hash = location.hash; PUB.catQ = ''; PUB.catCat = 'all'; PUB.menuQ = '';
    document.title = b.name + (mode === 'menu' ? ' Menu' : ' Catalogue') + ' — Card Sathi';
    var wa = waLink(b, 'Namaste ' + b.name + ', I saw your ' + (mode === 'menu' ? 'menu' : 'catalogue') + ' on Card Sathi and want to order.');
    $('profileCover').innerHTML = '';
    $('profileCard').innerHTML = '<div class="pf-standalone-head">' +
      (safeImg(b.photo) && b.visibility.photos !== false ? '<img class="pf-thumb" src="' + esc(safeImg(b.photo)) + '" alt="">' : '') +
      '<div><p class="eyebrow">' + (mode === 'menu' ? 'Menu' : 'Catalogue') + '</p><h2>' + esc(b.name) + '</h2>' +
      '<p class="pf-muted">' + esc([b.category, b.city].filter(Boolean).join(' · ')) + '</p><p>' + openBadge(b) + '</p></div></div>' +
      '<div class="pf-btn-row"><a class="btn btn-small" href="#/c/' + esc(code) + '">← View full profile</a>' +
      (wa && b.visibility.whatsapp !== false ? '<a class="btn btn-solid btn-small" target="_blank" rel="noopener" href="' + esc(wa) + '">WhatsApp order</a>' : '') + '</div>';
    $('profileActions').innerHTML = '';
    $('profileDetails').innerHTML = '<div id="platformStandalone">' + contactStripHtml(b) +
      (mode === 'menu'
        ? '<input class="input" type="search" id="pfPubMenuSearch" placeholder="Search menu…" aria-label="Search menu">' +
          '<div id="pfPubMenuList">' + menuGroupedHtml(b, false, '') + '</div>'
        : '<div class="pf-toolbar"><input class="input" type="search" id="pfPubCatSearch" placeholder="Search catalogue…" aria-label="Search catalogue">' +
          '<select class="input" id="pfPubCatFilter" aria-label="Filter catalogue">' + catOptions(effectiveProducts(b), 'all') + '</select>' +
          '<div class="pf-seg" role="group" aria-label="Catalogue view">' +
          '<button type="button" class="active" data-pact="cat-view" data-view="grid">Grid</button>' +
          '<button type="button" data-pact="cat-view" data-view="list">List</button></div></div>' +
          '<div id="pfPubCatList">' + catalogueListHtml(b, '', 'all', 'grid', false, true) + '</div>') +
      '<p class="pf-muted">ONE QR. YOUR ENTIRE BUSINESS. · Powered by Card Sathi</p></div>';
    window.scrollTo(0, 0);
  }
  function handleRoute() {
    var hash = location.hash || '';
    var mm = hash.match(/^#\/m\/(.+)$/), mp = hash.match(/^#\/p\/(.+)$/);
    if (mm || mp) {
      /* let app.js routing settle first, then take over the profile view */
      setTimeout(function () {
        if (location.hash === hash) renderStandalone(mm ? 'menu' : 'catalogue', (mm || mp)[1]);
      }, 60);
      return;
    }
    if (/^#\/(c|card)\//.test(hash)) setTimeout(renderPublicProfile, 60);
  }

  /* ----- public events ----- */
  function refreshPubCatalogue() {
    var l = $('pfPubCatList');
    if (l && PUB.biz) l.innerHTML = catalogueListHtml(PUB.biz, PUB.catQ, PUB.catCat, PUB.catView, false, true);
  }
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-pact]'); if (!btn) return;
    var act = btn.dataset.pact;
    if (act === 'expand') {
      var s = $('pfPubSections'); if (s) s.classList.remove('hidden');
      btn.remove(); return;
    }
    if (act === 'cat-view') {
      PUB.catView = btn.dataset.view;
      document.querySelectorAll('[data-pact="cat-view"]').forEach(function (x) { x.classList.toggle('active', x === btn); });
      refreshPubCatalogue(); return;
    }
    if (act === 'product' && PUB.biz) {
      var p = effectiveProducts(PUB.biz).find(function (x) { return x.id === btn.dataset.id; });
      if (p) showProductModal(p, PUB.biz);
      return;
    }
    if (act === 'modal-close') { var m = $('platformModal'); if (m) m.classList.remove('open'); return; }
    if (act === 'review-report' && PUB.biz) {
      var b = PUB.biz, id = btn.dataset.id;
      var overlay = overlayReviews(b.id);
      var target = effectiveReviews(b).find(function (r) { return r.id === id; });
      if (!target) return;
      target = clone(target); target.reported = true;
      if (overlay.some(function (r) { return r.id === id; })) saveOverlayReview(b.id, target);
      else if (localRecords().some(function (r) { return r.id === b.id; })) {
        var local = localRecords().find(function (r) { return r.id === b.id; });
        local.reviews = effectiveReviews(local).map(function (r) { return r.id === id ? target : r; });
        saveBusiness(local, { quiet: true });
      } else saveOverlayReview(b.id, target);
      btn.textContent = 'Reported ✓'; toast('Thanks — review reported (saved locally for moderation).');
    }
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'pfPubCatSearch') { PUB.catQ = e.target.value; refreshPubCatalogue(); }
    if (e.target.id === 'pfPubMenuSearch' && PUB.biz) {
      PUB.menuQ = e.target.value;
      var l = $('pfPubMenuList'); if (l) l.innerHTML = menuGroupedHtml(PUB.biz, false, PUB.menuQ);
    }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'pfPubCatFilter') { PUB.catCat = e.target.value; refreshPubCatalogue(); }
  });
  document.addEventListener('submit', function (e) {
    var form = e.target.closest('[data-pform]'); if (!form || !PUB.biz) return;
    e.preventDefault();
    var f = formData(form), b = PUB.biz;
    if (form.dataset.pform === 'enquiry') {
      if (!String(f.name || '').trim() || !String(f.phone || '').trim() || !String(f.message || '').trim())
        return toast('Please fill name, phone and message.');
      addEnquiry({ businessId: b.id, businessName: b.name, name: String(f.name).trim(), phone: String(f.phone).trim(),
        type: f.type, message: String(f.message).trim(), contactMethod: f.contactMethod, status: 'new', demo: false });
      form.reset();
      toast('Saved to the demo inbox in this browser. For a real reply, WhatsApp the business.');
    } else if (form.dataset.pform === 'review') {
      var r = { id: uid('r'), name: String(f.name || '').trim(),
        rating: Math.min(5, Math.max(1, num(f.rating) || 5)), text: String(f.text || '').trim(),
        date: new Date().toISOString().slice(0, 10), response: '', reported: false, hidden: false, demo: false };
      if (!r.name || !r.text) return toast('Name and review text are required.');
      var local = localRecords().find(function (x) { return x.id === b.id; });
      if (local) { local.reviews = effectiveReviews(local).filter(function (x) { return !x.demo; }).concat([r]); saveBusiness(local, { quiet: true }); }
      else saveOverlayReview(b.id, r);
      PUB.biz = ensure(Object.assign({}, b, { reviews: effectiveReviews(b).filter(function (x) { return !x.demo; }).concat([r]) }));
      var host = $('platformProfile') || $('platformStandalone');
      if (host && $('platformProfile')) { host.remove(); renderPublicProfile(); }
      toast('Review posted ✓ (stored in this browser)');
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { var m = $('platformModal'); if (m) m.classList.remove('open'); }
  });

  /* ================= DIRECTORY STRIPS ================= */
  var dirSignature = '';
  function renderDirectoryStrips() {
    var grid = $('dirGrid'); if (!grid) return;
    var all = directoryAll();
    var sig = all.map(function (b) { return b.id + ':' + (b.featured ? 1 : 0); }).join('|');
    var host = $('platformDirStrips');
    if (host && sig === dirSignature) return;
    dirSignature = sig;
    if (!host) {
      host = document.createElement('div'); host.id = 'platformDirStrips'; host.className = 'pf-dir-strips';
      var controls = document.querySelector('.dir-controls');
      if (controls && controls.parentNode) controls.parentNode.insertBefore(host, controls);
      else grid.parentNode.insertBefore(host, grid);
    }
    var catCounts = {}, cityCounts = {};
    all.forEach(function (b) {
      if (b.category) catCounts[b.category] = (catCounts[b.category] || 0) + 1;
      if (b.city) cityCounts[b.city] = (cityCounts[b.city] || 0) + 1;
    });
    function chips(counts, kind, limit) {
      return Object.keys(counts).sort(function (a, c) { return counts[c] - counts[a]; }).slice(0, limit)
        .map(function (k) {
          return '<button type="button" class="pf-chip" data-dir-kind="' + kind + '" data-dir-value="' + esc(k) + '">' +
            esc(k) + ' <span>' + counts[k] + '</span></button>';
        }).join('');
    }
    function bizChips(list) {
      return list.map(function (b) {
        return '<button type="button" class="pf-chip pf-chip-biz" data-dir-kind="search" data-dir-value="' + esc(b.name) + '">' +
          esc(b.name) + (b.sample ? ' ' + badge('Sample', 'pf-badge-demo') : '') + '</button>';
      }).join('');
    }
    var featured = all.filter(function (b) { return b.featured; }).slice(0, 6);
    var recent = all.slice().sort(function (a, c) {
      return String(c.createdAt || '').localeCompare(String(a.createdAt || ''));
    }).slice(0, 6);
    host.innerHTML =
      '<div class="pf-strip"><h3>Popular categories</h3><div class="pf-chips">' + chips(catCounts, 'category', 8) + '</div></div>' +
      (featured.length ? '<div class="pf-strip"><h3>Featured businesses</h3><div class="pf-chips">' + bizChips(featured) + '</div></div>' : '') +
      '<div class="pf-strip"><h3>Recently added</h3><div class="pf-chips">' + bizChips(recent) + '</div></div>' +
      '<div class="pf-strip"><h3>Browse by city</h3><div class="pf-chips">' + chips(cityCounts, 'city', 8) + '</div></div>';
  }
  document.addEventListener('click', function (e) {
    var chip = e.target.closest('[data-dir-kind]'); if (!chip) return;
    var kind = chip.dataset.dirKind, value = chip.dataset.dirValue;
    function fire(el, type) { if (el) el.dispatchEvent(new Event(type, { bubbles: true })); }
    if (kind === 'category' && $('dirCategory')) { $('dirCategory').value = value; fire($('dirCategory'), 'change'); }
    else if (kind === 'city' && $('dirCity')) { $('dirCity').value = value; fire($('dirCity'), 'change'); }
    else if ($('dirSearch')) { $('dirSearch').value = value; fire($('dirSearch'), 'input'); }
    var dir = $('directory'); if (dir) dir.scrollIntoView({ behavior: 'smooth' });
  });

  /* ================= REGISTRATION HINT ================= */
  function initCategoryHint() {
    var select = $('f-category'); if (!select) return;
    var hint = $('platformIndustryHint');
    if (!hint) {
      hint = document.createElement('p'); hint.id = 'platformIndustryHint'; hint.className = 'hint pf-industry-hint';
      var field = select.closest('.field') || select.parentNode;
      field.appendChild(hint);
    }
    function update() {
      var ind = industryFor(select.value);
      hint.innerHTML = '<strong>' + esc(ind.label) + ' profile:</strong> your card will include ' +
        esc(ind.sections.join(', ') || 'catalogue, offers and reviews') + ' sections, a ' +
        esc(ind.catalogueLabel.toLowerCase()) + ' you manage in the Dashboard, and a “' + esc(ind.primaryCta) + '” button.';
    }
    select.addEventListener('change', update);
    update();
  }

  /* ================= INIT ================= */
  function init() {
    pickBiz();
    var host = $('platformDashboard');
    if (host) {
      renderShell(true);
      host.addEventListener('click', onDashboardClick);
      host.addEventListener('submit', onDashboardSubmit);
      host.addEventListener('change', onDashboardChange);
      host.addEventListener('input', onDashboardInput);
    }
    renderDirectoryStrips();
    initCategoryHint();
    var details = $('profileDetails');
    if (details && window.MutationObserver) {
      var pending = null;
      new MutationObserver(function () {
        clearTimeout(pending); pending = setTimeout(renderPublicProfile, 30);
      }).observe(details, { childList: true });
    }
    var grid = $('dirGrid');
    if (grid && window.MutationObserver) {
      var dirPending = null;
      new MutationObserver(function () {
        clearTimeout(dirPending); dirPending = setTimeout(renderDirectoryStrips, 120);
      }).observe(grid, { childList: true });
    }
    window.addEventListener('hashchange', handleRoute);
    handleRoute();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
