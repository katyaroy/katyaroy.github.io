/* Visit statistics for the portfolio.
   The counter is Umami (umami.is): no cookies, no personal data. It records page views on its own.
   This file adds what the counter does not record: which link or picture was clicked, how far a page
   was scrolled, how long it stayed open in front of the visitor and which section held their attention.
   Nothing here is needed to read a page. If the counter is blocked or this file is missing, every page
   works the same, and a click never waits for a statistics request.
   Not counted: local copies of the site, browsers that send "Do Not Track", and any browser in which
   /?stats=off was opened once (/?stats=on turns the counting back on). */
(function () {
  'use strict';
  var w = window, d = document, loc = w.location;

  function note(text) {
    var el = d.createElement('div');
    el.setAttribute('role', 'status');
    el.textContent = text;
    el.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:300;box-sizing:border-box;max-width:calc(100vw - 32px);' +
      'padding:10px 14px;border-radius:10px;background:#6E1423;color:#fff;' +
      'font:500 13px/1.4 "Noto Sans",system-ui,sans-serif;box-shadow:0 6px 24px -8px rgba(0,0,0,.35)';
    (d.body || d.documentElement).appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 7000);
  }

  // 1. The switch for one's own browser: /?stats=off and /?stats=on. /?stats=debug also prints every
  //    event to the console. The parameter leaves the address before the counter reads it.
  var found = /[?&]stats=(off|on|debug)(?=&|$)/.exec(loc.search);
  var mode = found ? found[1] : '';
  if (mode) {
    var saved = true;
    try {
      if (mode === 'off') w.localStorage.setItem('umami.disabled', '1');
      if (mode === 'on') w.localStorage.removeItem('umami.disabled');
    } catch (e) { saved = false; }
    try {
      var rest = loc.search.slice(1).split('&').filter(function (p) { return p && p.indexOf('stats=') !== 0; }).join('&');
      w.history.replaceState(w.history.state, '', loc.pathname + (rest ? '?' + rest : '') + loc.hash);
    } catch (e) {}
    if (mode !== 'debug') {
      note(!saved ? 'This browser did not let the setting be saved.'
        : mode === 'off' ? 'Visits from this browser are no longer counted.'
        : 'Visits from this browser are counted again.');
    }
  }

  // 2. Short names for the pages, as they appear in the reports.
  var PAGES = {
    '': 'Home', 'index.html': 'Home',
    'runplan.html': 'RunPlan', 'runplan-watch.html': 'Watch', 'runplan-feedback.html': 'Emails',
    'runplan-voice.html': 'Voice Cues', 'runplan-how-i-work.html': 'How I work',
    'kedo.html': 'Personnel EDI', 'documentsearch.html': 'Document Search', 'autoship.html': 'Autoship'
  };
  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function file(path) {
    var f = String(path || '').split('?')[0].split('#')[0].split('/').pop();
    try { f = decodeURIComponent(f); } catch (e) {}
    return f.toLowerCase();
  }
  function pageName(path) { var f = file(path); return PAGES.hasOwnProperty(f) ? PAGES[f] : f; }
  var page = pageName(loc.pathname);

  // 3. Sending. An event that fires before the counter has loaded waits in a short queue.
  var log = mode === 'debug' ? (w.__stats = []) : null;
  var queue = [];
  function flush() {
    if (!(w.umami && typeof w.umami.track === 'function')) { if (queue.length > 20) queue.shift(); return; }
    while (queue.length) {
      var ev = queue.shift();
      try { w.umami.track(ev[0], ev[1]); } catch (e) {}
    }
  }
  function send(name, data) {
    if (name.length > 50) name = name.slice(0, 49) + '…';   // the counter's limit for a name
    if (log) { log.push([name, data]); try { console.log('[stats]', name, JSON.stringify(data)); } catch (e) {} }
    queue.push([name, data]);
    flush();
  }
  w.addEventListener('load', flush);

  // The home page is one page, whether it was opened as "/" or as "/index.html".
  w.statsBeforeSend = function (type, payload) {
    try {
      ['url', 'referrer'].forEach(function (key) {
        if (payload && typeof payload[key] === 'string') payload[key] = payload[key].replace(/\/index\.html(?=$|[?#])/, '/');
      });
    } catch (e) {}
    return payload;
  };

  // A page restored by the Back button does not reload, so the counter would miss that view.
  w.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    try { if (w.umami && w.umami.track) w.umami.track(); } catch (err) {}
  });

  // 4. How far the page is scrolled, 0 to 100: the same measure as the thin reading line on top.
  function depth() {
    var max = d.documentElement.scrollHeight - w.innerHeight;
    return max > 0 ? Math.max(0, Math.min(100, Math.round(w.scrollY / max * 100))) : 100;
  }
  function sectionOf(el) {
    var s = el.closest('section'), h = s && s.querySelector('h2');
    return h ? clean(h.textContent) : '';
  }

  // 5. Clicks on links and pictures. Nothing is held back: the request leaves while the link opens.
  function linkName(a, data) {
    var href = a.getAttribute('href') || '', u;
    if (/^mailto:/i.test(href)) return 'Email';
    try { u = new URL(a.href, loc.href); } catch (e) { return ''; }
    if (!/^(https?|file):$/.test(u.protocol)) return '';
    if (u.host !== loc.host) {
      data.to = u.host;
      if (/(^|\.)linkedin\.com$/.test(u.host)) return 'LinkedIn';
      if (/(^|\.)runplan\.app$/.test(u.host)) return 'RunPlan site';
      if (u.host === 'apps.apple.com') return 'App Store';
      return 'Outbound: ' + u.host;
    }
    if (/\.pdf$/i.test(u.pathname)) return 'Resume PDF';
    data.to = pageName(u.pathname);
    if (a.classList.contains('case')) return 'Case card: ' + data.to;
    if (a.classList.contains('dcard')) return 'Deep dive card: ' + data.to;
    if (a.classList.contains('dive')) return 'Deep dive link: ' + data.to;
    if (a.classList.contains('id')) return 'Nav: header';
    if (a.closest('p, li')) return 'Text link: ' + data.to;       // a link inside running text
    return 'Nav: ' + clean(a.textContent.replace(/[←→↗]/g, ''));
  }
  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var a = t.closest('a[href]'), data = { page: page, at: depth() }, name = '';
    if (a) {
      name = linkName(a, data);
    } else {
      var img = t.closest('img');
      if (!img || t.closest('.lb')) return;          // a click that closes the enlarged picture
      var zoom = false;
      try { zoom = w.getComputedStyle(img).cursor === 'zoom-in'; } catch (err) {}
      name = zoom ? 'Image zoom' : 'Image click';
      data.image = file(img.currentSrc || img.src);
    }
    var sec = sectionOf(a || t);
    if (sec) data.section = sec;
    if (name) send(name, data);
  }
  d.addEventListener('click', onClick, true);
  d.addEventListener('auxclick', function (e) {         // the middle button opens a link in a new tab
    if (e.button === 1 && e.target && e.target.closest && e.target.closest('a[href]')) onClick(e);
  }, true);
  d.addEventListener('copy', function () {
    var s = '';
    try { s = String(w.getSelection()); } catch (e) {}
    if (s.length < 80 && /\S+@\S+\.\S+/.test(s)) send('Email copied', { page: page });
  });
  d.addEventListener('play', function (e) {
    var v = e.target;
    if (v && v.tagName === 'VIDEO' && !v.autoplay) send('Video play', { page: page, video: file(v.currentSrc || v.src), section: sectionOf(v) });
  }, true);
  w.addEventListener('beforeprint', function () { send('Print', { page: page }); });

  // 6. Scroll depth: 25, 50, 75 and 100%, once each, and only after the visitor has scrolled.
  var MARKS = [25, 50, 75, 100], mark = 0, scrollQueued = false;
  var lastAct = Date.now();
  function checkScroll() {
    scrollQueued = false;
    if (!(w.scrollY > 0)) return;
    var p = depth();
    while (mark < MARKS.length && p >= Math.min(MARKS[mark], 97)) send('Scrolled ' + MARKS[mark++] + '%', { page: page });
  }
  w.addEventListener('scroll', function () {
    lastAct = Date.now();
    if (!scrollQueued) { scrollQueued = true; setTimeout(checkScroll, 150); }
  }, { passive: true });
  ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(function (type) {
    w.addEventListener(type, function () { lastAct = Date.now(); }, { passive: true, capture: true });
  });

  // 7. Time. A second counts only while the page is the visible tab and the visitor did something
  //    in the last minute. "Stayed" is the whole page; "Read" is one section that was at reading
  //    height (40% from the top of the window) for 10 seconds in total.
  var STAYS = [[30, '30 s'], [60, '1 min'], [120, '2 min'], [300, '5 min']], stay = 0, seen = 0;
  var READ_AFTER = 10, IDLE_AFTER = 60000;
  var blocks = [].map.call(d.querySelectorAll('main section'), function (el) {
    var h = el.querySelector('h2');
    return h ? { el: el, title: clean(h.textContent), t: 0, sent: false } : null;
  }).filter(Boolean);
  var top = { el: null, title: 'Top of the page', t: 0, sent: false };
  function currentBlock() {
    if (!blocks.length) return null;
    var y = w.innerHeight * 0.4;
    for (var i = 0; i < blocks.length; i++) {
      var r = blocks[i].el.getBoundingClientRect();
      if (r.top <= y && r.bottom > y) return blocks[i];
    }
    return blocks[0].el.getBoundingClientRect().top > y ? top : null;
  }
  var lastTick = Date.now();
  setInterval(function () {
    var now = Date.now(), dt = Math.min(now - lastTick, 1500) / 1000;
    lastTick = now;
    if (d.visibilityState !== 'visible' || now - lastAct > IDLE_AFTER) return;
    seen += dt;
    while (stay < STAYS.length && seen >= STAYS[stay][0]) send('Stayed ' + STAYS[stay++][1], { page: page });
    var b = currentBlock();
    if (!b || b.sent) return;
    b.t += dt;
    if (b.t >= READ_AFTER) { b.sent = true; send('Read: ' + page + ' / ' + b.title, { page: page, section: b.title }); }
  }, 1000);
})();
