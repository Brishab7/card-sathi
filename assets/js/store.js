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
  /* CATEGORIES keeps every legacy value so existing saved cards and old
     share links always sanitize/filter correctly. New registrations only
     offer the de-duplicated REGISTRATION_CATEGORIES subset; directory
     filtering treats each alias group as equivalent, so a legacy "Cafe"
     card still appears under "Cafe & Restaurant". */
  var CATEGORIES = ['Cafe', 'Restaurant', 'Cafe & Restaurant', 'Hotel & Travel', 'Shop & Retail', 'Health & Pharmacy',
    'Beauty & Salon', 'Education', 'IT & Services', 'Construction', 'Transport', 'Other',
    'Hotel & Resort', 'Retail Shop', 'Photography Studio', 'Clinic & Healthcare', 'Real Estate',
    'Travel & Tourism', 'Education & Training', 'Professional Services'];
  var REGISTRATION_CATEGORIES = ['Cafe & Restaurant', 'Hotel & Resort', 'Retail Shop',
    'Beauty & Salon', 'Clinic & Healthcare', 'Photography Studio', 'Real Estate',
    'Travel & Tourism', 'Education & Training', 'IT & Services', 'Professional Services',
    'Construction', 'Transport', 'Other'];
  var CATEGORY_ALIAS_GROUPS = [
    ['Cafe', 'Restaurant', 'Cafe & Restaurant'],
    ['Hotel & Travel', 'Hotel & Resort'],
    ['Shop & Retail', 'Retail Shop'],
    ['Health & Pharmacy', 'Clinic & Healthcare'],
    ['Education', 'Education & Training']
  ];
  function categoryMatches(recordCategory, filterCategory) {
    if (!filterCategory || filterCategory === 'all') return true;
    if (recordCategory === filterCategory) return true;
    return CATEGORY_ALIAS_GROUPS.some(function (group) {
      return group.indexOf(recordCategory) >= 0 && group.indexOf(filterCategory) >= 0;
    });
  }
  /* Industry profiles drive which sections / catalogue / CTA a card shows.
     Every category maps to exactly one industry; unknown ones fall back to
     'professional'. */
  var INDUSTRY_PROFILES = [
    { id: 'restaurant', label: 'Cafe & Restaurant',
      sections: ['menu', 'gallery', 'offers', 'hours', 'reservation', 'delivery'],
      catalogueLabel: 'Menu', primaryCta: 'Reserve a Table' },
    { id: 'hotel', label: 'Hotel & Resort',
      sections: ['rooms', 'facilities', 'gallery', 'offers', 'hours', 'booking'],
      catalogueLabel: 'Rooms', primaryCta: 'Book a Room' },
    { id: 'retail', label: 'Retail Shop',
      sections: ['catalogue', 'offers', 'gallery', 'hours', 'whatsapp-order'],
      catalogueLabel: 'Catalogue', primaryCta: 'Order on WhatsApp' },
    { id: 'photography', label: 'Photography Studio',
      sections: ['portfolio', 'packages', 'gallery', 'offers', 'hours', 'booking'],
      catalogueLabel: 'Packages', primaryCta: 'Book a Shoot' },
    { id: 'clinic', label: 'Clinic & Healthcare',
      sections: ['services', 'doctors', 'gallery', 'hours', 'appointment'],
      catalogueLabel: 'Services', primaryCta: 'Book Appointment' },
    { id: 'salon', label: 'Beauty & Salon',
      sections: ['services', 'packages', 'gallery', 'offers', 'hours', 'appointment'],
      catalogueLabel: 'Services', primaryCta: 'Book Appointment' },
    { id: 'realestate', label: 'Real Estate',
      sections: ['catalogue', 'gallery', 'offers', 'hours', 'booking'],
      catalogueLabel: 'Listings', primaryCta: 'Book a Viewing' },
    { id: 'travel', label: 'Travel & Tourism',
      sections: ['packages', 'gallery', 'offers', 'hours', 'booking'],
      catalogueLabel: 'Tour Packages', primaryCta: 'Plan My Trip' },
    { id: 'education', label: 'Education & Training',
      sections: ['packages', 'gallery', 'offers', 'hours', 'appointment'],
      catalogueLabel: 'Courses', primaryCta: 'Enquire Now' },
    { id: 'professional', label: 'Professional Services',
      sections: ['services', 'gallery', 'offers', 'hours'],
      catalogueLabel: 'Services', primaryCta: 'Get a Quote' }
  ];
  var CATEGORY_INDUSTRY = {
    'Cafe': 'restaurant', 'Restaurant': 'restaurant', 'Cafe & Restaurant': 'restaurant',
    'Hotel & Resort': 'hotel', 'Hotel & Travel': 'hotel',
    'Shop & Retail': 'retail', 'Retail Shop': 'retail',
    'Photography Studio': 'photography',
    'Health & Pharmacy': 'clinic', 'Clinic & Healthcare': 'clinic',
    'Beauty & Salon': 'salon', 'Real Estate': 'realestate',
    'Travel & Tourism': 'travel',
    'Education': 'education', 'Education & Training': 'education',
    'IT & Services': 'professional', 'Professional Services': 'professional',
    'Construction': 'professional', 'Transport': 'professional', 'Other': 'professional'
  };
  function industryFor(category) {
    var id = CATEGORY_INDUSTRY[category] || 'professional';
    for (var i = 0; i < INDUSTRY_PROFILES.length; i++) {
      if (INDUSTRY_PROFILES[i].id === id) return INDUSTRY_PROFILES[i];
    }
    return INDUSTRY_PROFILES[INDUSTRY_PROFILES.length - 1];
  }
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
  /* Opening hours are Nepal business hours: always evaluate the instant
     in Asia/Kathmandu, never the viewer's device timezone. (This was the
     directory-vs-dashboard contradiction: app.js used device time while
     the dashboard used the Kathmandu schedule.) */
  function isOpenNow(hours, now) {
    var text = String(hours || '');
    var times = text.match(/\d{1,2}(?::\d{2})?\s*(?:AM|PM)/gi);
    if (!times || times.length < 2) return null;
    var days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    var kt = kathmanduParts(now);
    var today = days.indexOf(kt.day);
    var range = text.toLowerCase().match(/(sun|mon|tue|wed|thu|fri|sat)\s*[–—-]\s*(sun|mon|tue|wed|thu|fri|sat)/);
    function inRange(day) {
      if (!range) return true;
      var start = days.indexOf(range[1]), end = days.indexOf(range[2]);
      return start <= end ? (day >= start && day <= end) : (day >= start || day <= end);
    }
    var open = parseTime(times[0]), close = parseTime(times[1]);
    var cur = kt.minutes;
    if (close <= open) { /* overnight: evening belongs to today, early hours to yesterday */
      return (cur >= open && inRange(today)) ||
             (cur < close && inRange((today + 6) % 7));
    }
    return inRange(today) && cur >= open && cur < close;
  }
  /* THE single open/closed calculation for directory, profile and
     dashboard: structured schedule wins, hours text is the fallback. */
  function isOpenNowFor(b, now) {
    if (!b) return null;
    var open = isOpenNowSchedule(b.schedule, now);
    if (open === null) open = isOpenNow(b.hours, now);
    return open;
  }

  /* --- Next-gen record fields (all optional; old records get safe defaults) --- */
  function cleanText(v, cap) { return String(v == null ? '' : v).trim().slice(0, cap); }
  function cleanPrice(v) {
    var n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/[^0-9.]/g, ''));
    if (!isFinite(n) || n < 0) return 0;
    return Math.round(n * 100) / 100;
  }
  function itemId(v) { return cleanText(v, 60) || uid(); }
  function cleanProducts(value) {
    if (!Array.isArray(value)) return [];
    return value.filter(function (p) { return p && typeof p === 'object' && cleanText(p.name, 80); })
      .slice(0, 60).map(function (p, i) {
        return { id: itemId(p.id), name: cleanText(p.name, 80), desc: cleanText(p.desc, 300),
          price: cleanPrice(p.price), category: cleanText(p.category, 60),
          available: p.available !== false, featured: !!p.featured,
          discount: cleanText(p.discount, 40), photo: validImage(p.photo),
          order: isFinite(Number(p.order)) && p.order != null && p.order !== '' ? Math.round(Number(p.order)) : i };
      });
  }
  function cleanMenuItems(value) {
    if (!Array.isArray(value)) return [];
    return value.filter(function (m) { return m && typeof m === 'object' && cleanText(m.name, 80); })
      .slice(0, 80).map(function (m) {
        var spicy = Math.round(Number(m.spicy) || 0);
        return { id: itemId(m.id), name: cleanText(m.name, 80), desc: cleanText(m.desc, 300),
          price: cleanPrice(m.price), category: cleanText(m.category, 60),
          veg: ['veg', 'nonveg'].indexOf(m.veg) >= 0 ? m.veg : '',
          spicy: Math.min(3, Math.max(0, spicy)), popular: !!m.popular,
          available: m.available !== false, photo: validImage(m.photo) };
      });
  }
  var SCHEDULE_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  function validTime(v) {
    return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.trim()) ? v.trim() : '';
  }
  function timeToMinutes(v) { var p = v.split(':'); return Number(p[0]) * 60 + Number(p[1]); }
  /* {} means "no structured schedule set" (fall back to the hours text). */
  function sanitizeSchedule(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    var out = {};
    SCHEDULE_DAYS.forEach(function (day) {
      var d = value[day];
      if (!d || typeof d !== 'object') return;
      var periods = (Array.isArray(d.periods) ? d.periods : []).map(function (p) {
        var open, close;
        if (Array.isArray(p)) { open = validTime(p[0]); close = validTime(p[1]); }
        else if (p && typeof p === 'object') { open = validTime(p.open); close = validTime(p.close); }
        return open && close ? [open, close] : null;
      }).filter(Boolean).slice(0, 2);
      out[day] = { closed: !!d.closed, periods: periods };
    });
    if (value.tempClosed) out.tempClosed = true;
    var note = cleanText(value.holidayNote, 160);
    if (note) out.holidayNote = note;
    return out;
  }
  function validDate(v) {
    var s = cleanText(v, 10);
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '';
    var mo = Number(m[2]), da = Number(m[3]);
    if (mo < 1 || mo > 12 || da < 1 || da > 31) return '';
    var d = new Date(Date.UTC(Number(m[1]), mo - 1, da));
    return (d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === mo - 1 && d.getUTCDate() === da) ? s : '';
  }
  function cleanOffers(value) {
    if (!Array.isArray(value)) return [];
    return value.filter(function (o) { return o && typeof o === 'object' && cleanText(o.title, 100); })
      .slice(0, 20).map(function (o) {
        return { id: itemId(o.id), title: cleanText(o.title, 100), desc: cleanText(o.desc, 300),
          discount: cleanText(o.discount, 40), photo: validImage(o.photo),
          start: validDate(o.start), end: validDate(o.end), terms: cleanText(o.terms, 300) };
      });
  }
  function cleanReviews(value) {
    if (!Array.isArray(value)) return [];
    return value.filter(function (r) { return r && typeof r === 'object' && cleanText(r.name, 80); })
      .slice(0, 50).map(function (r) {
        var rating = Math.round(Number(r.rating) || 5);
        return { id: itemId(r.id), name: cleanText(r.name, 80),
          rating: Math.min(5, Math.max(1, rating)), text: cleanText(r.text, 500),
          date: validDate(r.date), response: cleanText(r.response, 300),
          reported: !!r.reported, hidden: !!r.hidden, demo: !!r.demo };
      });
  }
  var EDITOR_DEFAULTS = { fontSize: 'm', align: 'left', bg: '', buttonStyle: 'pill',
    borderStyle: 'none', displayMode: 'full',
    sections: { catalogue: true, menu: true, offers: true, reviews: true, gallery: true, hours: true } };
  function sanitizeEditor(value) {
    var e = (value && typeof value === 'object') ? value : {};
    var sec = (e.sections && typeof e.sections === 'object') ? e.sections : {};
    var sections = {};
    Object.keys(EDITOR_DEFAULTS.sections).forEach(function (k) { sections[k] = sec[k] !== false; });
    return {
      fontSize: ['s', 'm', 'l'].indexOf(e.fontSize) >= 0 ? e.fontSize : EDITOR_DEFAULTS.fontSize,
      align: ['left', 'center'].indexOf(e.align) >= 0 ? e.align : EDITOR_DEFAULTS.align,
      bg: /^#[0-9a-f]{6}$/i.test(e.bg || '') ? e.bg : '',
      buttonStyle: ['pill', 'rounded', 'square'].indexOf(e.buttonStyle) >= 0 ? e.buttonStyle : EDITOR_DEFAULTS.buttonStyle,
      borderStyle: ['none', 'thin', 'bold'].indexOf(e.borderStyle) >= 0 ? e.borderStyle : EDITOR_DEFAULTS.borderStyle,
      displayMode: ['compact', 'full'].indexOf(e.displayMode) >= 0 ? e.displayMode : EDITOR_DEFAULTS.displayMode,
      sections: sections
    };
  }
  function sanitizeVisibility(value) {
    var v = (value && typeof value === 'object') ? value : {};
    var out = {};
    ['phone', 'whatsapp', 'email', 'paymentQr', 'photos'].forEach(function (k) { out[k] = v[k] !== false; });
    return out;
  }
  /* rooms / doctors / packages share one simple shape. */
  function cleanListings(value) {
    if (!Array.isArray(value)) return [];
    return value.filter(function (x) { return x && typeof x === 'object' && cleanText(x.name, 80); })
      .slice(0, 20).map(function (x) {
        return { name: cleanText(x.name, 80), desc: cleanText(x.desc, 300), price: cleanPrice(x.price) };
      });
  }
  function cleanStringList(value, cap, itemCap) {
    if (!Array.isArray(value)) return [];
    return value.map(function (s) { return cleanText(s, itemCap); }).filter(Boolean).slice(0, cap);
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
      googleReview: normalizeUrl(input.googleReview),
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
      products: cleanProducts(input.products),
      menuItems: cleanMenuItems(input.menuItems),
      schedule: sanitizeSchedule(input.schedule),
      offersList: cleanOffers(input.offersList),
      reviews: cleanReviews(input.reviews),
      editor: sanitizeEditor(input.editor),
      visibility: sanitizeVisibility(input.visibility),
      gallery: (Array.isArray(input.gallery) ? input.gallery : [])
        .map(validImage).filter(Boolean).slice(0, 6),
      referralCode: cleanText(input.referralCode, 30),
      rooms: cleanListings(input.rooms),
      facilities: cleanStringList(input.facilities, 20, 80),
      doctors: cleanListings(input.doctors),
      packages: cleanListings(input.packages),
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
    ['website','facebook','instagram','tiktok','youtube','linkedin','maps','googleReview'].forEach(function (k) {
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
    enquiry: 'eq', verified: 'vf', paymentLabel: 'pl', fontStyle: 'fs', logoPos: 'lp',
    products: 'pr', menuItems: 'mu', schedule: 'sc', offersList: 'of', editor: 'ed',
    visibility: 'vs', rooms: 'rm', doctors: 'dr', packages: 'pk', facilities: 'fc',
    referralCode: 'rf', googleReview: 'gr'
    /* reviews + gallery deliberately have no compact key: they never travel
       in the QR payload (size / privacy), only in local records. */
  };
  function compactEditor(editor) {
    var out = {};
    Object.keys(EDITOR_DEFAULTS).forEach(function (k) {
      if (k === 'sections') return;
      if (editor[k] !== EDITOR_DEFAULTS[k]) out[k] = editor[k];
    });
    var sections = {};
    Object.keys(EDITOR_DEFAULTS.sections).forEach(function (k) {
      if (editor.sections[k] !== EDITOR_DEFAULTS.sections[k]) sections[k] = editor.sections[k];
    });
    if (Object.keys(sections).length) out.sections = sections;
    return out;
  }
  function compactVisibility(visibility) {
    var out = {};
    Object.keys(visibility).forEach(function (k) {
      if (visibility[k] !== true) out[k] = visibility[k];
    });
    return out;
  }
  /* --- QR payload v2 (2026-12-21 visual-QA fix) ---
     A rich card (menu + schedule + offers) used to encode a ~2,800-char
     link: the QR rendered as unscannable static. V2 shrinks it by:
       1. positional tuples for menu/products/offers/listings/services
          (item ids and photos never travel; ids are rebuilt on decode),
       2. schedule as a run-length string ("0700-2200*5;0800-2200;..."),
       3. omitting defaults (accent/template/category), whatsapp when it
          equals phone (w:0 means "explicitly blank"), the https://
          prefix on links, servicesDetailed when a menu is present and
          the offer line when offersList is present (both rebuilt),
       4. LZSS compression, marked with a "z2." prefix ("." cannot occur
          in a legacy base64url payload, so old links are unambiguous).
     If the link would still exceed ~1,000 chars, item descriptions/terms
     are dropped from the QR payload only (name/price/category/veg/spicy/
     popular stay; the local record is untouched), then a tiny embedded
     photo is dropped. Reviews/gallery still never travel.
     Backward compatibility: decodeCard accepts legacy full-key and
     compact-key payloads exactly as before. New payloads need this
     version of the site to open fully, so publish before printing QRs
     generated by it; already-printed old QRs keep working. */
  function trimTuple(tuple, minLength) {
    var t = tuple.slice();
    while (t.length > (minLength || 1) &&
           (t[t.length - 1] === '' || t[t.length - 1] === 0 || t[t.length - 1] == null)) t.pop();
    return t;
  }
  function compactSchedule(schedule) {
    var s = sanitizeSchedule(schedule);
    var hasDays = SCHEDULE_DAYS.some(function (d) { return !!s[d]; });
    if (!hasDays && !s.tempClosed && !s.holidayNote) return '';
    var parts = SCHEDULE_DAYS.map(function (day) {
      var d = s[day];
      if (!d) return '';
      if (d.closed || !d.periods.length) return 'x';
      return d.periods.map(function (p) {
        return p[0].replace(':', '') + '-' + p[1].replace(':', '');
      }).join(',');
    });
    var rle = [], run = 1;
    for (var i = 1; i <= parts.length; i++) {
      if (parts[i] === parts[i - 1]) run++;
      else { rle.push(run > 1 ? parts[i - 1] + '*' + run : parts[i - 1]); run = 1; }
    }
    return (s.tempClosed ? '!' : '') + rle.join(';') +
      (s.holidayNote ? '|' + s.holidayNote : '');
  }
  function expandSchedule(value) {
    if (typeof value !== 'string') return value; /* legacy object form */
    var out = {}, text = value;
    var bar = text.indexOf('|');
    if (bar >= 0) { out.holidayNote = text.slice(bar + 1); text = text.slice(0, bar); }
    if (text.charAt(0) === '!') { out.tempClosed = true; text = text.slice(1); }
    var parts = [];
    text.split(';').forEach(function (part) {
      var m = part.match(/^(.*)\*(\d+)$/);
      var n = m ? Math.min(7, Number(m[2])) : 1;
      for (var i = 0; i < n && parts.length < 7; i++) parts.push(m ? m[1] : part);
    });
    SCHEDULE_DAYS.forEach(function (day, i) {
      var part = parts[i];
      if (part == null || part === '') return;
      if (part === 'x') { out[day] = { closed: true, periods: [] }; return; }
      var periods = part.split(',').map(function (p) {
        var m = p.match(/^(\d{2})(\d{2})-(\d{2})(\d{2})$/);
        return m ? [m[1] + ':' + m[2], m[3] + ':' + m[4]] : null;
      }).filter(Boolean);
      out[day] = { closed: false, periods: periods };
    });
    return out;
  }
  function compactRecord(record, includePhoto, dropItemText) {
    var slim = sanitizeRecord(record);
    var out = { '2': 1 }; /* v2 marker: distinguishes rebuilt fields from legacy payloads */
    Object.keys(COMPACT_KEYS).forEach(function (key) {
      var value = slim[key];
      if (key === 'photo' && !includePhoto) return;
      if (key === 'whatsapp') {
        if (value === slim.phone && value) return; /* rebuilt from phone */
        if (!value) { out[COMPACT_KEYS[key]] = 0; return; } /* explicitly blank */
      }
      if (key === 'accent' && value === '#e8a33d') return;
      if (key === 'template' && value === 'midnight-gold') return;
      if (key === 'category' && value === 'Other') return;
      if (['website', 'facebook', 'instagram', 'maps', 'tiktok', 'youtube', 'linkedin', 'googleReview'].indexOf(key) >= 0)
        value = value.replace(/^https:\/\//, '');
      if (key === 'servicesDetailed' && slim.menuItems.length) return; /* rebuilt from menu */
      if (key === 'offer' && slim.offersList.length) return; /* rebuilt from first offer */
      if (key === 'menuItems') value = value.map(function (m) {
        return trimTuple([m.name, m.price, m.category,
          m.veg === 'veg' ? 1 : m.veg === 'nonveg' ? 2 : 0, m.spicy,
          m.popular ? 1 : 0, dropItemText ? '' : m.desc,
          m.available === false ? 0 : ''], m.available === false ? 8 : 1);
      });
      else if (key === 'products') value = value.map(function (p, i) {
        var t = [p.name, p.price, p.category, dropItemText ? '' : p.desc, p.discount,
          (p.featured ? 1 : 0) | (p.available === false ? 2 : 0)];
        if (p.order !== i) t.push(p.order);
        return trimTuple(t, p.order !== i ? 7 : 1);
      });
      else if (key === 'offersList') value = value.map(function (o) {
        return trimTuple([o.title, o.discount, o.start, o.end,
          dropItemText ? '' : o.desc, dropItemText ? '' : o.terms]);
      });
      else if (key === 'rooms' || key === 'doctors' || key === 'packages')
        value = value.map(function (x) {
          return trimTuple([x.name, x.price, dropItemText ? '' : x.desc]);
        });
      else if (key === 'servicesDetailed')
        value = value.map(function (s) { return trimTuple([s.name, s.price]); });
      else if (key === 'schedule') value = compactSchedule(value);
      else if (key === 'editor') value = compactEditor(value);
      else if (key === 'visibility') value = compactVisibility(value);
      if (value === '' || value == null || value === false) return;
      if (key === 'paymentLabel' && value === 'eSewa') return;
      if (key === 'enquiry' && value === 'whatsapp') return;
      if (key === 'fontStyle' && value === 'serif') return;
      if (key === 'logoPos' && value === 'left') return;
      if (Array.isArray(value) && !value.length) return;
      if (value && typeof value === 'object' && !Array.isArray(value) && !Object.keys(value).length) return;
      out[COMPACT_KEYS[key]] = value;
    });
    return out;
  }
  function expandTuples(out) {
    function isTupleList(list) {
      return Array.isArray(list) && list.length && Array.isArray(list[0]);
    }
    if (isTupleList(out.menuItems)) out.menuItems = out.menuItems.map(function (t, i) {
      return { id: 'm' + i, name: t[0], price: t[1], category: t[2] || '',
        veg: t[3] === 1 ? 'veg' : t[3] === 2 ? 'nonveg' : '', spicy: t[4] || 0,
        popular: !!t[5], desc: t[6] || '', available: t[7] !== 0 };
    });
    if (isTupleList(out.products)) out.products = out.products.map(function (t, i) {
      return { id: 'p' + i, name: t[0], price: t[1], category: t[2] || '',
        desc: t[3] || '', discount: t[4] || '', featured: !!((t[5] || 0) & 1),
        available: !((t[5] || 0) & 2), order: t[6] == null ? i : t[6] };
    });
    if (isTupleList(out.offersList)) out.offersList = out.offersList.map(function (t, i) {
      return { id: 'o' + i, title: t[0], discount: t[1] || '', start: t[2] || '',
        end: t[3] || '', desc: t[4] || '', terms: t[5] || '' };
    });
    ['rooms', 'doctors', 'packages'].forEach(function (key) {
      if (isTupleList(out[key])) out[key] = out[key].map(function (t) {
        return { name: t[0], price: t[1], desc: t[2] || '' };
      });
    });
    if (isTupleList(out.servicesDetailed))
      out.servicesDetailed = out.servicesDetailed.map(function (t) {
        return { name: t[0], price: t[1] || '' };
      });
    if (typeof out.schedule === 'string') out.schedule = expandSchedule(out.schedule);
    return out;
  }
  function expandRecord(obj, isV2) {
    if (!obj || typeof obj !== 'object') return null;
    if (obj.name) return sanitizeRecord(obj); /* legacy full-key payload */
    var out = {};
    Object.keys(COMPACT_KEYS).forEach(function (key) {
      if (obj[COMPACT_KEYS[key]] != null) out[key] = obj[COMPACT_KEYS[key]];
    });
    expandTuples(out);
    if (isV2 || obj['2'] === 1) {
      if (out.whatsapp === 0) out.whatsapp = '';
      else if (out.whatsapp == null && out.phone) out.whatsapp = out.phone;
      if (!out.servicesDetailed && Array.isArray(out.menuItems) && out.menuItems.length)
        out.servicesDetailed = out.menuItems.map(function (m) {
          return { name: m.name, price: m.price ? 'NPR ' + m.price : '' };
        });
      if (!out.offer && Array.isArray(out.offersList) && out.offersList.length)
        out.offer = out.offersList[0].title;
    }
    return sanitizeRecord(out);
  }
  /* Minimal LZSS over UTF-8 bytes. Token stream: control <128 = literal
     run of control+1 bytes; control >=128 = match of (control&127)+3
     bytes at the following 16-bit big-endian back-offset. */
  function utf8Bytes(text) {
    if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(text));
    var bin = unescape(encodeURIComponent(text)), out = [];
    for (var i = 0; i < bin.length; i++) out.push(bin.charCodeAt(i));
    return out;
  }
  function bytesToUtf8(bytes) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(new Uint8Array(bytes));
    var bin = '';
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return decodeURIComponent(escape(bin));
  }
  function lzCompress(bytes) {
    var out = [], table = {}, i = 0, litStart = 0;
    function keyAt(pos) { return (bytes[pos] << 16) | (bytes[pos + 1] << 8) | bytes[pos + 2]; }
    function remember(pos) {
      if (pos + 2 >= bytes.length) return;
      var k = keyAt(pos);
      (table[k] = table[k] || []).push(pos);
    }
    function flushLiterals(end) {
      while (litStart < end) {
        var n = Math.min(128, end - litStart);
        out.push(n - 1);
        for (var k = 0; k < n; k++) out.push(bytes[litStart + k]);
        litStart += n;
      }
    }
    while (i < bytes.length) {
      var bestLen = 0, bestOff = 0;
      if (i + 2 < bytes.length) {
        var cand = table[keyAt(i)] || [];
        for (var ci = cand.length - 1; ci >= 0 && ci >= cand.length - 8; ci--) {
          var pos = cand[ci], off = i - pos;
          if (off <= 0 || off > 65535) continue;
          var len = 0;
          while (i + len < bytes.length && len < 130 && bytes[pos + len] === bytes[i + len]) len++;
          if (len > bestLen) { bestLen = len; bestOff = off; }
        }
      }
      if (bestLen >= 4) {
        flushLiterals(i);
        out.push(0x80 | (bestLen - 3), (bestOff >> 8) & 255, bestOff & 255);
        for (var m = 0; m < bestLen; m++) remember(i + m);
        i += bestLen; litStart = i;
      } else { remember(i); i++; }
    }
    flushLiterals(bytes.length);
    return out;
  }
  function lzDecompress(bytes) {
    var out = [], i = 0;
    while (i < bytes.length) {
      var control = bytes[i++];
      if (control < 128) {
        var n = control + 1;
        if (i + n > bytes.length) throw new Error('truncated payload');
        for (var k = 0; k < n; k++) out.push(bytes[i++]);
      } else {
        if (i + 2 > bytes.length) throw new Error('truncated payload');
        var len = (control & 127) + 3;
        var off = (bytes[i] << 8) | bytes[i + 1]; i += 2;
        if (!off || off > out.length) throw new Error('bad payload offset');
        var start = out.length - off;
        for (var j = 0; j < len; j++) out.push(out[start + j]);
      }
      if (out.length > 262144) throw new Error('payload too large');
    }
    return out;
  }
  function bytesToBase64Url(bytes) {
    var b64;
    if (typeof Buffer !== 'undefined' && typeof window === 'undefined') {
      b64 = Buffer.from(bytes).toString('base64');
    } else {
      var bin = '';
      for (var i = 0; i < bytes.length; i += 8192)
        bin += String.fromCharCode.apply(null, bytes.slice(i, i + 8192));
      b64 = btoa(bin);
    }
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function base64UrlToBytes(code) {
    var b64 = String(code || '').replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    if (typeof Buffer !== 'undefined' && typeof window === 'undefined')
      return Array.from(Buffer.from(b64, 'base64'));
    var bin = atob(b64), out = [];
    for (var i = 0; i < bin.length; i++) out.push(bin.charCodeAt(i));
    return out;
  }
  function encodeCard(record) {
    var includePhoto = !!(record && record.photo && record.photo.length < 900);
    var variants = [
      { photo: includePhoto, dropItemText: false },
      { photo: includePhoto, dropItemText: true },
      { photo: false, dropItemText: true }
    ];
    var best = null;
    for (var v = 0; v < variants.length; v++) {
      var json = JSON.stringify(compactRecord(record, variants[v].photo, variants[v].dropItemText));
      var plain = bytesToBase64Url(utf8Bytes(json));
      var packed = 'z2.' + bytesToBase64Url(lzCompress(utf8Bytes(json)));
      var candidate = packed.length < plain.length ? packed : plain;
      if (!best || candidate.length < best.length) best = candidate;
      /* ~1,000-char full link (42-char base + "#/c/") stays scannable. */
      if (candidate.length <= 950) return candidate;
    }
    return best;
  }
  function decodeCard(code) {
    try {
      var text = String(code || '');
      if (text.indexOf('z2.') === 0) {
        var json = bytesToUtf8(lzDecompress(base64UrlToBytes(text.slice(3))));
        return expandRecord(JSON.parse(json), true);
      }
      return expandRecord(JSON.parse(bytesToUtf8(base64UrlToBytes(text))), false);
    } catch (e) { return null; }
  }
  var CANONICAL_BASE = 'https://brishab7.github.io/card-sathi/';
  function canonicalBase(baseUrl) {
    /* QR codes must always open the virtual visiting card page, never a
       vCard/contact form. Use the published site as the base unless the
       app is already running on that exact published address, so printed
       QR cards work from any preview or local copy too. */
    var base = String(baseUrl || '').split('#')[0].split('?')[0];
    if (base.indexOf(CANONICAL_BASE) !== 0) base = CANONICAL_BASE;
    return base;
  }
  function cardLink(record, baseUrl) {
    return canonicalBase(baseUrl) + '#/c/' + encodeCard(record);
  }
  /* mode: 'profile' (#/c/), 'menu' (#/m/), 'catalogue' (#/p/). */
  function cardLinkMode(record, mode, baseUrl) {
    var route = mode === 'menu' ? '#/m/' : mode === 'catalogue' ? '#/p/' : '#/c/';
    return canonicalBase(baseUrl) + route + encodeCard(record);
  }
  function linkSizeWarning(link) {
    var len = String(link || '').length;
    if (len <= 1200) return '';
    return 'This QR link is ' + len + ' characters — very long links make dense QR codes ' +
      'that some phones struggle to scan. Shorten the description or remove some ' +
      'products/menu items before printing.';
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
    'youtube', 'linkedin', 'maps', 'googleReview', 'services', 'servicesDetailed', 'established',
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
      servicesDetailed: [{ name: 'Cappuccino', price: 'NPR 320' }, { name: 'Berry Dessert', price: 'NPR 420' }],
      menuItems: [
        { id: 'sample-menu-cappuccino', name: 'Cappuccino', desc: 'Sample menu item — espresso with steamed milk foam.',
          price: 320, category: 'Coffee', veg: 'veg', spicy: 0, popular: true, available: true },
        { id: 'sample-menu-momo', name: 'Chicken Momo', desc: 'Sample menu item — steamed dumplings with spicy achar.',
          price: 280, category: 'Snacks', veg: 'nonveg', spicy: 2, popular: true, available: true },
        { id: 'sample-menu-thakali', name: 'Veg Thakali Set', desc: 'Sample menu item — dal, rice, seasonal tarkari and achar.',
          price: 450, category: 'Meals', veg: 'veg', spicy: 1, popular: false, available: true },
        { id: 'sample-menu-dessert', name: 'Berry Dessert', desc: 'Sample menu item — seasonal berry dessert cup.',
          price: 420, category: 'Dessert', veg: 'veg', spicy: 0, popular: false, available: true }
      ],
      products: [
        { id: 'sample-product-beans', name: 'House Coffee Beans 250g', desc: 'Sample product — take-home roasted beans.',
          price: 850, category: 'Retail', available: true, featured: true, discount: '10% off', order: 0 }
      ],
      offersList: [
        { id: 'sample-offer-coffee', title: 'Sample Offer: 10% Off First Coffee',
          desc: 'Demo offer on this sample card.', discount: '10% off', start: '', end: '',
          terms: 'Sample terms — demo only, not a real offer.' }
      ],
      schedule: {
        mon: { closed: false, periods: [['07:00', '22:00']] },
        tue: { closed: false, periods: [['07:00', '22:00']] },
        wed: { closed: false, periods: [['07:00', '22:00']] },
        thu: { closed: false, periods: [['07:00', '22:00']] },
        fri: { closed: false, periods: [['07:00', '22:00']] },
        sat: { closed: false, periods: [['08:00', '22:00']] },
        sun: { closed: false, periods: [['07:00', '22:00']] }
      },
      reviews: [
        { id: 'sample-review-cafe-1', name: 'Demo Customer', rating: 5, demo: true,
          text: 'Demo review — this is sample content, not a real customer review.' },
        { id: 'sample-review-cafe-2', name: 'Demo Visitor', rating: 4, demo: true,
          text: 'Demo review — sample cards show how reviews will look.' }
      ]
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
      servicesDetailed: [{ name: 'Pokhara Day Tour', price: 'NPR 4,500' }],
      packages: [
        { name: 'Pokhara Day Tour', desc: 'Sample package — lake, caves and viewpoint in one day.', price: 4500 },
        { name: 'Annapurna Base Camp Trek', desc: 'Sample package — guided multi-day trek with permits.', price: 65000 }
      ],
      facilities: ['Licensed guides', 'Airport pickup', 'Hotel booking help', 'Permit arrangement'],
      reviews: [
        { id: 'sample-review-tours-1', name: 'Demo Customer', rating: 5, demo: true,
          text: 'Demo review — this is sample content, not a real customer review.' },
        { id: 'sample-review-tours-2', name: 'Demo Visitor', rating: 5, demo: true,
          text: 'Demo review — sample cards show how reviews will look.' }
      ]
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
      servicesDetailed: [{ name: 'Business Website', price: 'NPR 25,000' }],
      packages: [
        { name: 'Business Website', desc: 'Sample package — website with contact and WhatsApp buttons.', price: 25000 },
        { name: 'Logo & Branding', desc: 'Sample package — logo, colours and social media kit.', price: 12000 }
      ],
      reviews: [
        { id: 'sample-review-studio-1', name: 'Demo Customer', rating: 5, demo: true,
          text: 'Demo review — this is sample content, not a real customer review.' },
        { id: 'sample-review-studio-2', name: 'Demo Visitor', rating: 4, demo: true,
          text: 'Demo review — sample cards show how reviews will look.' }
      ]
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
      var itemNames = (b.products || []).concat(b.menuItems || [], b.rooms || [],
        b.doctors || [], b.packages || []).map(function (x) { return x.name; }).join(' ');
      var hay = [b.name, b.city, b.category, b.tagline, b.areas, (b.services || []).join(' '),
        formatServiceLines(b.servicesDetailed), itemNames,
        (b.offersList || []).map(function (o) { return o.title; }).join(' ')
      ].join(' ').toLowerCase();
      var open = isOpenNowFor(b, f.now);
      return categoryMatches(b.category, f.category) &&
        (!f.city || f.city === 'all' || b.city === f.city) &&
        (!f.service || f.service === 'all' || hay.indexOf(String(f.service).toLowerCase()) >= 0) &&
        (!f.openOnly || open === true) &&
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
        (b.servicesDetailed || []).map(function (s) { return s.name; }),
        (b.products || []).map(function (s) { return s.name; }),
        (b.menuItems || []).map(function (s) { return s.name; }))
        .forEach(function (v) {
          v = String(v || '').trim();
          var k = v.toLowerCase();
          if (v && !seen[k]) { seen[k] = 1; out.push(v); }
        });
    });
    return out.sort().slice(0, 100);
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

  /* --- Next-gen helpers --- */
  function formatNPR(n) {
    var value = cleanPrice(n);
    return 'NPR ' + Math.round(value).toLocaleString('en-US');
  }
  function profileCompleteness(b) {
    b = b || {};
    var scheduleSet = !!(b.schedule && typeof b.schedule === 'object' &&
      Object.keys(sanitizeSchedule(b.schedule)).length);
    var items = [
      { label: 'Business name', done: !!cleanText(b.name, 80), tip: 'Add your business name.' },
      { label: 'Logo / photo', done: !!validImage(b.photo), tip: 'Add a logo or profile photo.' },
      { label: 'Cover photo', done: !!validImage(b.cover), tip: 'Add a cover photo to stand out.' },
      { label: 'Description', done: !!cleanText(b.description, 600), tip: 'Write a short description of your business.' },
      { label: 'Contact details', done: !!(cleanText(b.phone, 24) || cleanText(b.email, 120)),
        tip: 'Add a phone number or email so customers can reach you.' },
      { label: 'Opening hours', done: scheduleSet || !!cleanText(b.hours, 80),
        tip: 'Add opening hours so customers know when you are open.' },
      { label: 'Social links', done: !!(b.facebook || b.instagram || b.tiktok || b.youtube || b.linkedin),
        tip: 'Link Facebook, Instagram or another social profile.' },
      { label: 'Products / menu', done: !!((b.products || []).length || (b.menuItems || []).length),
        tip: 'Add products or menu items with prices.' },
      { label: 'Services', done: !!((b.services || []).length || (b.servicesDetailed || []).length),
        tip: 'List the services you offer.' },
      { label: 'Gallery photos', done: !!((b.gallery || []).filter(validImage).length),
        tip: 'Add gallery photos of your place or work.' }
    ];
    var doneCount = items.filter(function (i) { return i.done; }).length;
    return { score: Math.round(doneCount / items.length * 100), items: items };
  }
  /* Kathmandu wall-clock parts for a Date, regardless of device timezone. */
  function kathmanduParts(now) {
    var d = now instanceof Date ? now : new Date(now == null ? Date.now() : now);
    if (isNaN(d.getTime())) d = new Date();
    var parts = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kathmandu', weekday: 'short',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(d).forEach(function (p) { parts[p.type] = p.value; });
    return { day: String(parts.weekday || '').toLowerCase().slice(0, 3),
      minutes: (Number(parts.hour) % 24) * 60 + Number(parts.minute),
      date: parts.year + '-' + parts.month + '-' + parts.day };
  }
  /* true/false when a structured schedule is set, null when it is not.
     Supports closed days, two periods a day and overnight periods
     (close <= open spills into the next morning). */
  function isOpenNowSchedule(schedule, now) {
    var s = sanitizeSchedule(schedule);
    var hasDays = SCHEDULE_DAYS.some(function (d) { return !!s[d]; });
    if (!hasDays && !s.tempClosed) return null;
    if (s.tempClosed) return false;
    var kt = kathmanduParts(now);
    var todayIdx = SCHEDULE_DAYS.indexOf(kt.day);
    var prev = s[SCHEDULE_DAYS[(todayIdx + 6) % 7]];
    if (prev && !prev.closed) {
      for (var i = 0; i < prev.periods.length; i++) {
        var po = timeToMinutes(prev.periods[i][0]), pc = timeToMinutes(prev.periods[i][1]);
        if (pc <= po && kt.minutes < pc) return true; /* overnight spill */
      }
    }
    var today = s[kt.day];
    if (!today || today.closed || !today.periods.length) return false;
    for (var j = 0; j < today.periods.length; j++) {
      var open = timeToMinutes(today.periods[j][0]), close = timeToMinutes(today.periods[j][1]);
      if (close > open) { if (kt.minutes >= open && kt.minutes < close) return true; }
      else if (kt.minutes >= open) return true; /* evening part of overnight */
    }
    return false;
  }
  function offerState(offer, now) {
    offer = offer || {};
    var today = kathmanduParts(now).date;
    var start = validDate(offer.start), end = validDate(offer.end);
    if (start && today < start) return 'upcoming';
    if (end && today > end) return 'expired';
    return 'active';
  }
  function filterItems(items, q, category) {
    var query = String(q || '').trim().toLowerCase();
    var cat = String(category || '').trim().toLowerCase();
    return (Array.isArray(items) ? items : []).map(function (item, i) { return { item: item, i: i }; })
      .filter(function (entry) {
        var item = entry.item || {};
        if (cat && cat !== 'all' && String(item.category || '').toLowerCase() !== cat) return false;
        if (!query) return true;
        return [item.name, item.desc, item.category].join(' ').toLowerCase().indexOf(query) >= 0;
      })
      .sort(function (a, b) {
        var ao = a.item && a.item.order != null ? Number(a.item.order) : a.i;
        var bo = b.item && b.item.order != null ? Number(b.item.order) : b.i;
        return (ao - bo) || (a.i - b.i);
      })
      .map(function (entry) { return entry.item; });
  }
  /* Deterministic referral code from business name + phone, e.g. CS-7K2PXA. */
  function referralCodeFor(b) {
    b = b || {};
    var seed = (cleanText(b.name, 80).toLowerCase() + '|' + phoneDigits(b.phone));
    var hash = 5381, out = '';
    var alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    for (var i = 0; i < 6; i++) {
      for (var j = 0; j < seed.length; j++) {
        hash = ((hash << 5) + hash + seed.charCodeAt(j) + i) >>> 0;
      }
      hash = (hash * 2654435761) >>> 0;
      out += alphabet[hash % alphabet.length];
    }
    return 'CS-' + out;
  }

  /* --- Enquiries (local demo storage until the backend phase) --- */
  var ENQUIRIES_KEY = 'cardsathi_enquiries_v1';
  function sanitizeEnquiry(input) {
    input = input || {};
    var created = input.createdAt && !isNaN(new Date(input.createdAt).getTime())
      ? new Date(input.createdAt).toISOString() : new Date().toISOString();
    return {
      id: cleanText(input.id, 60) || ('e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)),
      businessId: cleanText(input.businessId, 60),
      businessName: cleanText(input.businessName, 80),
      name: cleanText(input.name, 80),
      phone: cleanText(input.phone, 24),
      type: cleanText(input.type, 40) || 'general',
      message: cleanText(input.message, 500),
      contactMethod: ['whatsapp', 'call', 'email'].indexOf(input.contactMethod) >= 0
        ? input.contactMethod : 'whatsapp',
      read: !!input.read, done: !!input.done, createdAt: created, demo: true
    };
  }
  function loadEnquiries() {
    var s = storage(); if (!s) return [];
    try {
      var raw = JSON.parse(s.getItem(ENQUIRIES_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(function (e) { return e && typeof e === 'object'; }).map(sanitizeEnquiry) : [];
    } catch (e) { return []; }
  }
  function saveEnquiries(list) {
    var s = storage(); if (!s) return false;
    try {
      s.setItem(ENQUIRIES_KEY, JSON.stringify((Array.isArray(list) ? list : [])
        .slice(0, 200).map(sanitizeEnquiry)));
      return true;
    } catch (e) { return false; }
  }
  function addEnquiry(enquiry) {
    var clean = sanitizeEnquiry(enquiry);
    var list = loadEnquiries();
    list.unshift(clean);
    saveEnquiries(list);
    return clean;
  }
  function updateEnquiry(id, patch) {
    var list = loadEnquiries(), updated = null;
    list = list.map(function (e) {
      if (e.id !== id) return e;
      updated = sanitizeEnquiry(Object.assign({}, e, patch || {}, { id: e.id, createdAt: e.createdAt }));
      return updated;
    });
    if (updated) saveEnquiries(list);
    return updated;
  }
  function deleteEnquiry(id) {
    var list = loadEnquiries();
    var next = list.filter(function (e) { return e.id !== id; });
    if (next.length === list.length) return false;
    saveEnquiries(next);
    return true;
  }
  function exportData() {
    return JSON.stringify({ records: loadRecords(), enquiries: loadEnquiries(),
      exportedAt: new Date().toISOString() });
  }
  /* Replaces records + enquiries only when the whole payload validates. */
  function importData(json) {
    var data;
    try { data = typeof json === 'string' ? JSON.parse(json) : json; }
    catch (e) { return { ok: false, count: 0, error: 'Import file is not valid JSON.' }; }
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
        !Array.isArray(data.records) ||
        (data.enquiries != null && !Array.isArray(data.enquiries)) ||
        (data.exportedAt != null && typeof data.exportedAt !== 'string') ||
        !data.records.every(function (r) { return r && typeof r === 'object' && !Array.isArray(r); }) ||
        !(data.enquiries || []).every(function (e) { return e && typeof e === 'object' && !Array.isArray(e); })) {
      return { ok: false, count: 0, error: 'Import file does not look like a Card Sathi export.' };
    }
    if (!storage()) return { ok: false, count: 0, error: 'Storage is not available in this browser.' };
    var records = data.records.map(sanitizeRecord);
    var enquiries = (data.enquiries || []).map(sanitizeEnquiry);
    if (!saveRecords(records) || !saveEnquiries(enquiries)) {
      return { ok: false, count: 0, error: 'Could not save imported data (storage full?).' };
    }
    return { ok: true, count: records.length, error: '' };
  }

  return {
    STORAGE_KEY: STORAGE_KEY, CATEGORIES: CATEGORIES,
    REGISTRATION_CATEGORIES: REGISTRATION_CATEGORIES, categoryMatches: categoryMatches,
    TEMPLATES: TEMPLATES,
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
    formatServiceLines: formatServiceLines, isOpenNow: isOpenNow, isOpenNowFor: isOpenNowFor,
    incrementView: incrementView, getViews: getViews, loadViews: loadViews,
    isValidEmail: isValidEmail, isValidUrlInput: isValidUrlInput,
    searchSuggestions: searchSuggestions, makeDraft: makeDraft, parseDraft: parseDraft,
    INDUSTRY_PROFILES: INDUSTRY_PROFILES, industryFor: industryFor,
    formatNPR: formatNPR, profileCompleteness: profileCompleteness,
    isOpenNowSchedule: isOpenNowSchedule, offerState: offerState,
    filterItems: filterItems, referralCodeFor: referralCodeFor,
    cardLinkMode: cardLinkMode, linkSizeWarning: linkSizeWarning,
    ENQUIRIES_KEY: ENQUIRIES_KEY, sanitizeEnquiry: sanitizeEnquiry,
    loadEnquiries: loadEnquiries, saveEnquiries: saveEnquiries,
    addEnquiry: addEnquiry, updateEnquiry: updateEnquiry, deleteEnquiry: deleteEnquiry,
    exportData: exportData, importData: importData
  };
});
