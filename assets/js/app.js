/* Card Sathi public app: landing, live preview, registration, directory, card profile. */
(function () {
  'use strict';
  var S = window.CardSathi;
  var esc = S.escapeHtml;
  var $ = function (id) { return document.getElementById(id); };

  var state = { template: 'midnight-gold', photo: '', cover: '', ownerPhoto: '', paymentQr: '', current: null, formId: S.uid() };

  function initials(name) {
    return String(name || 'C').trim().split(/\s+/).slice(0, 2)
      .map(function (w) { return w[0]; }).join('').toUpperCase() || 'C';
  }

  function qrUrl(link) {
    return 'https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=4&data=' +
      encodeURIComponent(link);
  }

  function cardHtml(b, opts) {
    opts = opts || {};
    var link = opts.link || S.cardLink(b, location.href);
    var logo = b.photo
      ? '<img class="card-logo" src="' + esc(b.photo) + '" alt="">'
      : '<div class="card-logo" aria-hidden="true">' + esc(initials(b.name)) + '</div>';
    var services = (b.services || []).map(function (s) {
      return '<span>' + esc(s) + '</span>';
    }).join('');
    var front =
      '<article class="biz-card t-' + esc(b.template) + '" style="--accent:' + esc(b.accent) + '">' +
        '<span class="card-accent-bar"></span>' +
        (b.sample ? '<span class="card-sample">Sample</span>' : '') +
        '<div class="card-top">' + logo +
           '<span class="card-cat">' + esc(b.category) + '<br>' + esc(b.city) +
          (b.verified ? '<br>✓ Verified' : '') + '</span></div>' +
        '<div><div class="card-name">' + esc(b.name || 'Your Business') + '</div>' +
          (b.tagline ? '<div class="card-tagline">' + esc(b.tagline) + '</div>' : '') +
          (b.owner ? '<div class="card-owner">' + esc(b.owner) + '</div>' : '') + '</div>' +
        '<div class="card-bottom"><div class="card-contact">' +
          (b.phone ? '<b>Call</b> ' + esc(S.formatPhoneNP(b.phone)) + '<br>' : '') +
          (b.email ? esc(b.email) + '<br>' : '') +
          esc([b.address, b.city].filter(Boolean).join(', ')) +
        '</div>' +
        '<div class="card-qr"><span class="qr-loading">QR</span><img alt="QR code for this card" src="' +
          esc(qrUrl(link)) + '" onload="this.previousSibling.style.display=\'none\'" onerror="this.previousSibling.textContent=\'QR offline\'"></div>' +
        '</div></article>';
    if (!opts.flip) return front;
    var back =
      '<article class="biz-card t-' + esc(b.template) + '" style="--accent:' + esc(b.accent) + '">' +
        '<span class="card-accent-bar"></span>' +
        '<div><span class="card-cat">About us</span>' +
        '<div class="card-name" style="font-size:1.4rem;margin-top:6px">' + esc(b.name || 'Your Business') + '</div>' +
        (b.tagline ? '<div class="card-tagline">' + esc(b.tagline) + '</div>' : '') +
        (b.description ? '<p class="card-back-desc">' + esc(b.description) + '</p>' : '<p class="card-back-desc">Scan the QR code to open our digital visiting card.</p>') +
        (services ? '<div class="card-back-services">' + services + '</div>' : '') + '</div>' +
        '<div class="card-bottom"><div class="card-contact">' +
          (b.phone ? '<b>Call</b> ' + esc(S.formatPhoneNP(b.phone)) + '<br>' : '') +
          (b.email ? esc(b.email) + '<br>' : '') +
          (b.hours ? '<b>Open</b> ' + esc(b.hours) + '<br>' : '') +
          esc([b.address, b.city].filter(Boolean).join(', ')) +
        '</div><div class="card-qr"><span class="qr-loading">QR</span><img alt="QR code for this card" src="' +
          esc(qrUrl(link)) + '" onload="this.previousSibling.style.display=\'none\'" onerror="this.previousSibling.textContent=\'QR offline\'"></div></div>' +
      '</article>';
    return '<div class="flip-wrap" data-flip tabindex="0" role="button" aria-label="Flip card">' +
      '<div class="flip-inner"><div class="flip-face">' + front + '</div>' +
      '<div class="flip-face flip-back">' + back + '</div></div></div>';
  }

  function bindFlip(scope) {
    (scope || document).querySelectorAll('[data-flip]').forEach(function (el) {
      el.addEventListener('click', function () { el.classList.toggle('flipped'); });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.classList.toggle('flipped'); }
      });
    });
  }

  /* ---------- Hero + template showcase ---------- */
  var heroBiz = S.SAMPLES[0];
  $('heroCard').innerHTML = cardHtml(heroBiz, {});
  $('templateShowcase').innerHTML = S.TEMPLATES.map(function (t) {
    var demo = S.sanitizeRecord(Object.assign({}, heroBiz, {
      template: t.id, sample: false, name: 'Your Business', tagline: 'Your tagline here'
    }));
    return '<figure class="template-item">' + cardHtml(demo, {}) +
      '<figcaption>' + esc(t.name) + ' <span>— tap Create and make it yours</span></figcaption></figure>';
  }).join('');

  /* ---------- Form ---------- */
  var catSelect = $('f-category');
  catSelect.innerHTML = S.CATEGORIES.map(function (c) {
    return '<option>' + esc(c) + '</option>';
  }).join('');
  $('dirCategory').innerHTML = '<option value="all">All categories</option>' +
    S.CATEGORIES.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');

  $('templatePicker').innerHTML = S.TEMPLATES.map(function (t) {
    return '<button type="button" class="template-option' +
      (t.id === state.template ? ' selected' : '') + '" data-template="' + t.id +
      '" role="radio" aria-checked="' + (t.id === state.template) + '">' +
      '<div class="swatch swatch-' + t.id + '"></div>' + esc(t.name) + '</button>';
  }).join('');
  $('templatePicker').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-template]'); if (!btn) return;
    state.template = btn.dataset.template;
    document.querySelectorAll('.template-option').forEach(function (el) {
      var on = el.dataset.template === state.template;
      el.classList.toggle('selected', on);
      el.setAttribute('aria-checked', String(on));
    });
    updatePreview();
  });

  function readForm() {
    var v = function (id) { return $(id).value; };
    return S.sanitizeRecord({
      id: state.formId,
      name: v('f-name'), owner: v('f-owner'), category: v('f-category'),
      city: v('f-city'), tagline: v('f-tagline'), description: v('f-description'),
      phone: v('f-phone'), whatsapp: v('f-whatsapp') || v('f-phone'),
      email: v('f-email'), hours: v('f-hours'), address: v('f-address'),
      website: v('f-website'), maps: v('f-maps'), facebook: v('f-facebook'),
      instagram: v('f-instagram'), services: v('f-services'),
      photo: state.photo, cover: state.cover, ownerPhoto: state.ownerPhoto,
      paymentQr: state.paymentQr, paymentLabel: v('f-payment-label'),
      established: v('f-established'), languages: v('f-languages'),
      areas: v('f-areas'), delivery: $('f-delivery').checked,
      offer: v('f-offer'), servicesDetailed: v('f-services-priced'),
      tiktok: v('f-tiktok'), youtube: v('f-youtube'), linkedin: v('f-linkedin'),
      enquiry: v('f-enquiry'),
      template: state.template, accent: v('f-accent'),
      status: 'approved'
    });
  }

  function updatePreview() {
    var b = readForm();
    if (!b.name) b.name = 'Your Business';
    if (!b.tagline) b.tagline = 'Your tagline here';
    if (!b.city) b.city = 'Pokhara';
    $('livePreview').innerHTML = cardHtml(b, { flip: true });
    bindFlip($('livePreview'));
  }
  var previewTimer = null;
  function queuePreview() { clearTimeout(previewTimer); previewTimer = setTimeout(updatePreview, 450); }
  $('bizForm').addEventListener('input', queuePreview);
  $('bizForm').addEventListener('change', queuePreview);

  /* Images: validate + downscale (logo/owner 512px, cover 1024px, payment QR 800px) */
  function handleImage(inputId, stateKey, maxPx, previewId) {
    $(inputId).addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
        return showAlert('error', 'Please choose a PNG, JPG or WebP image.');
      }
      if (file.size > 5 * 1024 * 1024) {
        return showAlert('error', 'Image is larger than 5 MB. Please choose a smaller photo.');
      }
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        var scale = Math.min(1, maxPx / Math.max(img.width, img.height));
        var canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        state[stateKey] = canvas.toDataURL('image/jpeg', 0.85);
        URL.revokeObjectURL(url);
        if (previewId) {
          var prev = $(previewId);
          prev.src = state[stateKey]; prev.style.display = 'block';
        }
        updatePreview();
      };
      img.onerror = function () { showAlert('error', 'That image could not be read.'); };
      img.src = url;
    });
  }
  handleImage('f-photo', 'photo', 512, 'photoPreview');
  handleImage('f-cover', 'cover', 1024, null);
  handleImage('f-owner-photo', 'ownerPhoto', 512, null);
  handleImage('f-payment-qr', 'paymentQr', 800, null);

  function showAlert(type, msg) {
    $('formAlert').innerHTML = '<div class="alert alert-' + type + '" role="alert">' +
      esc(msg) + '</div>';
    $('formAlert').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  $('bizForm').addEventListener('submit', function (e) {
    e.preventDefault();
    if ($('f-website-check').value) return; /* honeypot: silent drop */
    if (!$('f-consent').checked) {
      return showAlert('error', 'Please tick the consent box so we can show your business details publicly.');
    }
    try {
      var last = Number(localStorage.getItem('cardsathi_last_submit') || 0);
      if (Date.now() - last < 20000) {
        return showAlert('warn', 'Please wait a few seconds before registering another business.');
      }
    } catch (err) {}
    var b = readForm();
    var errors = S.validateBusiness(b);
    if (errors.length) return showAlert('error', errors.join(' '));
    var records = S.loadRecords();
    var dup = S.findDuplicate(records, b);
    if (dup) {
      /* Re-registering the same business updates its card in place.
         No blocking popup, no duplicate directory entries. */
      b.id = dup.id;
      b.createdAt = dup.createdAt;
      b.updatedAt = new Date().toISOString();
      records = records.map(function (r) { return r.id === dup.id ? b : r; });
    } else {
      b.id = state.formId; /* same ID in preview QR, share link and saved record */
      b.createdAt = b.updatedAt = new Date().toISOString();
      records.push(b);
    }
    try { localStorage.setItem('cardsathi_last_submit', String(Date.now())); } catch (err) {}
    if (!S.saveRecords(records)) {
      return showAlert('error', 'Storage is full on this device. Try a smaller photo.');
    }
    var link = S.cardLink(b, location.href);
    var longWarn = link.length > 6000
      ? '<div class="alert alert-warn">Your share link is long because of the photo. It still works, but a smaller logo makes sharing easier.</div>' : '';
    $('successBox').innerHTML =
      '<div class="alert alert-ok"><strong>🎉 Your card is ready, ' + esc(b.owner) + '!</strong><br>' +
      'Your QR code and share link are ready. Your card is now listed in the directory on this device.</div>' + longWarn +
      '<div class="share-row"><input class="input" readonly value="' + esc(link) + '" aria-label="Your card link">' +
      '<button class="btn btn-solid btn-small" type="button" id="copyLinkBtn">Copy link</button>' +
      '<button class="btn btn-saffron btn-small" type="button" id="successQrBtn">⬇ Download QR Card</button>' +
      '<a class="btn btn-small" href="' + esc(link) + '">Open my card</a></div>' +
      '<div style="text-align:center;margin-top:14px"><img alt="QR code for your visiting card" width="220" height="220" style="background:#fff;padding:10px;border-radius:16px" src="' + esc(qrUrl(link)) + '"><p class="hint" style="margin-top:10px">Scan this QR code — it opens your virtual visiting card directly. Print the QR Card for your counter.</p></div>';
    $('copyLinkBtn').addEventListener('click', function () { copyText(link, this); });
    $('successQrBtn').addEventListener('click', function () { downloadQrCard(b, link); });
    showAlert('ok', dup ? 'Card updated successfully. Your QR code and share link are ready below.' : 'Card created successfully. Your QR code and share link are ready below.');
    renderDirectory();
  });

  function copyText(text, btn) {
    function done() { if (btn) { var t = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(function () { btn.textContent = t; }, 1800); } }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      ta.remove(); done();
    }
  }

  /* ---------- Directory ---------- */
  function renderDirectory() {
    var q = ($('dirSearch').value || '').trim().toLowerCase();
    var cat = $('dirCategory').value;
    var city = $('dirCity').value;
    var sort = $('dirSort').value;
    var openOnly = $('dirOpenNow').checked;
    var all = S.directoryRecords();
    var cities = Array.from(new Set(all.map(function (b) { return b.city; }).filter(Boolean))).sort();
    var currentCity = $('dirCity').value;
    $('dirCity').innerHTML = '<option value="all">All cities</option>' +
      cities.map(function (c) { return '<option' + (c === currentCity ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
    var items = all.filter(function (b) {
      var hay = [b.name, b.city, b.category, b.tagline, b.areas, (b.services || []).join(' '),
        S.formatServiceLines(b.servicesDetailed)].join(' ').toLowerCase();
      return (cat === 'all' || b.category === cat) &&
        (city === 'all' || b.city === city) &&
        (!openOnly || S.isOpenNow(b.hours) === true) &&
        (!q || hay.indexOf(q) >= 0);
    });
    if (sort === 'name') items.sort(function (a, b) { return a.name.localeCompare(b.name); });
    else if (sort === 'newest') items.sort(function (a, b) {
      return String(b.createdAt).localeCompare(String(a.createdAt)); });
    else items.sort(function (a, b) {
      return (b.featured - a.featured) || (b.verified - a.verified) || a.name.localeCompare(b.name); });
    $('dirGrid').innerHTML = items.map(function (b) {
      var link = S.cardLink(b, location.href);
      return '<div class="dir-item">' + cardHtml(b, { link: link }) +
        '<div class="dir-meta"><p>' + esc(b.city) + ' · ' + esc(b.category) +
        (S.isOpenNow(b.hours) === true ? ' · <span class="badge badge-approved">Open now</span>' : '') +
        (b.verified ? ' · <span class="badge badge-approved">✓ Verified</span>' : '') +
        (b.featured ? ' · <span class="badge badge-featured">Featured</span>' : '') + '</p>' +
        '<a class="btn btn-small" href="' + esc(link) + '">View card</a></div></div>';
    }).join('');
    $('dirEmpty').classList.toggle('hidden', items.length > 0);
  }
  $('dirSearch').addEventListener('input', renderDirectory);
  ['dirCategory', 'dirCity', 'dirSort', 'dirOpenNow'].forEach(function (id) {
    $(id).addEventListener('change', renderDirectory);
  });

  /* ---------- Card profile ---------- */
  function actionBtn(href, ico, label, external) {
    if (!href) return '';
    return '<a class="action-btn" href="' + esc(href) + '"' +
      (external ? ' target="_blank" rel="noopener"' : '') +
      '><span class="ico" aria-hidden="true">' + ico + '</span>' + esc(label) + '</a>';
  }

  function showProfile(b) {
    state.current = b;
    var link = S.cardLink(b, location.href);
    $('homeView').classList.add('hidden');
    $('profileView').classList.remove('hidden');
    document.title = b.name + ' — Card Sathi';
    $('profileCard').innerHTML = '<div class="print-area">' + cardHtml(b, { flip: true, link: link }) + '</div>' +
      '<p class="hint no-print" style="text-align:center;color:var(--muted);margin-top:12px">Tap the card to flip it</p>';
    bindFlip($('profileCard'));
    var wa = S.waNumber(b.whatsapp || b.phone);
    var maps = b.maps || ('https://maps.google.com/?q=' +
      encodeURIComponent([b.name, b.address, b.city, 'Nepal'].join(', ')));
    $('profileActions').innerHTML = '<div class="profile-actions no-print">' +
      actionBtn(b.phone ? 'tel:' + S.formatPhoneNP(b.phone).replace(/\s/g, '') : '', '📞', 'Call') +
      actionBtn(wa ? 'https://wa.me/' + wa + '?text=' + encodeURIComponent('Namaste ' + b.name + ', I found your card on Card Sathi.') : '', '💬', 'WhatsApp', true) +
      actionBtn(b.email ? 'mailto:' + b.email : '', '✉️', 'Email') +
      actionBtn(maps, '📍', 'Directions', true) +
      actionBtn(b.website, '🌐', 'Website', true) +
      actionBtn(b.facebook, '👍', 'Facebook', true) +
      actionBtn(b.instagram, '📸', 'Instagram', true) +
      actionBtn(b.tiktok, '🎵', 'TikTok', true) +
      actionBtn(b.youtube, '▶️', 'YouTube', true) +
      actionBtn(b.linkedin, '💼', 'LinkedIn', true) +
      '<button class="action-btn" type="button" id="saveContactBtn"><span class="ico" aria-hidden="true">👤</span>Save contact</button>' +
      '</div>' +
      '<div class="share-row no-print"><input class="input" readonly value="' + esc(link) + '" aria-label="Card link">' +
      '<button class="btn btn-solid btn-small" type="button" id="shareBtn">Share</button>' +
      '<button class="btn btn-small" type="button" id="copyProfileBtn">Copy link</button>' +
      '<button class="btn btn-saffron btn-small" type="button" id="downloadQrCardBtn">⬇ Download QR Card</button>' +
      '<button class="btn btn-small" type="button" id="downloadQrBtn">QR only (PNG)</button>' +
      '<button class="btn btn-small" type="button" id="printBtn">Print card</button></div>' +
      '<p class="hint no-print" style="color:var(--muted);margin-top:10px">Print the QR Card for your counter or table — anyone who scans it sees this visiting card instantly.</p>';
    var views = S.incrementView(b.id);
    var open = S.isOpenNow(b.hours);
    var enquireWa = wa ? 'https://wa.me/' + wa + '?text=' + encodeURIComponent(
      'Namaste ' + b.name + ', I saw your Card Sathi card. I want to enquire about your services.') : '';
    var shareWa = 'https://wa.me/?text=' + encodeURIComponent(b.name + ' — digital visiting card: ' + link);
    var gallery = [b.cover, b.ownerPhoto, b.photo].filter(Boolean);
    var sections = '';
    if (b.offer) sections += '<div class="offer-banner">🎁 ' + esc(b.offer) + '</div>';
    if (gallery.length) {
      sections += '<div class="profile-details" style="margin-top:24px"><h3 class="section-mini">Gallery</h3>' +
        '<div class="gallery-grid">' + gallery.map(function (src) {
          return '<img src="' + esc(src) + '" alt="' + esc(b.name) + ' photo" loading="lazy">';
        }).join('') + '</div></div>';
    }
    if (b.servicesDetailed && b.servicesDetailed.length) {
      sections += '<div class="profile-details" style="margin-top:24px"><h3 class="section-mini">Services &amp; prices</h3>' +
        b.servicesDetailed.map(function (s) {
          return '<div class="service-row"><span>' + esc(s.name) + '</span>' +
            (s.price ? '<strong>' + esc(s.price) + '</strong>' : '') + '</div>';
        }).join('') + '</div>';
    }
    if (b.paymentQr) {
      sections += '<div class="profile-details" style="margin-top:24px;text-align:center">' +
        '<h3 class="section-mini">Pay with ' + esc(b.paymentLabel) + '</h3>' +
        '<img src="' + esc(b.paymentQr) + '" alt="' + esc(b.paymentLabel) +
        ' payment QR for ' + esc(b.name) + '" style="width:min(280px,80%);margin:0 auto;border-radius:14px;border:1px solid var(--line)">' +
        '<p class="hint" style="color:var(--muted);margin-top:10px">Scan with your ' + esc(b.paymentLabel) +
        ' app to pay ' + esc(b.name) + ' directly. Confirm the name before paying.</p></div>';
    }
    var rows = [
      ['Business', b.name + (b.verified ? ' ✓ Verified' : '')],
      ['Contact person', b.owner], ['Category', b.category],
      ['Established', b.established], ['Languages', b.languages],
      ['Areas served', b.areas], ['Home delivery', b.delivery ? 'Available' : ''],
      ['Phone', S.formatPhoneNP(b.phone)], ['Email', b.email],
      ['Address', [b.address, b.city].filter(Boolean).join(', ')],
      ['Opening hours', b.hours + (open === true ? ' · Open now' : open === false ? ' · Closed now' : '')],
      ['Services', (b.services || []).join(', ')],
      ['About', b.description],
      ['Card views (this device)', String(views)],
      ['Last updated', String(b.updatedAt || '').slice(0, 10)]
    ].filter(function (r) { return r[1]; });
    $('profileDetails').innerHTML = sections +
      '<div class="profile-details" style="margin-top:24px"><dl>' +
      rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') +
      '</dl>' +
      '<div class="share-row no-print">' +
      (enquireWa ? '<a class="btn btn-solid btn-small" target="_blank" rel="noopener" href="' + esc(enquireWa) + '">Enquire on WhatsApp</a>' : '') +
      '<a class="btn btn-small" target="_blank" rel="noopener" href="' + esc(shareWa) + '">Share on WhatsApp</a>' +
      '<a class="btn btn-small" href="mailto:?subject=' + encodeURIComponent('Report business: ' + b.name) +
        '&body=' + encodeURIComponent('I want to report this Card Sathi listing: ' + b.name + ' (' + link + ')') +
        '">Report this business</a></div></div>';
    $('saveContactBtn').addEventListener('click', function () {
      var blob = new Blob([S.makeVCard(b, link)], { type: 'text/vcard;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = b.name.replace(/[^\w-]+/g, '-').toLowerCase() + '.vcf';
      a.click(); URL.revokeObjectURL(a.href);
    });
    $('copyProfileBtn').addEventListener('click', function () { copyText(link, this); });
    $('downloadQrCardBtn').addEventListener('click', function () { downloadQrCard(b, link); });
    $('downloadQrBtn').addEventListener('click', function () { downloadPlainQr(b, link); });
    $('printBtn').addEventListener('click', function () { window.print(); });
    $('shareBtn').addEventListener('click', function () {
      var data = { title: b.name + ' — Card Sathi', text: b.name + ' digital business card', url: link };
      if (navigator.share) navigator.share(data).catch(function () {});
      else copyText(link, this);
    });
    window.scrollTo(0, 0);
  }

  /* ---------- Downloadable QR visiting card (PNG via canvas) ---------- */
  var TEMPLATE_COLORS = {
    'midnight-gold': ['#10151f', '#f5efe2'],
    'clean-white': ['#fffdf8', '#1c211d'],
    'himalayan-green': ['#0a382c', '#f2f7ee'],
    'royal-blue': ['#0d1b4c', '#eef3ff']
  };
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = src;
    });
  }
  function toast(msg) { var t=document.createElement('div'); t.textContent=msg; t.setAttribute('role','status'); t.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#10151f;color:#fff;padding:12px 18px;border-radius:999px;z-index:9999;box-shadow:0 10px 30px rgba(0,0,0,.3);font:600 14px sans-serif'; document.body.appendChild(t); setTimeout(function(){t.remove();},3200); }
  function saveCanvas(canvas, filename) {
    canvas.toBlob(function (blob) {
      if (!blob) return;
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = filename; a.click(); toast('Downloaded: ' + filename);
      URL.revokeObjectURL(a.href);
    }, 'image/png');
  }
  function slugName(b) {
    return b.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'business';
  }
  function downloadPlainQr(b, link) {
    loadImage(qrUrl(link)).then(function (qr) {
      var canvas = document.createElement('canvas');
      canvas.width = canvas.height = 720;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 720, 720);
      ctx.drawImage(qr, 40, 40, 640, 640);
      saveCanvas(canvas, slugName(b) + '-qr.png');
    }).catch(function () { window.open(qrUrl(link), '_blank'); });
  }
  function downloadQrCard(b, link) {
    var photoSrc = b.photo || b.ownerPhoto || b.cover || '';
    var photoPromise = photoSrc
      ? loadImage(photoSrc).catch(function () { return null; })
      : Promise.resolve(null);
    Promise.all([loadImage(qrUrl(link)), photoPromise]).then(function (values) {
      var qr = values[0], photo = values[1];
      var W = 1200, H = 760;
      var canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      var ctx = canvas.getContext('2d');
      var colors = TEMPLATE_COLORS[b.template] || TEMPLATE_COLORS['midnight-gold'];
      var accent = b.accent || '#e8a33d';
      var grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, colors[0]); grad.addColorStop(1, '#00000055');
      ctx.fillStyle = colors[0]; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = accent; ctx.fillRect(0, 0, 14, H);
      /* mountain line motif */
      ctx.strokeStyle = 'rgba(255,255,255,.20)'; ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(0, H - 60); ctx.lineTo(180, H - 190); ctx.lineTo(300, H - 110);
      ctx.lineTo(470, H - 260); ctx.lineTo(620, H - 130); ctx.lineTo(790, H - 280);
      ctx.lineTo(960, H - 150); ctx.lineTo(W, H - 230); ctx.stroke();
      /* Business photo / logo, so the download looks like a proper visiting card */
      var textX = 70;
      if (photo) {
        var cx = 140, cy = 140, r = 72;
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
        var scale = Math.max((r * 2) / photo.width, (r * 2) / photo.height);
        var dw = photo.width * scale, dh = photo.height * scale;
        ctx.drawImage(photo, cx - dw / 2, cy - dh / 2, dw, dh);
        ctx.restore();
        ctx.strokeStyle = accent; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        textX = 245;
      }
      ctx.fillStyle = colors[1];
      ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
      ctx.fillText((b.category + ' \u00b7 ' + b.city).toUpperCase(), textX, 120);
      ctx.font = '700 76px Georgia, serif';
      wrapText(ctx, b.name, textX, 205, 620 - (textX - 70), 86, 2);
      ctx.fillStyle = accent;
      ctx.font = '600 38px "Plus Jakarta Sans", sans-serif';
      if (b.tagline) wrapText(ctx, b.tagline, 70, 405, 620, 48, 2);
      ctx.fillStyle = colors[1];
      ctx.font = '500 36px "Plus Jakarta Sans", sans-serif';
      var y = 500;
      if (b.owner) { ctx.fillText(b.owner, 70, y); y += 52; }
      if (b.phone) { ctx.fillText('Call / WhatsApp: ' + S.formatPhoneNP(b.phone), 70, y); y += 52; }
      ctx.font = '500 30px "Plus Jakarta Sans", sans-serif';
      var place = [b.address, b.city].filter(Boolean).join(', ');
      if (place) { wrapText(ctx, place, 70, y, 620, 38, 2); y += 44; }
      var social = b.facebook || b.instagram || b.website || '';
      if (social) { ctx.fillText(social.replace(/^https?:\/\//, ''), 70, y); }
      ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Scan to view our digital visiting card', 70, H - 62);
      /* QR panel: encodes the visiting-card page URL, never a contact form */
      var qrSize = 400, qrX = W - qrSize - 70, qrY = 120;
      ctx.fillStyle = '#ffffff';
      roundRect(ctx, qrX - 24, qrY - 24, qrSize + 48, qrSize + 48, 28); ctx.fill();
      ctx.drawImage(qr, qrX, qrY, qrSize, qrSize);
      ctx.fillStyle = colors[1];
      ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Card Sathi', qrX + qrSize / 2, qrY + qrSize + 95);
      ctx.textAlign = 'left';
      saveCanvas(canvas, slugName(b) + '-qr-card.png');
    }).catch(function () {
      window.alert('QR image could not be loaded (offline?). Check your internet and try again.');
    });
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    var words = String(text || '').split(/\s+/), line = '', lines = 0;
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, y); y += lineHeight; lines += 1; line = words[i];
        if (lines >= maxLines) return;
      } else line = test;
    }
    if (line && lines < maxLines) ctx.fillText(line, x, y);
  }

  function route() {
    var hash = location.hash || '';
    var m = hash.match(/^#\/c\/(.+)$/);
    if (m) {
      var b = S.decodeCard(decodeURIComponent(m[1]));
      if (b && b.name) return showProfile(b);
      $('homeView').classList.add('hidden');
      $('profileView').classList.remove('hidden');
      $('profileCard').innerHTML = '<div class="alert alert-error" role="alert"><strong>This card link is damaged or incomplete.</strong><br>Please scan the QR code again, or ask the business to share a fresh Card Sathi link.</div>';
      $('profileActions').innerHTML = '<p style="text-align:center"><a class="btn btn-solid" href="#/">Go to Card Sathi home</a></p>';
      $('profileDetails').innerHTML = '';
      document.title = 'Card not found — Card Sathi';
      return;
    }
    var m2 = hash.match(/^#\/card\/(.+)$/);
    if (m2) {
      var id = decodeURIComponent(m2[1]);
      var found = S.loadRecords().concat(S.SAMPLES).find(function (r) { return r.id === id; });
      if (found) return showProfile(found);
    }
    $('profileView').classList.add('hidden');
    $('homeView').classList.remove('hidden');
    document.title = 'Card Sathi — Free Digital Business Cards for Nepal';
  }
  window.addEventListener('hashchange', route);

  $('privacyLink').addEventListener('click', function (e) {
    e.preventDefault(); $('privacyModal').classList.add('open');
  });
  $('privacyClose').addEventListener('click', function () {
    $('privacyModal').classList.remove('open');
  });
  $('privacyModal').addEventListener('click', function (e) {
    if (e.target === this) this.classList.remove('open');
  });

  updatePreview();
  renderDirectory();
  route();
})();
