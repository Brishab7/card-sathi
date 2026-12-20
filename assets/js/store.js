/* Card Sathi shared data layer.
   Static MVP: records live in this browser's localStorage and shareable
   card links carry the business data in the URL hash. For a shared,
   multi-user directory, connect the Supabase schema in /supabase. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CardSathi = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var STORAGE_KEY = 'cardsathi_records_v1';
  var SAMPLES_HIDDEN_KEY = 'cardsathi_samples_hidden_v1';
  var CATEGORIES = ['Cafe', 'Restaurant', 'Cafe & Restaurant', 'Hotel & Travel', 'Shop & Retail', 'Health & Pharmacy',
    'Beauty & Salon', 'Education', 'IT & Services', 'Construction', 'Transport', 'Other'];
  /* First four ids are legacy (existing share links); never rename them. */
  var TEMPLATES = [
    { id: 'midnight-gold', name: 'Luxury Black & Gold', layout: 'luxury', for: 'Premium brands' },
    { id: 'clean-white', name: 'Clean Paper', layout: 'paper', for: 'Every business' },
    { id: 'himalayan-green', name: 'Himalayan Green', layout: 'mountain', for: 'Nepali brands' },
    { id: 'royal-blue', name: 'Royal Blue', layout: 'royal', for: 'Services' },
    { id: 'minimal-pro', name: 'Minimal Professional', layout: 'minimal', for: 'Consultants' },
    { id: 'modern-gradient', name: 'Modern Gradient', layout: 'gradient', for: 'Startups & tech' },
    { id: 'cafe-bistro', name: 'Cafe & Restaurant', layout: 'bistro', for: 'Cafes & restaurants' },
    { id: 'hotel-luxe', name: 'Hotel & Hospitality', layout: 'hotel', for: 'Hotels & lodges' },
    { id: 'retail-pop', name: 'Retail Shop', layout: 'retail', for: 'Shops & retail' },
    { id: 'photo-studio', name: 'Photography Studio', layout: 'studio', for: 'Photo & creative' },
    { id: 'medical-care', name: 'Medical & Healthcare', layout: 'medical', for: 'Clinics & pharmacy' },
    { id: 'corporate', name: 'Corporate', layout: 'corporate', for: 'Companies & offices' },
    { id: 'real-estate', name: 'Real Estate', layout: 'estate', for: 'Property & housing' },
    { id: 'beauty-salon', name: 'Beauty & Salon', layout: 'beauty', for: 'Salon & spa' },
    { id: 'travel', name: 'Travel & Tourism', layout: 'travel', for: 'Tours & travel' }
  ];
  var FONT_STYLES = ['serif', 'modern', 'rounded'];
  var LOGO_POSITIONS = ['left', 'center', 'right'];

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function uid() {
    return 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function normalizeUrl(value) {
    var v = String(value || '').trim();
    if (!v) return '';
    if (/^(javascript|data|vbscript):/i.test(v) || /\s/.test(v)) return '';
    if (!/^https?:\/\//i.test(v)) v = 'https://' + v.replace(/^\/+/, '');
    try {
      var u = new URL(v);
      if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.hostname.indexOf('.') < 0) return '';
      return u.toString();
    } catch (e) { return ''; }
  }

  /* Nepal numbers: accept 98XXXXXXXX, +977 98..., 977..., landlines 0XX-XXXXXX */
  function phoneDigits(value) {
    var d = String(value || '').replace(/[^\d]/g, '');
    if (d.indexOf('977') === 0 && d.length > 10) d = d.slice(3);
    return d;
  }
  function formatPhoneNP(value) {
    var d = phoneDigits(value);
    if (!d) return '';
    if (/^9\d{9}$/.test(d)) return '+977 ' + d.slice(0, 5) + ' ' + d.slice(5);
    if (/^0\d{8,9}$/.test(d)) return '+977 ' + d.slice(1);
    return String(value || '').trim();
  }
  function isValidPhoneNP(value) {
    var d = phoneDigits(value);
    return /^9\d{9}$/.test(d) || /^0\d{8,9}$/.test(d);
  }
  function waNumber(value) {
    var d = phoneDigits(value);
    return /^9\d{9}$/.test(d) ? '977' + d : '';
  }

  function cleanServices(value) {
    var list = Array.isArray(value) ? value : String(value || '').split(',');
    return list.map(function (s) { return String(s).trim(); })
      .filter(Boolean).slice(0, 8);
  }

  function validImage(v) {
    return typeof v === 'string' && /^data:image\/(png|jpe?g|webp);base64,/.test(v) ? v : '';
  }
  /* Services with prices, one per line: "Cappuccino - NPR 320" or "Haircut: 500" */
  function parseServiceLines(value) {
    var lines = Array.isArray(value) ? value : String(value || '').split(/\r?\n/);
    return lines.map(function (line) {
      if (line && typeof line === 'object') {
        return { name: String(line.name || '').trim().slice(0, 80),
                 price: String(line.price || '').trim().slice(0, 30) };
      }
      var s = String(line || '').trim();
      if (!s) return null;
      var m = s.match(/^(.+?)\s*[-–—:]\s*((?:NPR|Rs\.?)?\s*[\d,]+(?:\.\d+)?\s*\/?-?)$/i);
      if (m) return { name: m[1].trim().slice(0, 80), price: m[2].trim().slice(0, 30) };
      return { name: s.slice(0, 80), price: '' };
    }).filter(function (x) { return x && x.name; }).slice(0, 20);
  }
  function formatServiceLines(list) {
    return (list || []).map(function (s) {
      return s.price ? s.name + ' - ' + s.price : s.name;
    }).join('\n');
  }
  /* Opening hours like "Daily 7 AM – 10 PM" or "Sun–Fri 10 AM – 6 PM" */
  function parseTime(s) {
    var m = String(s).match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i);
    if (!m) return null;
    var h = parseInt(m[1], 10) % 12;
    if (/pm/i.test(m[3])) h += 12;
    return h * 60 + parseInt(m[2] || '0', 10);
  }
  function isOpenNow(hours, now) {
    now = now || new Date();
    var text = String(hours || '');
    var times = text.match(/\d{1,2}(?::\d{2})?\s*(?:AM|PM)/gi);
    if (!times || times.length < 2) return null;
    var days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    var range = text.toLowerCase().match(/(sun|mon|tue|wed|thu|fri|sat)\s*[–—-]\s*(sun|mon|tue|wed|thu|fri|sat)/);
    if (range) {
      var start = days.indexOf(range[1]), end = days.indexOf(range[2]), today = now.getDay();
      var inRange = start <= end ? (today >= start && today <= end)
                                 : (today >= start || today <= end);
      if (!inRange) return false;
    }
    var open = parseTime(times[0]), close = parseTime(times[1]);
    var cur = now.getHours() * 60 + now.getMinutes();
    if (close <= open) return cur >= open || cur < close; /* overnight */
    return cur >= open && cur < close;
  }

  function sanitizeRecord(input) {
    input = input || {};
    var template = TEMPLATES.some(function (t) { return t.id === input.template; })
      ? input.template : 'midnight-gold';
    var accent = /^#[0-9a-f]{6}$/i.test(input.accent || '') ? input.accent : '#e8a33d';
    var photo = validImage(input.photo);
    return {
      id: String(input.id || uid()),
      name: String(input.name || '').trim().slice(0, 80),
      owner: String(input.owner || '').trim().slice(0, 80),
      category: CATEGORIES.indexOf(input.category) >= 0 ? input.category : 'Other',
      tagline: String(input.tagline || '').trim().slice(0, 120),
      description: String(input.description || '').trim().slice(0, 600),
      phone: String(input.phone || '').trim().slice(0, 24),
      whatsapp: String(input.whatsapp || '').trim().slice(0, 24),
      email: String(input.email || '').trim().slice(0, 120),
      address: String(input.address || '').trim().slice(0, 160),
      city: String(input.city || '').trim().slice(0, 60),
      hours: String(input.hours || '').trim().slice(0, 80),
      website: normalizeUrl(input.website),
      facebook: normalizeUrl(input.facebook),
      instagram: normalizeUrl(input.instagram),
      maps: normalizeUrl(input.maps),
      services: cleanServices(input.services),
      photo: photo,
      cover: validImage(input.cover),
      ownerPhoto: validImage(input.ownerPhoto),
      paymentQr: validImage(input.paymentQr),
      paymentLabel: ['eSewa', 'Khalti', 'FonePay', 'Bank QR', 'Other'].indexOf(input.paymentLabel) >= 0
        ? input.paymentLabel : 'eSewa',
      established: String(input.established || '').trim().slice(0, 20),
      languages: String(input.languages || '').trim().slice(0, 120),
      areas: String(input.areas || '').trim().slice(0, 200),
      delivery: !!input.delivery,
      offer: String(input.offer || '').trim().slice(0, 160),
      servicesDetailed: parseServiceLines(input.servicesDetailed),
      tiktok: normalizeUrl(input.tiktok),
      youtube: normalizeUrl(input.youtube),
      linkedin: normalizeUrl(input.linkedin),
      enquiry: ['whatsapp', 'call', 'email'].indexOf(input.enquiry) >= 0 ? input.enquiry : 'whatsapp',
      verified: !!input.verified && !input.sample,
      fontStyle: FONT_STYLES.indexOf(input.fontStyle) >= 0 ? input.fontStyle : 'serif',
      logoPos: LOGO_POSITIONS.indexOf(input.logoPos) >= 0 ? input.logoPos : 'left',
      template: template,
      accent: accent,
      status: ['pending', 'approved', 'rejected'].indexOf(input.status) >= 0 ? input.status : 'pending',
      featured: !!input.featured,
      sample: !!input.sample,
      createdAt: input.createdAt || new Date().toISOString(),
      updatedAt: input.updatedAt || new Date().toISOString()
    };
  }

  function validateBusiness(b) {
    var errors = [];
    if (!b.name || b.name.length < 2) errors.push('Business name is required.');
    if (!b.owner) errors.push('Contact person is required.');
    if (!b.phone || !isValidPhoneNP(b.phone)) errors.push('Enter a valid Nepal phone number (e.g. 9841234567).');
    if (b.whatsapp && !isValidPhoneNP(b.whatsapp)) errors.push('WhatsApp number looks invalid.');
    if (b.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) errors.push('Email address looks invalid.');
    if (!b.address) errors.push('Address is required.');
    if (!b.city) errors.push('City is required.');
    ['website','facebook','instagram','tiktok','youtube','linkedin','maps'].forEach(function (k) {
      if (b[k] && !/^https?:\/\/[^\s]+\.[^\s]+$/.test(b[k])) errors.push('The ' + k + ' link looks invalid.');
    });
    return errors;
  }

  function findDuplicate(records, candidate) {
    var phone = phoneDigits(candidate.phone);
    var name = candidate.name.trim().toLowerCase();
    return records.find(function (r) {
      return r.id !== candidate.id &&
        ((phone && phoneDigits(r.phone) === phone) || r.name.trim().toLowerCase() === name);
    }) || null;
  }

  /* --- Shareable card link / QR payload ---
     Compact keys keep the QR code scannable. The photo data URL is only
     included when tiny; otherwise the card shows initials/logo placeholder
     and the QR stays light. Production short URLs (/b/slug) come with
     the backend phase — see README. */
  var COMPACT_KEYS = {
    id: 'i', name: 'n', owner: 'o', category: 'c', tagline: 't',
    description: 'd', phone: 'p', whatsapp: 'w', email: 'e', address: 'a',
    city: 'y', hours: 'h', website: 's', facebook: 'f', instagram: 'g',
    maps: 'm', services: 'v', photo: 'x', template: 'k', accent: 'z',
    established: 'j', languages: 'l', areas: 'r', delivery: 'q', offer: 'u',
    servicesDetailed: 'sv', tiktok: 'tt', youtube: 'yt', linkedin: 'in',
    enquiry: 'eq', verified: 'vf', paymentLabel: 'pl', fontStyle: 'fs', logoPos: 'lp'
  };
  function compactRecord(record, includePhoto) {
    var slim = sanitizeRecord(record);
    var out = {};
    Object.keys(COMPACT_KEYS).forEach(function (key) {
      var value = slim[key];
      if (key === 'photo' && !includePhoto) return;
      if (value === '' || value == null || value === false) return;
      if (key === 'paymentLabel' && value === 'eSewa') return;
      if (key === 'enquiry' && value === 'whatsapp') return;
      if (key === 'fontStyle' && value === 'serif') return;
      if (key === 'logoPos' && value === 'left') return;
      if (Array.isArray(value) && !value.length) return;
      out[COMPACT_KEYS[key]] = value;
    });
    return out;
  }
  function expandRecord(obj) {
    if (!obj || typeof obj !== 'object') return null;
    if (obj.name) return sanitizeRecord(obj); /* legacy full-key payload */
    var out = {};
    Object.keys(COMPACT_KEYS).forEach(function (key) {
      if (obj[COMPACT_KEYS[key]] != null) out[key] = obj[COMPACT_KEYS[key]];
    });
    return sanitizeRecord(out);
  }
  function encodeCard(record) {
    var includePhoto = !!(record && record.photo && record.photo.length < 900);
    var json = JSON.stringify(compactRecord(record, includePhoto));
    var b64;
    if (typeof Buffer !== 'undefined' && typeof window === 'undefined') {
      b64 = Buffer.from(json, 'utf8').toString('base64');
    } else {
      b64 = btoa(unescape(encodeURIComponent(json)));
    }
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeCard(code) {
    try {
      var b64 = String(code || '').replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      var json;
      if (typeof Buffer !== 'undefined' && typeof window === 'undefined') {
        json = Buffer.from(b64, 'base64').toString('utf8');
      } else {
        json = decodeURIComponent(escape(atob(b64)));
      }
      return expandRecord(JSON.parse(json));
    } catch (e) { return null; }
  }
  var CANONICAL_BASE = 'https://brishab7.github.io/card-sathi/';
  function cardLink(record, baseUrl) {
    /* QR codes must always open the virtual visiting card page, never a
       vCard/contact form. Use the published site as the base unless the
       app is already running on that exact published address, so printed
       QR cards work from any preview or local copy too. */
    var base = String(baseUrl || '').split('#')[0].split('?')[0];
    if (base.indexOf(CANONICAL_BASE) !== 0) base = CANONICAL_BASE;
    return base + '#/c/' + encodeCard(record);
  }

  function vcardEscape(v) {
    return String(v || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;')
      .replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }
  function makeVCard(b, profileUrl) {
    var lines = ['BEGIN:VCARD', 'VERSION:3.0',
      'FN:' + vcardEscape(b.owner || b.name),
      'ORG:' + vcardEscape(b.name),
      'TITLE:' + vcardEscape(b.tagline || b.category)];
    if (b.phone) lines.push('TEL;TYPE=CELL:' + vcardEscape(formatPhoneNP(b.phone).replace(/\s/g, '')));
    if (b.email) lines.push('EMAIL:' + vcardEscape(b.email));
    if (b.website) lines.push('URL:' + vcardEscape(b.website));
    if (profileUrl) lines.push('URL;TYPE=PROFILE:' + vcardEscape(profileUrl));
    var addr = [b.address, b.city].filter(Boolean).join(', ');
    if (addr) lines.push('ADR;TYPE=WORK:;;' + vcardEscape(addr) + ';;;Nepal');
    if (b.description) lines.push('NOTE:' + vcardEscape(b.description));
    lines.push('END:VCARD');
    return lines.join('\r\n');
  }

  var CSV_FIELDS = ['id', 'name', 'owner', 'category', 'tagline', 'phone', 'whatsapp',
    'email', 'address', 'city', 'hours', 'website', 'facebook', 'instagram', 'tiktok',
    'youtube', 'linkedin', 'maps', 'services', 'servicesDetailed', 'established',
    'languages', 'areas', 'delivery', 'offer', 'paymentLabel', 'hasPaymentQr',
    'enquiry', 'template', 'status', 'featured', 'verified', 'createdAt', 'updatedAt'];
  function csvCell(v) {
    var s = Array.isArray(v) ? v.join('; ') : String(v == null ? '' : v);
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function toCSV(records) {
    var rows = [CSV_FIELDS.join(',')];
    records.forEach(function (r) {
      var row = Object.assign({}, r, {
        hasPaymentQr: r.paymentQr ? 'yes' : 'no',
        servicesDetailed: formatServiceLines(r.servicesDetailed).replace(/\n/g, '; ')
      });
      rows.push(CSV_FIELDS.map(function (f) { return csvCell(row[f]); }).join(','));
    });
    return rows.join('\r\n');
  }

  var SAMPLES = [
    sanitizeRecord({
      id: 'sample-lakeside-cafe', sample: true, status: 'approved', featured: true,
      name: 'Lakeside Sample Cafe', owner: 'Sample Owner', category: 'Cafe',
      tagline: 'Serving coffee since 2026', city: 'Pokhara',
      description: 'Sample card. A cozy cafe for coffee, pastry and dessert by the lake.',
      phone: '9840000001', whatsapp: '9840000001', email: 'hello@example.com',
      address: 'Lakeside Road', hours: 'Daily 7 AM – 10 PM',
      services: ['Coffee', 'Pastry', 'Dessert', 'Brunch'],
      template: 'cafe-bistro', accent: '#e8a33d', established: '2026',
      languages: 'Nepali, English, Hindi', areas: 'Lakeside, Baidam, Damside', delivery: true,
      offer: 'Sample offer: 10% off first coffee',
      servicesDetailed: [{ name: 'Cappuccino', price: 'NPR 320' }, { name: 'Berry Dessert', price: 'NPR 420' }]
    }),
    sanitizeRecord({
      id: 'sample-himal-tours', sample: true, status: 'approved', featured: true,
      name: 'Himalayan Trails Tours', owner: 'Sample Guide', category: 'Hotel & Travel',
      tagline: 'Treks, tours and mountain stories', city: 'Pokhara',
      description: 'Sample card. Guided Annapurna treks and Pokhara day tours.',
      phone: '9850000002', whatsapp: '9850000002', email: 'tours@example.com',
      address: 'Lakeside, Ward 6', hours: 'Daily 8 AM – 8 PM',
      services: ['Trekking', 'Day Tours', 'Airport Pickup'],
      template: 'travel', accent: '#38bdf8', established: '2019',
      languages: 'Nepali, English', areas: 'Pokhara, Annapurna region',
      servicesDetailed: [{ name: 'Pokhara Day Tour', price: 'NPR 4,500' }]
    }),
    sanitizeRecord({
      id: 'sample-pixel-studio', sample: true, status: 'approved', featured: false,
      name: 'Pixel Studio', owner: 'Sample Designer', category: 'IT & Services',
      tagline: 'Websites that bring customers', city: 'Kathmandu',
      description: 'Sample card. Business websites, logos and social media design.',
      phone: '9860000003', whatsapp: '9860000003', email: 'studio@example.com',
      address: 'New Baneshwor', hours: 'Sun–Fri 10 AM – 6 PM',
      services: ['Web Design', 'Logo', 'Branding'],
      template: 'photo-studio', accent: '#e8a33d', established: '2023',
      languages: 'Nepali, English', areas: 'Kathmandu Valley, remote worldwide',
      servicesDetailed: [{ name: 'Business Website', price: 'NPR 25,000' }]
    })
  ];

  function storage() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; }
    catch (e) { return null; }
  }
  function loadRecords() {
    var s = storage(); if (!s) return [];
    try {
      var raw = JSON.parse(s.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(function (r) { return r && typeof r === 'object'; }).map(sanitizeRecord) : [];
    } catch (e) { return []; }
  }
  function saveRecords(records) {
    var s = storage(); if (!s) return false;
    try { s.setItem(STORAGE_KEY, JSON.stringify(records)); return true; }
    catch (e) { return false; }
  }
  function samplesHidden() {
    var s = storage();
    return !!(s && s.getItem(SAMPLES_HIDDEN_KEY) === '1');
  }
  function setSamplesHidden(hidden) {
    var s = storage(); if (s) s.setItem(SAMPLES_HIDDEN_KEY, hidden ? '1' : '0');
  }
  var VIEWS_KEY = 'cardsathi_views_v1';
  function loadViews() {
    var s = storage(); if (!s) return {};
    try { var v = JSON.parse(s.getItem(VIEWS_KEY) || '{}'); return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; } catch (e) { return {}; }
  }
  function incrementView(id) {
    var views = loadViews();
    views[id] = (views[id] || 0) + 1;
    var s = storage(); if (s) { try { s.setItem(VIEWS_KEY, JSON.stringify(views)); } catch (e) {} }
    return views[id];
  }
  function getViews(id) { return loadViews()[id] || 0; }

  function filterDirectory(records, f) {
    f = f || {};
    var q = String(f.q || '').trim().toLowerCase();
    var items = (records || []).filter(function (b) {
      var hay = [b.name, b.city, b.category, b.tagline, b.areas, (b.services || []).join(' '),
        formatServiceLines(b.servicesDetailed)].join(' ').toLowerCase();
      return (!f.category || f.category === 'all' || b.category === f.category) &&
        (!f.city || f.city === 'all' || b.city === f.city) &&
        (!f.service || f.service === 'all' || hay.indexOf(String(f.service).toLowerCase()) >= 0) &&
        (!f.openOnly || isOpenNow(b.hours, f.now) === true) &&
        (!q || hay.indexOf(q) >= 0);
    });
    if (f.sort === 'name') items.sort(function (a, b) { return a.name.localeCompare(b.name); });
    else if (f.sort === 'newest') items.sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
    else items.sort(function (a, b) { return (b.featured - a.featured) || (b.verified - a.verified) || a.name.localeCompare(b.name); });
    return items;
  }
  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
  }
  function isValidUrlInput(value) {
    var v = String(value || '').trim();
    if (!v || /\s/.test(v)) return false;
    return !!normalizeUrl(v) && /\./.test(v.replace(/^https?:\/\//i, '').split('/')[0]);
  }
  function searchSuggestions(records) {
    var seen = {}, out = [];
    (records || []).forEach(function (b) {
      [b.name, b.category, b.city].concat(b.services || [],
        (b.servicesDetailed || []).map(function (s) { return s.name; }))
        .forEach(function (v) {
          v = String(v || '').trim();
          var k = v.toLowerCase();
          if (v && !seen[k]) { seen[k] = 1; out.push(v); }
        });
    });
    return out.sort().slice(0, 60);
  }
  /* Drafts store text fields only (never photos) to keep localStorage small. */
  var DRAFT_FIELDS = ['name','owner','category','city','address','phone','whatsapp','tagline',
    'description','hours','email','website','maps','facebook','instagram','tiktok','youtube',
    'linkedin','services','servicesPriced','offer','areas','languages','established','enquiry',
    'accent','fontStyle','logoPos','paymentLabel'];
  function makeDraft(fields, template, step) {
    var clean = {};
    DRAFT_FIELDS.forEach(function (k) {
      if (fields && fields[k] != null) clean[k] = String(fields[k]).slice(0, 2000);
    });
    return JSON.stringify({ v: 1, fields: clean,
      template: TEMPLATES.some(function (t) { return t.id === template; }) ? template : 'midnight-gold',
      step: Math.min(5, Math.max(1, Number(step) || 1)), savedAt: new Date().toISOString() });
  }
  function parseDraft(json) {
    try {
      var d = JSON.parse(json || '');
      if (!d || d.v !== 1 || !d.fields || typeof d.fields !== 'object') return null;
      var clean = {};
      DRAFT_FIELDS.forEach(function (k) {
        if (typeof d.fields[k] === 'string') clean[k] = d.fields[k].slice(0, 2000);
      });
      if (!Object.keys(clean).some(function (k) { return clean[k].trim(); })) return null;
      return { fields: clean,
        template: TEMPLATES.some(function (t) { return t.id === d.template; }) ? d.template : 'midnight-gold',
        step: Math.min(5, Math.max(1, Number(d.step) || 1)) };
    } catch (e) { return null; }
  }
  function directoryRecords() {
    var approved = loadRecords().filter(function (r) { return r.status === 'approved'; });
    return (samplesHidden() ? [] : SAMPLES.slice()).concat(approved);
  }

  return {
    STORAGE_KEY: STORAGE_KEY, CATEGORIES: CATEGORIES, TEMPLATES: TEMPLATES,
    SAMPLES: SAMPLES, escapeHtml: escapeHtml, uid: uid, normalizeUrl: normalizeUrl,
    phoneDigits: phoneDigits, formatPhoneNP: formatPhoneNP,
    isValidPhoneNP: isValidPhoneNP, waNumber: waNumber, cleanServices: cleanServices,
    sanitizeRecord: sanitizeRecord, validateBusiness: validateBusiness,
    findDuplicate: findDuplicate, encodeCard: encodeCard, decodeCard: decodeCard,
    cardLink: cardLink, makeVCard: makeVCard, toCSV: toCSV,
    loadRecords: loadRecords, saveRecords: saveRecords,
    samplesHidden: samplesHidden, setSamplesHidden: setSamplesHidden,
    directoryRecords: directoryRecords, filterDirectory: filterDirectory,
    FONT_STYLES: FONT_STYLES, LOGO_POSITIONS: LOGO_POSITIONS, parseServiceLines: parseServiceLines,
    formatServiceLines: formatServiceLines, isOpenNow: isOpenNow,
    incrementView: incrementView, getViews: getViews, loadViews: loadViews,
    isValidEmail: isValidEmail, isValidUrlInput: isValidUrlInput,
    searchSuggestions: searchSuggestions, makeDraft: makeDraft, parseDraft: parseDraft
  };
});
