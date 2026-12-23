/* Card Sathi public app: landing, multi-step registration, directory, profile.
   Records in localStorage; QR/share link is self-contained
   (#/c/ compact hash) and always opens the virtual visiting card. */
(function () {
  'use strict';
  var S = window.CardSathi;
  var esc = S.escapeHtml;
  var $ = function (id) { return document.getElementById(id); };
  var state = { template: 'midnight-gold', photo: '', cover: '', ownerPhoto: '',
    paymentQr: '', current: null, formId: S.uid(), step: 1, submitting: false };
  var STEP_NAMES = ['Basic', 'Details', 'Services', 'Design', 'Publish'];

  function initials(name) {
    return String(name || 'C').trim().split(/\s+/).slice(0, 2)
      .map(function (w) { return w[0]; }).join('').toUpperCase() || 'C';
  }
  function qrUrl(link, size, format) {
    /* ecc=L: lowest error correction = fewest modules = easiest scan.
       No logo is overlaid on these QRs, so L is safe here. */
    return 'https://api.qrserver.com/v1/create-qr-code/?size=' + (size || 240) + 'x' + (size || 240) +
      '&margin=8&ecc=L' + (format ? '&format=' + format : '') + '&data=' + encodeURIComponent(link);
  }
  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg; t.setAttribute('role', 'status');
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3400);
  }
  function templateLayout(id) {
    var t = S.TEMPLATES.find(function (x) { return x.id === id; });
    return t ? t.layout : 'luxury';
  }

  function cardHtml(b, opts) {
    opts = opts || {};
    var link = opts.link || S.cardLink(b, location.href);
    var logo = b.photo
      ? '<img class="card-logo" src="' + esc(b.photo) + '" alt="' + esc(b.name || 'Business') + ' logo" loading="lazy">'
      : '<div class="card-logo" aria-hidden="true">' + esc(initials(b.name)) + '</div>';
    var services = (b.services || []).map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('');
    var cls = 'biz-card t-' + esc(b.template) + ' layout-' + esc(templateLayout(b.template)) +
      ' font-' + esc(b.fontStyle || 'serif') + (b.sample ? ' has-sample' : '');
    var qr = '<div class="card-qr"><span class="qr-loading">Loading QR…</span><img alt="QR code opening this visiting card" decoding="async" src="' +
      esc(qrUrl(link, 360)) + '" onload="this.previousSibling.style.display=\'none\'" ' +
      'onerror="this.previousSibling.textContent=\'QR offline\'"></div>';
    var front = '<article class="' + cls + '" style="--accent:' + esc(b.accent) + '">' +
      '<span class="card-accent-bar"></span>' +
      (b.sample ? '<span class="card-sample">Sample</span>' : '') +
      '<div class="card-top logo-' + esc(b.logoPos || 'left') + '">' + logo +
      '<span class="card-cat">' + esc(b.category) + '<br>' + esc(b.city) +
      (b.verified && !b.sample ? '<br>✓ Verified' : '') + '</span></div>' +
      '<div><div class="card-name">' + esc(b.name || 'Your Business') + '</div>' +
      (b.tagline ? '<div class="card-tagline">' + esc(b.tagline) + '</div>' : '') +
      (b.owner ? '<div class="card-owner">' + esc(b.owner) + '</div>' : '') + '</div>' +
      '<div class="card-bottom"><div class="card-contact">' +
      (b.phone ? '<b>Call</b> ' + esc(S.formatPhoneNP(b.phone)) + '<br>' : '') +
      (b.email ? esc(b.email) + '<br>' : '') +
      esc([b.address, b.city].filter(Boolean).join(', ')) + '</div>' + qr + '</div></article>';
    if (!opts.flip) return front;
    var back = '<article class="' + cls + '" style="--accent:' + esc(b.accent) + '">' +
      '<span class="card-accent-bar"></span><div><span class="card-cat">About us</span>' +
      '<div class="card-name" style="font-size:1.35rem;margin-top:6px">' + esc(b.name || 'Your Business') + '</div>' +
      (b.tagline ? '<div class="card-tagline">' + esc(b.tagline) + '</div>' : '') +
      (b.description ? '<p class="card-back-desc">' + esc(b.description) + '</p>'
        : '<p class="card-back-desc">Scan the QR code to open our digital visiting card.</p>') +
      (services ? '<div class="card-back-services">' + services + '</div>' : '') + '</div>' +
      '<div class="card-bottom"><div class="card-contact">' +
      (b.phone ? '<b>Call</b> ' + esc(S.formatPhoneNP(b.phone)) + '<br>' : '') +
      (b.email ? esc(b.email) + '<br>' : '') +
      (b.hours ? '<b>Open</b> ' + esc(b.hours) + '<br>' : '') +
      esc([b.address, b.city].filter(Boolean).join(', ')) + '</div>' + qr + '</div></article>';
    return '<div class="flip-wrap" data-flip tabindex="0" role="button" aria-pressed="false" aria-label="Flip card to see the back">' +
      '<div class="flip-inner"><div class="flip-face flip-front">' + front + '</div>' +
      '<div class="flip-face flip-back" aria-hidden="true">' + back + '</div></div></div>';
  }
  function bindFlip(scope) {
    (scope || document).querySelectorAll('[data-flip]').forEach(function (el) {
      function flip() {
        var on = el.classList.toggle('flipped');
        el.setAttribute('aria-pressed', String(on));
        el.setAttribute('aria-label', on ? 'Flip card to see the front' : 'Flip card to see the back');
        var f = el.querySelector('.flip-front'), bk = el.querySelector('.flip-back');
        if (f) f.setAttribute('aria-hidden', String(on));
        if (bk) bk.setAttribute('aria-hidden', String(!on));
      }
      el.addEventListener('click', flip);
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); }
      });
    });
  }

  /* QR panel: large preview + downloads + share (success + profile) */
  function qrPanelHtml(b, link, prefix) {
    var shareWa = 'https://wa.me/?text=' + encodeURIComponent(b.name + ' — digital visiting card: ' + link);
    return '<div class="qr-panel no-print"><h3>Your QR visiting card</h3>' +
      '<p class="hint">Anyone who scans this QR opens your virtual visiting card directly. ' +
      'The link is self-contained, so it works on any phone; a shared nationwide directory arrives with the backend.</p>' +
      '<img class="qr-big" alt="Large QR code for ' + esc(b.name) + '" src="' + esc(qrUrl(link, 640)) + '">' +
      '<div class="share-row"><input class="input" readonly value="' + esc(link) + '" aria-label="Your card link">' +
      '<button class="btn btn-solid btn-small" type="button" data-qr-act="copy">Copy link</button></div>' +
      '<div class="qr-actions">' +
      '<button class="btn btn-saffron btn-small" type="button" data-qr-act="card">⬇ QR Card photo (PNG)</button>' +
      '<button class="btn btn-small" type="button" data-qr-act="png">QR only (PNG)</button>' +
      '<button class="btn btn-small" type="button" data-qr-act="svg">QR only (SVG)</button>' +
      '<a class="btn btn-small" target="_blank" rel="noopener" href="' + esc(shareWa) + '">Share on WhatsApp</a>' +
      '<button class="btn btn-small" type="button" data-qr-act="print">Print</button></div>' +
      '<p class="hint">Print the QR Card photo for your counter or table. Scan it with your phone camera to test.</p></div>';
  }
  function bindQrPanel(scope, b, link) {
    scope.querySelectorAll('[data-qr-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var act = btn.dataset.qrAct;
        if (act === 'copy') copyText(link, btn);
        else if (act === 'card') downloadQrCard(b, link);
        else if (act === 'png') downloadPlainQr(b, link);
        else if (act === 'svg') downloadSvgQr(b, link);
        else if (act === 'print') window.print();
      });
    });
  }

  /* Hero, showcase, categories */
  var heroBiz = S.SAMPLES[0];
  $('heroCard').innerHTML = cardHtml(heroBiz, {});
  $('heroPhoneCard').innerHTML = cardHtml(S.sanitizeRecord(Object.assign({}, heroBiz,
    { template: 'modern-gradient', sample: false })), {});
  var TEMPLATE_DEMOS = {
    'midnight-gold': ['The Golden Lounge', 'Owner', 'Cafe & Restaurant', 'Fine dining & drinks'],
    'clean-white': ['Sharma Traders', 'Proprietor', 'Retail Shop', 'Quality goods, fair prices'],
    'himalayan-green': ['Himal Organic Store', 'Founder', 'Retail Shop', 'From the Himalayas to you'],
    'royal-blue': ['Pokhara Consultancy', 'Consultant', 'Professional Services', 'Advice you can trust'],
    'minimal-pro': ['A. Shrestha Studio', 'Architect', 'Professional Services', 'Design, simply done'],
    'modern-gradient': ['TechSathi Nepal', 'CEO', 'IT & Services', 'Websites & apps that grow'],
    'cafe-bistro': ['Lakeside Sample Cafe', 'Sample Owner', 'Cafe & Restaurant', 'Serving coffee since 2026'],
    'hotel-luxe': ['Himalayan View Hotel', 'Front Desk', 'Hotel & Resort', 'Rooms with a lake view'],
    'retail-pop': ['Pokhara Mart', 'Shop Owner', 'Retail Shop', 'Daily needs, best deals'],
    'photo-studio': ['Pixel Studio', 'Photographer', 'Photography Studio', 'Weddings & portraits'],
    'medical-care': ['Pokhara Care Clinic', 'Dr. Sample', 'Clinic & Healthcare', 'Care for your family'],
    'corporate': ['Everest Group Pvt. Ltd.', 'Managing Director', 'Professional Services', 'Building Nepal together'],
    'real-estate': ['Pokhara Homes', 'Property Advisor', 'Real Estate', 'Homes & land in Pokhara'],
    'beauty-salon': ['Glow Beauty Salon', 'Beautician', 'Beauty & Salon', 'Look good, feel great'],
    'travel': ['Himalayan Trails Tours', 'Tour Guide', 'Travel & Tourism', 'Treks, tours & stories']
  };
  $('templateShowcase').innerHTML = S.TEMPLATES.map(function (t) {
    var d = TEMPLATE_DEMOS[t.id] || ['Your Business', 'Owner', 'Other', 'Your tagline here'];
    /* Slim demo record (not the full sample cafe) so each template QR
       encodes a short, scannable link instead of the whole menu. */
    var demo = S.sanitizeRecord({
      id: 'demo-' + t.id, template: t.id, sample: false, verified: false,
      name: d[0], owner: d[1], category: d[2], tagline: d[3], city: 'Pokhara',
      phone: '9840000001', whatsapp: '9840000001', email: 'hello@example.com',
      address: 'Lakeside Road', accent: heroBiz.accent, status: 'approved' });
    return '<button type="button" class="template-item" data-use-template="' + t.id + '">' +
      cardHtml(demo, {}) + '<figcaption>' + esc(t.name) + '<span>' + esc(t.for) +
      ' — tap to create with this design</span></figcaption></button>';
  }).join('');
  $('templateShowcase').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-use-template]'); if (!btn) return;
    selectTemplate(btn.dataset.useTemplate);
    goStep(4);
    document.getElementById('create').scrollIntoView({ behavior: 'smooth' });
    toast('Design selected — add your details and publish.');
  });
  $('categoryChips').innerHTML = (S.REGISTRATION_CATEGORIES || S.CATEGORIES).filter(function (c) { return c !== 'Other'; })
    .map(function (c) { return '<button type="button" class="chip" data-cat="' + esc(c) + '">' + esc(c) + '</button>'; }).join('');
  $('categoryChips').addEventListener('click', function (e) {
    var chip = e.target.closest('[data-cat]'); if (!chip) return;
    $('dirCategory').value = chip.dataset.cat;
    renderDirectory();
    document.getElementById('directory').scrollIntoView({ behavior: 'smooth' });
  });

  /* Form setup */
  /* New registrations see de-duplicated categories; legacy values stay
     valid for saved cards (directory filter below keeps all of them). */
  $('f-category').innerHTML = (S.REGISTRATION_CATEGORIES || S.CATEGORIES)
    .map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  $('dirCategory').innerHTML = '<option value="all">All categories</option>' +
    S.CATEGORIES.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  $('templatePicker').innerHTML = S.TEMPLATES.map(function (t) {
    return '<button type="button" class="template-option' + (t.id === state.template ? ' selected' : '') +
      '" data-template="' + t.id + '" role="radio" aria-checked="' + (t.id === state.template) + '">' +
      '<div class="swatch swatch-' + t.id + '"></div>' + esc(t.name) + '</button>';
  }).join('');
  function selectTemplate(id) {
    state.template = id;
    document.querySelectorAll('.template-option').forEach(function (el) {
      var on = el.dataset.template === id;
      el.classList.toggle('selected', on);
      el.setAttribute('aria-checked', String(on));
    });
    updatePreview();
  }
  $('templatePicker').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-template]'); if (btn) selectTemplate(btn.dataset.template);
  });
  $('resetCustom').addEventListener('click', function () {
    $('f-accent').value = '#e8a33d'; $('f-font').value = 'serif'; $('f-logo-pos').value = 'left';
    selectTemplate('midnight-gold'); toast('Customization reset.');
  });

  function readForm() {
    var v = function (id) { return $(id).value; };
    return S.sanitizeRecord({
      id: state.formId, name: v('f-name'), owner: v('f-owner'), category: v('f-category'),
      city: v('f-city'), tagline: v('f-tagline'), description: v('f-description'),
      phone: v('f-phone'), whatsapp: v('f-whatsapp') || v('f-phone'),
      email: v('f-email'), hours: v('f-hours'), address: v('f-address'),
      website: v('f-website'), maps: v('f-maps'), facebook: v('f-facebook'),
      instagram: v('f-instagram'), googleReview: v('f-google-review'), services: v('f-services'),
      photo: state.photo, cover: state.cover, ownerPhoto: state.ownerPhoto,
      paymentQr: state.paymentQr, paymentLabel: v('f-payment-label'),
      established: v('f-established'), languages: v('f-languages'), areas: v('f-areas'),
      delivery: $('f-delivery').checked, offer: v('f-offer'),
      servicesDetailed: v('f-services-priced'), tiktok: v('f-tiktok'),
      youtube: v('f-youtube'), linkedin: v('f-linkedin'), enquiry: v('f-enquiry'),
      template: state.template, accent: v('f-accent'),
      fontStyle: v('f-font'), logoPos: v('f-logo-pos'), status: 'approved'
    });
  }
  function updatePreview() {
    var b = readForm();
    if (!b.name) b.name = 'Your Business';
    if (!b.tagline) b.tagline = 'Your tagline here';
    if (!b.city) b.city = 'Pokhara';
    $('livePreview').innerHTML = cardHtml(b, { flip: true });
    bindFlip($('livePreview'));
    if (state.step === 5) renderReview();
  }
  var previewTimer = null;
  function queuePreview() { clearTimeout(previewTimer); previewTimer = setTimeout(updatePreview, 350); }
  $('bizForm').addEventListener('input', function () { $('formAlert').innerHTML = ''; markDirty(); queuePreview(); });
  $('bizForm').addEventListener('change', function () { markDirty(); queuePreview(); });

  /* Multi-step navigation + inline validation */
  function fieldError(input, msg) {
    var wrap = input.closest('.field') || input.parentNode;
    var err = wrap.querySelector('.field-error');
    if (msg) {
      input.setAttribute('aria-invalid', 'true');
      if (!err) { err = document.createElement('p'); err.className = 'field-error'; err.setAttribute('role', 'alert'); wrap.appendChild(err); }
      err.textContent = msg;
    } else {
      input.removeAttribute('aria-invalid');
      if (err) err.remove();
    }
    return !msg;
  }
  function validateField(input) {
    var v = input.value.trim();
    if (input.required && !v) return fieldError(input, 'This field is required.');
    if ((input.id === 'f-phone' || input.id === 'f-whatsapp') && v && !S.isValidPhoneNP(v))
      return fieldError(input, 'Enter a valid Nepal number, e.g. 9841234567.');
    if (input.id === 'f-email' && v && !S.isValidEmail(v))
      return fieldError(input, 'Enter a valid email address.');
    if (input.getAttribute('inputmode') === 'url' && v && !S.isValidUrlInput(v))
      return fieldError(input, 'Enter a valid link, e.g. facebook.com/yourpage.');
    return fieldError(input, '');
  }
  function validateStep(step) {
    var fs = document.querySelector('.form-step[data-step="' + step + '"]');
    var ok = true, firstBad = null;
    fs.querySelectorAll('input,select,textarea').forEach(function (input) {
      if (input.type === 'file' || input.type === 'checkbox' || input.type === 'color') return;
      if (!validateField(input)) { ok = false; if (!firstBad) firstBad = input; }
    });
    if (firstBad) firstBad.focus();
    return ok;
  }
  $('bizForm').addEventListener('focusout', function (e) {
    if (e.target.matches('input,textarea')) validateField(e.target);
  });
  function renderProgress() {
    $('formProgress').innerHTML = STEP_NAMES.map(function (name, i) {
      var n = i + 1;
      return '<li class="' + (n < state.step ? 'done' : n === state.step ? 'now' : '') + '">' +
        n + '. ' + name + '</li>';
    }).join('');
  }
  function renderReview() {
    var b = readForm();
    var rows = [['Business', b.name], ['Contact person', b.owner], ['Category', b.category],
      ['Phone', S.formatPhoneNP(b.phone)], ['WhatsApp', S.formatPhoneNP(b.whatsapp)],
      ['Email', b.email], ['Address', [b.address, b.city].filter(Boolean).join(', ')],
      ['Hours', b.hours], ['Google Review', b.googleReview ? 'Added ✓' : ''], ['Tagline', b.tagline],
      ['Services', (b.services || []).join(', ')],
      ['Design', (S.TEMPLATES.find(function (t) { return t.id === b.template; }) || {}).name]]
      .filter(function (r) { return r[1]; });
    $('reviewBox').innerHTML = '<h3 style="margin-bottom:12px">Review your public details</h3><div class="detail-list">' +
      rows.map(function (r) { return '<div class="detail-row"><span>' + esc(r[0]) + '</span><strong>' + esc(r[1]) + '</strong></div>'; }).join('') + '</div>';
  }
  function goStep(step) {
    state.step = Math.min(5, Math.max(1, step));
    document.querySelectorAll('.form-step').forEach(function (fs) {
      fs.classList.toggle('hidden', Number(fs.dataset.step) !== state.step);
    });
    $('stepBack').classList.toggle('hidden', state.step === 1);
    $('stepNext').classList.toggle('hidden', state.step === 5);
    $('stepSubmit').classList.toggle('hidden', state.step !== 5);
    renderProgress();
    if (state.step === 5) renderReview();
    updatePreview();
  }
  $('stepNext').addEventListener('click', function () {
    if (validateStep(state.step)) { $('formAlert').innerHTML = ''; goStep(state.step + 1); }
    else showAlert('error', 'Please fix the highlighted fields to continue.');
  });
  $('stepBack').addEventListener('click', function () { goStep(state.step - 1); });

  /* Images: validate + downscale */
  function handleImage(inputId, stateKey, maxPx, previewId, crop) {
    $(inputId).addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      if (!/^image\/(png|jpe?g|webp)$/.test(file.type))
        return showAlert('error', 'Please choose a PNG, JPG or WebP image.');
      if (file.size > 5 * 1024 * 1024)
        return showAlert('error', 'Image is larger than 5 MB. Please choose a smaller photo.');
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        var canvas = document.createElement('canvas');
        var ctx = canvas.getContext('2d');
        if (crop) { /* center-crop: square logo/owner, 16:9 cover; payment QR never cropped */
          var ratio = crop === 'wide' ? 16 / 9 : 1;
          var sw = img.width, sh = img.width / ratio;
          if (sh > img.height) { sh = img.height; sw = img.height * ratio; }
          canvas.width = Math.min(maxPx, Math.round(sw));
          canvas.height = Math.round(canvas.width / ratio);
          ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh,
            0, 0, canvas.width, canvas.height);
        } else {
          var scale = Math.min(1, maxPx / Math.max(img.width, img.height));
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        }
        state[stateKey] = canvas.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(url);
        if (previewId) { var prev = $(previewId); prev.src = state[stateKey]; prev.style.display = 'block'; }
        toast('Photo added to your card.');
        updatePreview();
      };
      img.onerror = function () { URL.revokeObjectURL(url); showAlert('error', 'That image could not be read.'); };
      img.src = url;
    });
  }
  handleImage('f-photo', 'photo', 512, 'photoPreview', 'square');
  handleImage('f-cover', 'cover', 1024, 'coverPreview', 'wide');
  handleImage('f-owner-photo', 'ownerPhoto', 512, 'ownerPreview', 'square');
  handleImage('f-payment-qr', 'paymentQr', 800, 'paymentPreview', null);

  function showAlert(type, msg) {
    $('formAlert').innerHTML = '<div class="alert alert-' + type + '" role="alert">' + esc(msg) + '</div>';
  }
  $('bizForm').addEventListener('submit', function (e) {
    e.preventDefault();
    if (state.submitting) return;
    if ($('f-website-check').value) return; /* honeypot */
    for (var s = 1; s <= 4; s++) if (!validateStep(s)) { goStep(s); return showAlert('error', 'Please fix the highlighted fields.'); }
    if (!$('f-consent').checked)
      return showAlert('error', 'Please tick the consent box so we can show your business details publicly.');
    try {
      var last = Number(localStorage.getItem('cardsathi_last_submit') || 0);
      if (Date.now() - last < 8000)
        return showAlert('warn', 'Please wait a few seconds before publishing again.');
    } catch (err) {}
    var b = readForm();
    var errors = S.validateBusiness(b);
    if (errors.length) return showAlert('error', errors.join(' '));
    state.submitting = true;
    $('stepSubmit').disabled = true;
    $('stepSubmit').textContent = 'Publishing…';
    var records = S.loadRecords();
    var dup = S.findDuplicate(records, b);
    if (dup) {
      Object.keys(dup).forEach(function (k) {
        if ((b[k] === '' || b[k] == null || (Array.isArray(b[k]) && !b[k].length)) && dup[k]) b[k] = dup[k];
      });
      b.id = dup.id; b.createdAt = dup.createdAt; b.updatedAt = new Date().toISOString();
      b.verified = dup.verified; b.featured = dup.featured;
      records = records.map(function (r) { return r.id === dup.id ? b : r; });
    } else {
      b.id = state.formId; b.createdAt = b.updatedAt = new Date().toISOString();
      records.push(b);
    }
    try { localStorage.setItem('cardsathi_last_submit', String(Date.now())); } catch (err) {}
    if (!S.saveRecords(records)) {
      state.submitting = false; $('stepSubmit').disabled = false;
      $('stepSubmit').textContent = 'Publish my free card';
      return showAlert('error', 'Storage is full on this device. Try smaller photos.');
    }
    var link = S.cardLink(b, location.href);
    $('successBox').innerHTML =
      '<div class="alert alert-ok" style="margin-top:22px"><strong>🎉 Your card is ready, ' + esc(b.owner) + '!</strong><br>' +
      (dup ? 'Your existing card was updated — no duplicate created. ' : '') +
      'It is listed in the directory on this device, and your QR/share link works on any phone.</div>' +
      qrPanelHtml(b, link) +
      '<p style="text-align:center;margin-top:14px"><a class="btn btn-solid" href="' + esc(link) + '">Open my card</a></p>';
    bindQrPanel($('successBox'), b, link);
    showAlert('ok', dup ? 'Card updated successfully.' : 'Card published successfully.');
    toast('🎉 Your digital business card is ready!');
    renderDirectory();
    clearDraft();
    state.submitting = false;
    $('stepSubmit').disabled = false;
    $('stepSubmit').textContent = 'Publish my free card';
    $('successBox').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  function copyText(text, btn) {
    function done() {
      toast('Link copied ✓');
      if (btn) { var t = btn.textContent; btn.textContent = 'Copied ✓';
        setTimeout(function () { btn.textContent = t; }, 1800); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(text).then(done).catch(function () { fallback(); });
    else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      ta.remove(); done();
    }
  }

  /* ---------- Directory ---------- */
  function renderDirectory() {
    var all = S.directoryRecords();
    var cities = Array.from(new Set(all.map(function (b) { return b.city; }).filter(Boolean))).sort();
    var curCity = $('dirCity').value;
    $('dirCity').innerHTML = '<option value="all">All cities</option>' + cities.map(function (c) {
      return '<option' + (c === curCity ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
    var services = Array.from(new Set(all.flatMap(function (b) {
      return (b.services || []).concat((b.servicesDetailed || []).map(function (s) { return s.name; }));
    }).filter(Boolean))).sort();
    var curSvc = $('dirService').value;
    $('dirService').innerHTML = '<option value="all">All services</option>' + services.map(function (s) {
      return '<option' + (s === curSvc ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('');
    var items = S.filterDirectory(all, {
      q: $('dirSearch').value, category: $('dirCategory').value, city: $('dirCity').value,
      service: $('dirService').value, sort: $('dirSort').value, openOnly: $('dirOpenNow').checked
    });
    $('dirSuggestions').innerHTML = S.searchSuggestions(all).map(function (v) {
      return '<option value="' + esc(v) + '"></option>'; }).join('');
    $('dirCount').textContent = items.length + (items.length === 1 ? ' business' : ' businesses') + ' found';
    $('dirGrid').innerHTML = items.map(function (b) {
      var link = S.cardLink(b, location.href);
      var wa = S.waNumber(b.whatsapp || b.phone);
      var maps = b.maps || ('https://maps.google.com/?q=' +
        encodeURIComponent([b.name, b.address, b.city, 'Nepal'].join(', ')));
      return '<div class="dir-item">' + cardHtml(b, { link: link }) +
        '<div class="dir-meta"><div class="dir-badges">' +
        (b.sample ? '<span class="badge badge-sample">Sample</span>'
          : '<span class="badge badge-local">On this device</span><span class="badge badge-approved">Listed</span>') +
        (S.isOpenNowFor(b) === true ? '<span class="badge badge-approved">Open now</span>'
          : S.isOpenNowFor(b) === false ? '<span class="badge badge-local">Closed now</span>' : '') +
        (b.verified && !b.sample ? '<span class="badge badge-approved">✓ Verified</span>' : '') +
        (b.featured && !b.sample ? '<span class="badge badge-featured">Featured</span>' : '') +
        '<span class="badge badge-local">' + esc(b.category) + ' · ' + esc(b.city) + '</span></div>' +
        '<div class="dir-actions">' +
        (b.phone ? '<a class="btn btn-small" href="tel:' + esc(S.formatPhoneNP(b.phone).replace(/\s/g, '')) + '">Call</a>' : '') +
        (wa ? '<a class="btn btn-small" target="_blank" rel="noopener" href="https://wa.me/' + wa + '">WhatsApp</a>' : '') +
        '<a class="btn btn-small" target="_blank" rel="noopener" href="' + esc(maps) + '">Map</a>' +
        '<a class="btn btn-solid btn-small" href="' + esc(link) + '">View profile</a>' +
        '</div></div></div>';
    }).join('');
    $('dirEmpty').classList.toggle('hidden', items.length > 0);
  }
  $('dirSearch').addEventListener('input', renderDirectory);
  ['dirCategory', 'dirCity', 'dirService', 'dirSort', 'dirOpenNow'].forEach(function (id) {
    $(id).addEventListener('change', renderDirectory);
  });
  $('dirClear').addEventListener('click', function () {
    $('dirSearch').value = ''; $('dirCategory').value = 'all'; $('dirCity').value = 'all';
    $('dirService').value = 'all'; $('dirSort').value = 'featured'; $('dirOpenNow').checked = false;
    renderDirectory(); toast('Filters cleared.');
  });

  /* ---------- Business profile ---------- */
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
    $('profileCover').innerHTML = b.cover
      ? '<img class="profile-cover" src="' + esc(b.cover) + '" alt="' + esc(b.name) + ' cover photo">' : '';
    $('profileCard').innerHTML = '<div class="print-area">' + cardHtml(b, { flip: true, link: link }) + '</div>' +
      '<p class="hint no-print" style="text-align:center">Tap the card to flip it</p>';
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
      actionBtn(b.googleReview, '⭐', 'Review us on Google', true) +
      '<button class="action-btn" type="button" id="saveContactBtn"><span class="ico" aria-hidden="true">👤</span>Download contact (vCard)</button>' +
      '<button class="action-btn" type="button" id="shareBtn"><span class="ico" aria-hidden="true">↗️</span>Share card</button>' +
      '</div>' + qrPanelHtml(b, link);
    bindQrPanel($('profileActions'), b, link);
    var views = S.incrementView(b.id);
    var open = S.isOpenNowFor(b);
    var enquireWa = wa ? 'https://wa.me/' + wa + '?text=' + encodeURIComponent(
      'Namaste ' + b.name + ', I saw your Card Sathi card. I want to enquire about your services.') : '';
    var gallery = [b.ownerPhoto, b.photo].filter(Boolean);
    var sections = '';
    if (b.googleReview) sections += '<div class="offer-banner">⭐ Enjoyed your visit? <a target="_blank" rel="noopener" href="' + esc(b.googleReview) + '">Review us on Google</a></div>';
    if (b.offer) sections += '<div class="offer-banner">🎁 ' + esc(b.offer) + '</div>';
    if (b.description) sections += '<div class="profile-details"><h3 class="section-mini">About ' +
      esc(b.name) + '</h3><p>' + esc(b.description) + '</p></div>';
    if (gallery.length) sections += '<div class="profile-details"><h3 class="section-mini">Gallery</h3>' +
      '<div class="gallery-grid">' + gallery.map(function (src) {
        return '<button type="button" class="gallery-item" data-lightbox="' + esc(src) +
          '" aria-label="Enlarge photo of ' + esc(b.name) + '"><img src="' + esc(src) +
          '" alt="' + esc(b.name) + ' photo" loading="lazy"></button>';
      }).join('') + '</div></div>';
    if (b.servicesDetailed && b.servicesDetailed.length)
      sections += '<div class="profile-details"><h3 class="section-mini">Services &amp; prices</h3>' +
        b.servicesDetailed.map(function (s) {
          return '<div class="service-row"><span>' + esc(s.name) + '</span>' +
            (s.price ? '<strong>' + esc(s.price) + '</strong>' : '') + '</div>';
        }).join('') + '</div>';
    if (b.paymentQr) sections += '<div class="profile-details" style="text-align:center">' +
      '<h3 class="section-mini">Pay with ' + esc(b.paymentLabel) + '</h3>' +
      '<img class="payment-img" src="' + esc(b.paymentQr) + '" alt="' + esc(b.paymentLabel) +
      ' payment QR for ' + esc(b.name) + '" loading="lazy">' +
      '<p class="hint">Scan with your ' + esc(b.paymentLabel) + ' app to pay ' + esc(b.name) +
      ' directly. Confirm the name before paying.</p></div>';
    var copyVals = { 'Phone': S.formatPhoneNP(b.phone), 'Email': b.email,
      'Address': [b.address, b.city].filter(Boolean).join(', ') };
    var rows = [
      ['Business', b.name + (b.verified && !b.sample ? ' ✓ Verified' : '') + (b.sample ? ' (Sample)' : '')],
      ['Contact person', b.owner], ['Category', b.category], ['Established', b.established],
      ['Languages', b.languages], ['Areas served', b.areas],
      ['Home delivery', b.delivery ? 'Available' : ''],
      ['Phone', S.formatPhoneNP(b.phone)], ['Email', b.email],
      ['Address', [b.address, b.city].filter(Boolean).join(', ')],
      ['Opening hours', b.hours + (open === true ? ' · Open now' : open === false ? ' · Closed now' : '')],
      ['Services', (b.services || []).join(', ')],
      ['Card views (this device)', String(views)],
      ['Last updated', String(b.updatedAt || '').slice(0, 10)]
    ].filter(function (r) { return r[1]; });
    $('profileDetails').innerHTML = sections +
      '<div class="profile-details"><h3 class="section-mini">Business details</h3><div class="detail-list">' +
      rows.map(function (r) { return '<div class="detail-row"><span>' + esc(r[0]) + '</span><strong>' + esc(r[1]) +
        (copyVals[r[0]] ? ' <button class="copy-mini" type="button" data-copy="' + esc(copyVals[r[0]]) +
          '" aria-label="Copy ' + esc(r[0].toLowerCase()) + '">Copy</button>' : '') +
        '</strong></div>'; }).join('') +
      '</div><div class="share-row no-print">' +
      (enquireWa ? '<a class="btn btn-solid btn-small" target="_blank" rel="noopener" href="' + esc(enquireWa) + '">Enquire on WhatsApp</a>' : '') +
      '<a class="btn btn-small" href="mailto:?subject=' + encodeURIComponent('Report business: ' + b.name) +
      '&body=' + encodeURIComponent('I want to report this Card Sathi listing: ' + b.name + ' (' + link + ')') +
      '">Report this business</a></div></div>';
    $('saveContactBtn').addEventListener('click', function () {
      var blob = new Blob([S.makeVCard(b, link)], { type: 'text/vcard;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = slugName(b) + '.vcf'; a.click();
      URL.revokeObjectURL(a.href); toast('Contact downloaded ✓');
    });
    $('shareBtn').addEventListener('click', function () {
      var data = { title: b.name + ' — Card Sathi', text: b.name + ' digital business card', url: link };
      if (navigator.share) navigator.share(data).catch(function () {});
      else copyText(link, null);
    });
    window.scrollTo(0, 0);
  }

  /* ---------- Downloads ---------- */
  var TEMPLATE_COLORS = {
    'midnight-gold': ['#10151f', '#f5efe2'], 'clean-white': ['#fffdf8', '#1c211d'],
    'himalayan-green': ['#0a382c', '#f2f7ee'], 'royal-blue': ['#0d1b4c', '#eef3ff'],
    'minimal-pro': ['#ffffff', '#14181d'], 'modern-gradient': ['#4c1d95', '#ffffff'],
    'cafe-bistro': ['#2b1a12', '#f7ead9'], 'hotel-luxe': ['#101820', '#e9e2d0'],
    'retail-pop': ['#fff3d9', '#33210a'], 'photo-studio': ['#0a0a0b', '#f4f4f5'],
    'medical-care': ['#e6f5ef', '#10332a'], 'corporate': ['#0f2a44', '#eef4fa'],
    'real-estate': ['#f3ead6', '#2e2413'], 'beauty-salon': ['#f9e2ea', '#4a1f30'],
    'travel': ['#07304a', '#ecf8f5']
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
  function saveCanvas(canvas, filename) {
    canvas.toBlob(function (blob) {
      if (!blob) return toast('Download failed — please try again.');
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = filename; a.click();
      toast('Downloaded: ' + filename);
      URL.revokeObjectURL(a.href);
    }, 'image/png');
  }
  function slugName(b) { return b.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'business'; }
  function downloadPlainQr(b, link) {
    loadImage(qrUrl(link, 640)).then(function (qr) {
      var canvas = document.createElement('canvas');
      canvas.width = canvas.height = 720;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 720, 720);
      ctx.drawImage(qr, 40, 40, 640, 640);
      saveCanvas(canvas, slugName(b) + '-qr.png');
    }).catch(function () { toast('QR could not load — check your internet and try again.'); });
  }
  function downloadSvgQr(b, link) {
    fetch(qrUrl(link, 640, 'svg')).then(function (r) {
      if (!r.ok) throw new Error('bad');
      return r.blob();
    }).then(function (blob) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = slugName(b) + '-qr.svg'; a.click();
      URL.revokeObjectURL(a.href); toast('Downloaded: ' + slugName(b) + '-qr.svg');
    }).catch(function () { toast('SVG QR could not load — check your internet and try again.'); });
  }
  function downloadQrCard(b, link) {
    var photoSrc = b.photo || b.ownerPhoto || b.cover || '';
    var photoPromise = photoSrc ? loadImage(photoSrc).catch(function () { return null; })
      : Promise.resolve(null);
    Promise.all([loadImage(qrUrl(link, 480)), photoPromise]).then(function (values) {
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
      ctx.strokeStyle = 'rgba(128,128,128,.35)'; ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(0, H - 60); ctx.lineTo(180, H - 190); ctx.lineTo(300, H - 110);
      ctx.lineTo(470, H - 260); ctx.lineTo(620, H - 130); ctx.lineTo(790, H - 280);
      ctx.lineTo(960, H - 150); ctx.lineTo(W, H - 230); ctx.stroke();
      var textX = 70;
      if (photo) {
        var cx = 140, cy = 140, r = 72;
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
        var scale = Math.max((r * 2) / photo.width, (r * 2) / photo.height);
        ctx.drawImage(photo, cx - photo.width * scale / 2, cy - photo.height * scale / 2,
          photo.width * scale, photo.height * scale);
        ctx.restore();
        ctx.strokeStyle = accent; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        textX = 245;
      }
      ctx.fillStyle = colors[1];
      ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
      ctx.fillText((b.category + ' \u00b7 ' + b.city).toUpperCase(), textX, 120);
      ctx.font = b.fontStyle === 'modern' ? '800 72px "Plus Jakarta Sans", sans-serif' : '700 76px Georgia, serif';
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
      if (social) ctx.fillText(social.replace(/^https?:\/\//, ''), 70, y);
      ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Scan to view our digital visiting card', 70, H - 62);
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
    }).catch(function () { toast('QR image could not load — check your internet and try again.'); });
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

  /* Routing + modal */
  function route() {
    var hash = location.hash || '';
    var m = hash.match(/^#\/c\/(.+)$/);
    if (m) {
      var b = null;
      try { b = S.decodeCard(decodeURIComponent(m[1])); } catch (e) { b = null; }
      if (b && b.name) return showProfile(b);
      $('homeView').classList.add('hidden');
      $('profileView').classList.remove('hidden');
      $('profileCover').innerHTML = '';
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
    document.title = 'Card Sathi — Your Complete Digital Business Identity';
  }
  window.addEventListener('hashchange', route);
  var lastFocus = null;
  function openPrivacy(e) {
    if (e) e.preventDefault();
    lastFocus = document.activeElement;
    $('privacyModal').classList.add('open');
    $('privacyClose').focus();
  }
  function closePrivacy() {
    $('privacyModal').classList.remove('open');
    if (lastFocus) lastFocus.focus();
  }
  $('privacyLink').addEventListener('click', openPrivacy);
  $('privacyClose').addEventListener('click', closePrivacy);
  $('privacyModal').addEventListener('click', function (e) { if (e.target === this) closePrivacy(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && $('privacyModal').classList.contains('open')) closePrivacy();
  });


  /* ---------- Round 2: draft, accent presets, counters, lightbox ---------- */
  var DRAFT_KEY = 'cardsathi_draft_v1';
  var FIELD_IDS = { name:'f-name', owner:'f-owner', category:'f-category', city:'f-city',
    address:'f-address', phone:'f-phone', whatsapp:'f-whatsapp', tagline:'f-tagline',
    description:'f-description', hours:'f-hours', email:'f-email', website:'f-website',
    maps:'f-maps', facebook:'f-facebook', instagram:'f-instagram', tiktok:'f-tiktok',
    youtube:'f-youtube', linkedin:'f-linkedin', googleReview:'f-google-review', services:'f-services',
    servicesPriced:'f-services-priced', offer:'f-offer', areas:'f-areas',
    languages:'f-languages', established:'f-established', enquiry:'f-enquiry',
    accent:'f-accent', fontStyle:'f-font', logoPos:'f-logo-pos', paymentLabel:'f-payment-label' };
  var dirty = false, draftTimer = null, draftRestored = false;
  function collectDraftFields() {
    var out = {};
    Object.keys(FIELD_IDS).forEach(function (k) { out[k] = $(FIELD_IDS[k]).value; });
    return out;
  }
  function saveDraft() {
    try { localStorage.setItem(DRAFT_KEY, S.makeDraft(collectDraftFields(), state.template, state.step)); }
    catch (e) { /* storage full/unavailable: draft is best-effort */ }
  }
  function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} dirty = false; }
  function markDirty() {
    dirty = true;
    clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, 600);
  }
  window.addEventListener('beforeunload', function (e) {
    if (dirty) { saveDraft(); e.preventDefault(); e.returnValue = ''; }
  });
  function applyDraft(d) {
    if (d.fields.category && !Array.from($('f-category').options)
        .some(function (o) { return o.value === d.fields.category; })) {
      var legacy = document.createElement('option');
      legacy.textContent = d.fields.category; legacy.value = d.fields.category;
      $('f-category').appendChild(legacy);
    }
    Object.keys(d.fields).forEach(function (k) {
      if (FIELD_IDS[k]) $(FIELD_IDS[k]).value = d.fields[k];
    });
    $('f-accent-hex').value = $('f-accent').value;
    selectTemplate(d.template);
    goStep(d.step);
    dirty = false; draftRestored = true;
    toast('Draft restored — continue where you left off.');
  }
  (function offerDraft() {
    var raw = null;
    try { raw = localStorage.getItem(DRAFT_KEY); } catch (e) {}
    var d = S.parseDraft(raw);
    if (!d) return;
    $('draftBanner').classList.remove('hidden');
    $('draftContinue').addEventListener('click', function () {
      $('draftBanner').classList.add('hidden'); applyDraft(d);
    });
    $('draftFresh').addEventListener('click', function () {
      $('draftBanner').classList.add('hidden'); clearDraft(); toast('Draft discarded.');
    });
  })();
  $('resetForm').addEventListener('click', function () {
    if (!window.confirm('Reset the form and delete your saved draft on this device?')) return;
    $('bizForm').reset();
    state.photo = state.cover = state.ownerPhoto = state.paymentQr = '';
    ['photoPreview','coverPreview','ownerPreview','paymentPreview'].forEach(function (id) {
      var el = $(id); if (el) { el.removeAttribute('src'); el.style.display = 'none'; }
    });
    $('f-accent').value = '#e8a33d'; $('f-accent-hex').value = '#e8a33d';
    $('successBox').innerHTML = ''; $('formAlert').innerHTML = '';
    clearDraft(); selectTemplate('midnight-gold'); goStep(1);
    toast('Form reset.');
  });
  /* Accent presets + hex sync (easier than the native colour well alone) */
  var ACCENTS = ['#e8a33d','#0e4d3c','#b91c1c','#1d4ed8','#7c3aed','#db2777','#0f766e','#111827'];
  $('accentSwatches').innerHTML = ACCENTS.map(function (c) {
    return '<button type="button" class="accent-swatch" data-accent="' + c +
      '" style="background:' + c + '" aria-label="Use accent colour ' + c + '"></button>';
  }).join('');
  function setAccent(c) {
    if (!/^#[0-9a-f]{6}$/i.test(c)) return;
    $('f-accent').value = c; $('f-accent-hex').value = c; markDirty(); updatePreview();
  }
  $('accentSwatches').addEventListener('click', function (e) {
    var b = e.target.closest('[data-accent]'); if (b) setAccent(b.dataset.accent);
  });
  $('f-accent').addEventListener('input', function () { $('f-accent-hex').value = this.value; });
  $('f-accent-hex').addEventListener('change', function () {
    if (/^#[0-9a-f]{6}$/i.test(this.value.trim())) setAccent(this.value.trim());
    else { this.value = $('f-accent').value; toast('Use a hex colour like #e8a33d.'); }
  });
  /* Character counters on limited fields */
  document.querySelectorAll('#bizForm [maxlength]').forEach(function (input) {
    var max = Number(input.getAttribute('maxlength'));
    if (!max || max > 200) return;
    var counter = document.createElement('span');
    counter.className = 'char-count'; counter.setAttribute('aria-hidden', 'true');
    input.closest('.field').appendChild(counter);
    function update() { counter.textContent = input.value.length + ' / ' + max; }
    input.addEventListener('input', update); update();
  });
  /* Gallery lightbox + profile copy buttons (event delegation, survives re-render) */
  var lightboxReturn = null;
  function closeLightbox() {
    $('lightbox').classList.remove('open');
    if (lightboxReturn) lightboxReturn.focus();
  }
  document.addEventListener('click', function (e) {
    var g = e.target.closest('[data-lightbox]');
    if (g) {
      lightboxReturn = g;
      $('lightboxImg').src = g.dataset.lightbox;
      $('lightbox').classList.add('open');
      $('lightboxClose').focus();
      return;
    }
    var c = e.target.closest('[data-copy]');
    if (c) copyText(c.dataset.copy, c);
  });
  $('lightboxClose').addEventListener('click', closeLightbox);
  $('lightbox').addEventListener('click', function (e) { if (e.target === this) closeLightbox(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && $('lightbox').classList.contains('open')) closeLightbox();
  });

  goStep(1);
  renderDirectory();
  route();
})();
