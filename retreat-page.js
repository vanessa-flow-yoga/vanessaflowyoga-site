/* Retreat landing page: hero video, room pre-selection, read-along text,
   scroll reveal, parallax photos, the moving gallery and the sideways
   "day on retreat" row. */
(function () {
  'use strict';
  var video = document.querySelector('[data-rt-video]');
  if (video) {
    // The photo underneath shows until the clip is actually playing, then the clip fades in.
    video.addEventListener('playing', function () { video.classList.add('rt-playing'); }, {once: true});
    var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var saveData = navigator.connection && navigator.connection.saveData;
    var start = function () {
      var source = video.querySelector('source');
      if (!source.src) { source.src = source.dataset.src; video.load(); }
      video.play().catch(function () {});
    };
    if (!motion.matches && !saveData) start();
    motion.addEventListener('change', function (event) { if (event.matches) video.pause(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) video.pause(); else if (!motion.matches && !saveData) video.play().catch(function () {}); });
  }
  // Save my spot: send the form in the background, then go to this retreat's own
  // thank-you page. Netlify's form setup guide documents this, and it does not
  // depend on which copy of the form Netlify registered (a plain post landed
  // people on Netlify's generic "Thank you" page, 9 Dec 2026). If anything goes
  // wrong, the form posts the ordinary way.
  document.querySelectorAll('form.rt-enquiry').forEach(function (form) {
    form.addEventListener('submit', function (event) {
      if (form.dataset.rtSending || !window.fetch || !window.URLSearchParams) return;
      event.preventDefault();
      form.dataset.rtSending = '1';
      var button = form.querySelector('[type=submit]');
      if (button) button.disabled = true;
      var target = (form.getAttribute('action') || '/retreat-thank-you.html').split('?')[0].replace(/\.html$/, '');
      fetch('/', {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: new URLSearchParams(new FormData(form)).toString()})
        .then(function (response) {
          if (!response.ok) throw new Error('HTTP ' + response.status);
          window.location.assign(target);
        })
        .catch(function () {
          if (button) button.disabled = false;
          HTMLFormElement.prototype.submit.call(form);
        });
    });
  });
  // Room buttons pre-select that room in the form they lead to.
  document.querySelectorAll('[data-room]').forEach(function (link) {
    link.addEventListener('click', function () {
      var target = document.querySelector(link.getAttribute('href'));
      var select = target && target.querySelector('[data-rt-room]');
      if (!select) return;
      var name = link.getAttribute('data-room');
      Array.prototype.forEach.call(select.options, function (option) { if (option.text === name) select.value = option.value; });
    });
  });

  // A day on retreat: arrow buttons and a hint under the row (9 Dec 2026, Vanessa
  // found the sideways movement hard to work). On phones the row swipes, so the
  // arrows slide it one photo at a time. On wide screens the row is pinned and
  // moves with the page, so the arrows scroll the page by one photo's worth.
  (function () {
    var dayEl = document.querySelector('main.rt .rt-day');
    var scroller = dayEl && dayEl.querySelector('.rt-day-track');
    var row = scroller && scroller.querySelector('.rt-timeline');
    if (!row || row.children.length < 2) return;
    var nav = document.createElement('div');
    nav.className = 'rt-wrap rt-day-nav';
    nav.innerHTML = '<p class="rt-day-hint"></p><div class="rt-day-arrows">' +
      '<button type="button" class="rt-day-arrow" data-step="-1" aria-label="Earlier in the day"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>' +
      '<button type="button" class="rt-day-arrow" data-step="1" aria-label="Later in the day"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div>';
    scroller.after(nav);
    var hint = nav.querySelector('.rt-day-hint');
    var back = nav.querySelector('[data-step="-1"]'), next = nav.querySelector('[data-step="1"]');
    var pinned = function () { return dayEl.classList.contains('rt-pinned'); };
    var step = function () {
      var first = row.children[0], second = row.children[1];
      return second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    };
    var smooth = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    nav.addEventListener('click', function (event) {
      var button = event.target.closest('.rt-day-arrow');
      if (!button) return;
      var by = step() * Number(button.getAttribute('data-step'));
      if (pinned()) window.scrollBy({top: by, behavior: smooth});
      else scroller.scrollBy({left: by, behavior: smooth});
    });
    var update = function () {
      var start, end;
      if (pinned()) {
        var box = dayEl.getBoundingClientRect(), travel = dayEl.offsetHeight - window.innerHeight;
        start = box.top >= -2; end = travel <= 0 || -box.top >= travel - 2;
        hint.textContent = 'Keep scrolling, or use the arrows.';
      } else {
        start = scroller.scrollLeft <= 2; end = scroller.scrollLeft >= scroller.scrollWidth - scroller.clientWidth - 2;
        hint.textContent = window.matchMedia('(pointer: fine)').matches ? 'Drag the photos sideways, or use the arrows.' : 'Swipe sideways, or use the arrows.';
      }
      back.disabled = start; next.disabled = end;
    };
    // Mouse dragging, so the row can be pulled sideways on a computer too.
    var drag = null;
    scroller.addEventListener('pointerdown', function (event) {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      drag = {x: event.clientX, left: scroller.scrollLeft, moved: false};
      scroller.classList.add('rt-dragging');
    });
    window.addEventListener('pointermove', function (event) {
      if (!drag) return;
      var dx = event.clientX - drag.x;
      if (Math.abs(dx) > 4) drag.moved = true;
      scroller.scrollLeft = drag.left - dx;
    });
    window.addEventListener('pointerup', function () {
      if (!drag) return;
      var moved = drag.moved;
      drag = null;
      scroller.classList.remove('rt-dragging');
      if (moved) scroller.addEventListener('click', function stop(e) { e.preventDefault(); e.stopPropagation(); scroller.removeEventListener('click', stop, true); }, true);
    });
    scroller.addEventListener('dragstart', function (event) { event.preventDefault(); });
    scroller.addEventListener('scroll', update, {passive: true});
    window.addEventListener('scroll', update, {passive: true});
    window.addEventListener('resize', update);
    setTimeout(update, 0);
  })();

  // Motion. Content is only hidden once this has run, so nothing disappears
  // without JavaScript, and none of it runs for people who ask for reduced motion.
  var main = document.querySelector('main.rt');
  if (!main || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  main.classList.add('rt-anim');
  // Read-along: headings and paragraphs are on the page from the start, faint,
  // and fill in word by word as they move up the screen.
  var readers = [];
  var READ = '.rt-split, .rt-sec-head > *, .rt-intro-grid > div > *, .rt-story > div:not(.rt-frame) > *, .rt-host-grid > div:not(.rt-host-pics) > *, .rt-final > div > *, .rt-day-note';
  var wrapWords = function (el) {
    var walk = function (node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 1) { walk(n); return; }
        if (n.nodeType !== 3 || !n.textContent.trim()) return;
        var bits = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) { bits.appendChild(document.createTextNode(part)); return; }
          var w = document.createElement('span'); w.className = 'rt-w'; w.textContent = part; bits.appendChild(w);
        });
        n.replaceWith(bits);
      });
    };
    walk(el);
  };
  main.querySelectorAll(READ).forEach(function (el) {
    if (el.closest('.rt-hero') || el.hasAttribute('data-rv') || !/^(P|H2|H3|H4|BLOCKQUOTE)$/.test(el.tagName) || el.querySelector('form, ul, ol, img, .rt-btn')) return;
    if (!el.querySelector('.rt-w')) wrapWords(el);
    var list = Array.prototype.slice.call(el.querySelectorAll('.rt-w'));
    if (!list.length) return;
    el.setAttribute('data-rv', 'read');
    readers.push({el: el, words: list, lit: -1});
  });
  var groups = [
    // [elements, kind, stagger in seconds between siblings]
    ['.rt-sec-head > *, .rt-intro-grid > div > *, .rt-story > div:not(.rt-frame) > *, .rt-host-grid > div:not(.rt-host-pics) > *, .rt-final > div > *:not(.rt-frame), .rt-final-card, .rt-day-note, .rt-pay, .rt-faq details', 'text', 0.1],
    ['.rt-hl, .rt-room, .rt-inc, .rt-travel, .rt-rev, .rt-fact', 'text', 0.12],
    ['.rt-frame', 'img', 0.1],
    ['.rt-tl', 'pol', 0.08]
  ];
  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('rt-in');
      seen.unobserve(entry.target);
    });
  }, {rootMargin: '0px 0px -10% 0px', threshold: 0.12});
  groups.forEach(function (group) {
    main.querySelectorAll(group[0]).forEach(function (node) {
      if (node.closest('.rt-hero') || node.hasAttribute('data-rv')) return;
      // A photo inside a card arrives with its card.
      if (group[1] === 'img' && node.closest('.rt-hl, .rt-final-card')) return;
      // Gallery photos are always there; the gallery moves instead.
      if (node.classList.contains('rt-gal-tile')) return;
      node.setAttribute('data-rv', group[1]);
      var index = Array.prototype.indexOf.call(node.parentNode.children, node);
      node.style.setProperty('--rv-d', Math.min(index * group[2], 0.5) + 's');
      seen.observe(node);
    });
  });
  // Thank-you polaroids drop in together once their row is on screen.
  main.querySelectorAll('.rt-ty-pols').forEach(function (row) { seen.observe(row); });
  // Read-along text is never hidden; it only marks itself in so highlights draw.
  readers.forEach(function (r) { seen.observe(r.el); });
  // Photos inside highlight cards settle once their card is in.
  main.querySelectorAll('.rt-hl .rt-frame').forEach(function (node) {
    node.setAttribute('data-rv', 'img');
    node.style.setProperty('--rv-d', '.15s');
    seen.observe(node);
  });

  // Parallax. Each framed photo drifts by its own speed as it crosses the
  // screen; values ease towards their target every frame so motion glides.
  var view = window.innerHeight;
  var drifting = [];
  main.querySelectorAll('[data-par]').forEach(function (node) {
    var img = node.querySelector('img');
    if (img) drifting.push({frame: node, img: img, speed: parseFloat(node.getAttribute('data-par')) || 0.1, now: 0, goal: 0});
  });
  // Gallery columns: odd columns rise and even ones sink as the gallery passes.
  // From six photos there are two copies (three columns, and two for phones);
  // only the one on screen is moved.
  var allCols = Array.prototype.slice.call(main.querySelectorAll('.rt-cols'));
  var cols = null, colEls = [];
  var colNow = 0, run = 150;
  var measureCols = function () {
    cols = allCols.filter(function (c) { return c.offsetHeight > 0; })[0] || null;
    colEls = cols ? Array.prototype.slice.call(cols.querySelectorAll('.rt-col')) : [];
    if (cols) run = parseFloat(getComputedStyle(cols).getPropertyValue('--run')) || 150;
  };
  measureCols();
  var heroes = Array.prototype.slice.call(main.querySelectorAll('.rt-hero .rt-poster'));
  var hero = heroes[0];
  var heroText = main.querySelector('.rt-hero-inner');
  var heroNow = 0;

  // The day row: on wide, tall enough screens the section is pinned and the
  // row slides sideways as the page scrolls. Otherwise it swipes.
  var day = main.querySelector('.rt-day');
  var track = day && day.querySelector('.rt-timeline');
  var dayDistance = 0, dayNow = 0, bar = null;
  function layoutDay() {
    if (!day || !track) return;
    // Pinning (the page holds still while the row slides) was retired on 9 Dec 2026:
    // Vanessa found it moved too little and hid the arrows. Every screen now gets
    // the slide-through row with arrows, and mouse dragging on computers.
    var pin = false;
    day.classList.toggle('rt-pinned', pin);
    if (!pin) { day.style.height = ''; track.style.removeProperty('--tx'); return; }
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'rt-wrap rt-day-progress';
      bar.setAttribute('aria-hidden', 'true');
      bar.innerHTML = '<i></i>';
      track.parentNode.after(bar);
    }
    var scroller = track.parentNode;
    var pad = parseFloat(getComputedStyle(scroller).paddingLeft) || 0;
    dayDistance = Math.max(0, track.scrollWidth + pad * 2 - scroller.clientWidth);
    day.style.height = (window.innerHeight + dayDistance) + 'px';
  }

  var running = false;
  function frame() {
    var y = window.scrollY;
    var moving = false;
    var ease = function (now, goal) { var next = now + (goal - now) * 0.12; if (Math.abs(goal - next) > 0.05) moving = true; else next = goal; return next; };
    if (hero && y < view * 1.4) {
      heroNow = ease(heroNow, y * 0.35);
      heroes.forEach(function (h) { h.style.setProperty('--rt-par', heroNow.toFixed(1) + 'px'); });
      if (heroText) heroText.style.setProperty('--rt-hy', Math.min(y / (view * 0.75), 1).toFixed(3));
    }
    // Measure everything first, then move, so the browser lays out once a frame.
    var boxes = drifting.map(function (d) { return d.frame.getBoundingClientRect(); });
    var top = day ? day.getBoundingClientRect().top : 0;
    var colBox = cols ? cols.getBoundingClientRect() : null;
    var readBoxes = readers.map(function (r) { return r.el.getBoundingClientRect(); });
    for (var i = 0; i < drifting.length; i++) {
      var d = drifting[i], box = boxes[i];
      if (box.bottom < -200 || box.top > view + 200) continue;
      // How far the frame's centre is from the screen's centre, scaled by speed,
      // and never further than the photo's spare edge allows.
      var room = box.height * 0.07;
      d.goal = Math.max(-room, Math.min(room, (view / 2 - (box.top + box.height / 2)) * d.speed));
      var next = ease(d.now, d.goal);
      if (next !== d.now || !d.set) { d.now = next; d.set = true; d.img.style.setProperty('--py', d.now.toFixed(1) + 'px'); }
    }
    // Read-along: a block starts filling as its top passes 88% of the screen and
    // is full by the time its bottom reaches about 60%.
    for (var r = 0; r < readers.length; r++) {
      var rd = readers[r], rb = readBoxes[r];
      var p = Math.max(0, Math.min(1, (view * 0.88 - rb.top) / (rb.height + view * 0.28)));
      var lit = Math.round(p * rd.words.length * 4) / 4;
      if (lit === rd.lit) continue;
      rd.lit = lit;
      for (var w = 0; w < rd.words.length; w++) rd.words[w].style.setProperty('--o', (0.14 + 0.86 * Math.max(0, Math.min(1, lit - w))).toFixed(2));
    }
    if (colBox && colBox.bottom > -200 && colBox.top < view + 200) {
      // -1 as the gallery enters at the bottom, 1 as it leaves at the top.
      var along = Math.max(-1, Math.min(1, ((view - colBox.top) / (view + colBox.height)) * 2 - 1));
      colNow = ease(colNow, along * run * 0.9);
      colEls.forEach(function (c) { c.style.setProperty('--cy', (colNow * Number(c.getAttribute('data-col'))).toFixed(1) + 'px'); });
    }
    if (day && day.classList.contains('rt-pinned') && dayDistance) {
      var progress = Math.max(0, Math.min(1, -top / dayDistance));
      dayNow = ease(dayNow, -progress * dayDistance);
      track.style.setProperty('--tx', dayNow.toFixed(1) + 'px');
      if (bar) bar.firstChild.style.setProperty('--tp', (-dayNow / dayDistance).toFixed(3));
    }
    if (moving) window.requestAnimationFrame(frame); else running = false;
  }
  function kick() { if (!running) { running = true; window.requestAnimationFrame(frame); } }
  window.addEventListener('scroll', kick, {passive: true});
  window.addEventListener('resize', function () { view = window.innerHeight; measureCols(); layoutDay(); kick(); });
  // Polaroid photos load lazily; measure the row again once they are in.
  if (track) track.querySelectorAll('img').forEach(function (img) { if (!img.complete) img.addEventListener('load', layoutDay, {once: true}); });
  layoutDay();
  kick();
})();
