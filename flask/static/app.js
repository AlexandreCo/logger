/* Journal Wi-Fi : rendu de la frise de présence des appareils */
(function () {
  'use strict';

  var HOUR = 3600, DAY = 86400;
  var TYPES = {
    smartphone: 'Téléphone', laptop: 'Portable', workstation: 'PC fixe', tablet: 'Tablette',
    multimedia_device: 'Multimédia', vg_console: 'Console', networking_device: 'Réseau',
    printer: 'Imprimante', television: 'TV', car: 'Voiture', nas: 'NAS', ip_camera: 'Caméra',
    ip_phone: 'Téléphone IP', freebox_player: 'Freebox', freebox_hd: 'Freebox', other: 'Autre'
  };

  function typeLabel(t) { return TYPES[t] || (t ? t.replace(/_/g, ' ') : 'Autre'); }

  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'class') e.className = attrs[k];
      else if (k === 'style') e.style.cssText = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    (children || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }

  // ---------- formatage ----------
  function fmtDate(ts, opts) {
    if (!ts) return '—';
    var d = new Date(ts * 1000), now = new Date();
    var o = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' };
    if (d.getFullYear() !== now.getFullYear()) o.year = 'numeric';
    return d.toLocaleString('fr-FR', Object.assign(o, opts || {}));
  }
  function fmtDuration(s) {
    s = Math.round(s);
    if (s < 60) return s + ' s';
    var m = Math.round(s / 60);
    if (m < 60) return m + ' min';
    var h = Math.floor(m / 60); m = m % 60;
    if (h < 48) return h + ' h' + (m ? ' ' + String(m).padStart(2, '0') : '');
    var d = Math.floor(h / 24); h = h % 24;
    return d + ' j' + (h ? ' ' + h + ' h' : '');
  }
  function fmtAgo(ts, now) {
    if (!ts) return 'jamais';
    var s = now - ts;
    if (s < 90) return 'à l’instant';
    return 'il y a ' + fmtDuration(s);
  }
  function pct(x) {
    if (x <= 0) return '0 %';
    if (x < 0.01) return '<1 %';
    return Math.round(x * 100) + ' %';
  }
  function formatDates(root) {
    root.querySelectorAll('[data-ts]').forEach(function (e) {
      var ts = parseInt(e.getAttribute('data-ts'), 10);
      e.textContent = ts > 0 ? fmtDate(ts) : '—';
    });
    root.querySelectorAll('[data-duration]').forEach(function (e) {
      e.textContent = fmtDuration(parseInt(e.getAttribute('data-duration'), 10));
    });
    root.querySelectorAll('.badge[data-type]').forEach(function (e) {
      e.textContent = typeLabel(e.getAttribute('data-type'));
    });
  }

  // ---------- axe des temps ----------
  var STEPS = [300, 900, 1800, HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 7 * DAY];
  function ticks(from, to, wanted) {
    var span = to - from, step = STEPS[STEPS.length - 1];
    for (var i = 0; i < STEPS.length; i++) if (span / STEPS[i] <= wanted) { step = STEPS[i]; break; }
    var out = [];
    // aligne le premier repère sur l'heure locale (ex. 00:00, 06:00, 12:00…)
    var d = new Date(from * 1000);
    if (step >= DAY) d.setHours(0, 0, 0, 0);
    else if (step >= HOUR) d.setHours(d.getHours() - d.getHours() % (step / HOUR), 0, 0, 0);
    else d.setMinutes(d.getMinutes() - d.getMinutes() % (step / 60), 0, 0);
    var t = Math.floor(d.getTime() / 1000);
    while (t < from) t += step;
    for (; t <= to; t += step) {
      var dt = new Date(t * 1000);
      var midnight = dt.getHours() === 0 && dt.getMinutes() === 0;
      var label;
      if (step >= DAY) label = dt.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
      else if (midnight) label = dt.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
      else label = dt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      out.push({ t: t, label: label, day: midnight && step < DAY });
    }
    return out;
  }

  // ---------- frise ----------
  // rows: [{label, href, badge, online, segments:[[s,e,state]], pctText, title}]
  function renderTimeline(box, rows, from, to, now, emptyText) {
    box.textContent = '';
    var tip = document.getElementById('tooltip');
    if (tip) tip.hidden = true;
    if (!rows.length) { box.appendChild(el('p', { class: 'empty', text: emptyText || 'Aucun appareil.' })); return; }
    var span = to - from;
    var pos = function (t) { return ((t - from) / span * 100).toFixed(3) + '%'; };
    var wanted = Math.max(3, Math.floor((box.clientWidth - 300) / 90));
    var tk = ticks(from, to, wanted);

    var axisTicks = el('div', { class: 'ticks' }, tk.map(function (x) {
      return el('span', { class: 'tick' + (x.day ? ' day' : ''), style: 'left:' + pos(x.t), text: x.label });
    }));
    box.appendChild(el('div', { class: 'tl-axis' }, [el('span'), axisTicks, el('span')]));

    var lines = el('div', { class: 'lines' }, tk.map(function (x) {
      return el('span', { class: 'line', style: 'left:' + pos(x.t) });
    }));
    if (now > from && now < to) lines.appendChild(el('span', { class: 'line now', style: 'left:' + pos(now), title: 'maintenant' }));
    var wrap = el('div', { class: 'tl-rows' }, [el('div', { class: 'tl-grid' }, [el('span'), lines, el('span')])]);

    rows.forEach(function (r) {
      var name = el('div', { class: 'tl-name' }, [
        r.online === undefined ? null : el('span', { class: 'dot' + (r.online ? ' on' : ''), title: r.online ? 'connecté' : 'déconnecté' }),
        r.href ? el('a', { href: r.href, text: r.label, title: r.title || r.label }) : el('span', { text: r.label }),
        r.badge ? el('span', { class: 'badge', text: r.badge }) : null
      ]);
      var track = el('div', { class: 'tl-track' }, r.segments.map(function (s) {
        return el('span', {
          class: 'tl-seg ' + (s[2] === 1 ? 'on' : 'off'),
          style: 'left:' + pos(s[0]) + ';width:calc(' + ((s[1] - s[0]) / span * 100).toFixed(3) + '% + 0.5px)',
          'data-s': s[0], 'data-e': s[1], 'data-state': s[2], 'data-name': r.label
        });
      }));
      wrap.appendChild(el('div', { class: 'tl-row' }, [name, track, el('span', { class: 'tl-pct', text: r.pctText || '', title: 'temps connecté sur la période' })]));
    });
    box.appendChild(wrap);
  }

  // infobulle partagée
  function setupTooltip() {
    var tip = document.getElementById('tooltip');
    if (!tip) return;
    document.addEventListener('mousemove', function (ev) {
      var seg = ev.target.closest && ev.target.closest('.tl-seg');
      if (!seg) { tip.hidden = true; return; }
      var s = +seg.dataset.s, e = +seg.dataset.e;
      tip.textContent = '';
      tip.appendChild(el('b', { text: seg.dataset.name + ' — ' + (seg.dataset.state === '1' ? 'connecté' : 'déconnecté') }));
      tip.appendChild(document.createTextNode(fmtDate(s) + ' → ' + fmtDate(e)));
      tip.appendChild(el('br'));
      tip.appendChild(document.createTextNode('durée : ' + fmtDuration(e - s)));
      tip.hidden = false;
      var x = ev.clientX + 14, y = ev.clientY + 14;
      var w = tip.offsetWidth, h = tip.offsetHeight;
      if (x + w > window.innerWidth - 8) x = ev.clientX - w - 14;
      if (y + h > window.innerHeight - 8) y = ev.clientY - h - 14;
      tip.style.left = x + 'px'; tip.style.top = y + 'px';
    });
  }

  function getJSON(url) {
    return fetch(url, { headers: { Accept: 'application/json' } }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function toLocalInput(ts) {
    var d = new Date(ts * 1000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  }

  // ---------- page d'accueil ----------
  function dashboard() {
    var q = new URLSearchParams(location.search);
    var state = {
      range: parseInt(q.get('range'), 10) || DAY,
      to: q.get('to') ? parseInt(q.get('to'), 10) : null,   // null = jusqu'à maintenant (live)
      from: q.get('from') ? parseInt(q.get('from'), 10) : null,
      data: null
    };
    if (state.from && state.to) state.range = state.to - state.from;
    else if (state.to) state.from = state.to - state.range;

    var box = document.getElementById('timeline');
    var search = document.getElementById('search');
    var typeFilter = document.getElementById('type-filter');
    var sortSel = document.getElementById('sort');
    var showIdle = document.getElementById('show-idle');
    var prefs = {};
    try { prefs = JSON.parse(localStorage.getItem('wifilog') || '{}'); } catch (e) { /* ignore */ }
    sortSel.value = prefs.sort || 'status';
    showIdle.checked = !!prefs.showIdle;

    function savePrefs() {
      localStorage.setItem('wifilog', JSON.stringify({ sort: sortSel.value, showIdle: showIdle.checked }));
    }

    function bounds() {
      var now = Math.floor(Date.now() / 1000);
      if (state.to === null) return { from: now - state.range, to: now, live: true };
      return { from: state.from, to: state.to, live: false };
    }

    function pushUrl() {
      var p = new URLSearchParams();
      if (state.to === null) { if (state.range !== DAY) p.set('range', state.range); }
      else { p.set('from', state.from); p.set('to', state.to); }
      var s = p.toString();
      history.replaceState(null, '', s ? '?' + s : location.pathname);
    }

    function updateControls() {
      var b = bounds();
      document.querySelectorAll('[data-range]').forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(+btn.dataset.range === state.range));
      });
      document.getElementById('range-label').textContent = fmtDate(b.from) + ' → ' + (b.live ? 'maintenant' : fmtDate(b.to));
      document.getElementById('next').disabled = b.live;
      document.getElementById('now').disabled = b.live;
      document.getElementById('from-input').value = toLocalInput(b.from);
      document.getElementById('to-input').value = toLocalInput(b.to);
    }

    function load() {
      var b = bounds();
      updateControls();
      pushUrl();
      return getJSON('api/timeline?from=' + b.from + '&to=' + b.to).then(function (data) {
        state.data = data;
        fillTypes(data.hosts);
        render();
      }).catch(function (err) {
        box.textContent = '';
        box.appendChild(el('p', { class: 'empty', text: 'Impossible de charger les données (' + err.message + ').' }));
      });
    }

    function fillTypes(hosts) {
      var current = typeFilter.value;
      var types = Array.from(new Set(hosts.map(function (h) { return h.type; }))).sort(function (a, b) {
        return typeLabel(a).localeCompare(typeLabel(b), 'fr');
      });
      typeFilter.length = 1;
      types.forEach(function (t) { typeFilter.appendChild(el('option', { value: t, text: typeLabel(t) })); });
      typeFilter.value = types.indexOf(current) >= 0 ? current : '';
    }

    function render() {
      var data = state.data;
      if (!data) return;
      var span = data.to - data.from;
      var term = search.value.trim().toLowerCase();
      var hosts = data.hosts;

      var active = hosts.filter(function (h) { return h.online_seconds > 0; });
      document.getElementById('stat-online').textContent = hosts.filter(function (h) { return h.online; }).length;
      document.getElementById('stat-active').textContent = active.length;
      document.getElementById('stat-known').textContent = hosts.length;
      var lastUpdate = Math.max.apply(null, hosts.map(function (h) { return h.last_update; }).concat([0]));
      var upd = document.getElementById('stat-update');
      upd.textContent = lastUpdate ? fmtAgo(lastUpdate, data.now) : '—';
      upd.title = lastUpdate ? fmtDate(lastUpdate) : '';
      upd.style.color = lastUpdate && data.now - lastUpdate > 15 * 60 ? '#d97706' : '';

      var list = hosts.filter(function (h) {
        if (!showIdle.checked && h.online_seconds <= 0 && !h.online) return false;
        if (typeFilter.value && h.type !== typeFilter.value) return false;
        if (term && (h.name + ' ' + h.device_id + ' ' + typeLabel(h.type)).toLowerCase().indexOf(term) < 0) return false;
        return true;
      });
      var byName = function (a, b) { return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }); };
      var sorters = {
        name: byName,
        status: function (a, b) { return (b.online - a.online) || (b.online_seconds - a.online_seconds) || byName(a, b); },
        uptime: function (a, b) { return (b.online_seconds - a.online_seconds) || byName(a, b); },
        type: function (a, b) { return typeLabel(a.type).localeCompare(typeLabel(b.type), 'fr') || byName(a, b); }
      };
      list.sort(sorters[sortSel.value] || sorters.status);

      var hidden = hosts.length - list.length;
      renderTimeline(box, list.map(function (h) {
        return {
          label: h.name,
          href: 'host/' + encodeURIComponent(h.name),
          title: h.name + ' · ' + h.device_id + (h.online ? ' · connecté' : ' · vu ' + fmtAgo(h.last_seen, data.now)),
          badge: typeLabel(h.type),
          online: h.online,
          segments: h.segments,
          pctText: pct(h.online_seconds / span)
        };
      }), data.from, data.to, data.now,
      hidden ? 'Aucun appareil actif sur cette période (' + hidden + ' masqué' + (hidden > 1 ? 's' : '') + ').' : 'Aucun appareil.');
    }

    document.querySelectorAll('[data-range]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.range = +btn.dataset.range;
        if (state.to !== null) state.from = state.to - state.range;
        load();
      });
    });
    function shift(dir) {
      var b = bounds();
      var to = b.to + dir * state.range;
      var now = Math.floor(Date.now() / 1000);
      if (to >= now) { state.to = null; state.from = null; }
      else { state.to = to; state.from = to - state.range; }
      load();
    }
    document.getElementById('prev').addEventListener('click', function () { shift(-1); });
    document.getElementById('next').addEventListener('click', function () { shift(1); });
    document.getElementById('now').addEventListener('click', function () { state.to = null; state.from = null; load(); });
    document.getElementById('custom-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = Math.floor(new Date(document.getElementById('from-input').value).getTime() / 1000);
      var t = Math.floor(new Date(document.getElementById('to-input').value).getTime() / 1000);
      if (!(f < t)) { alert('La date de début doit précéder la date de fin.'); return; }
      state.from = f; state.to = t; state.range = t - f;
      this.closest('details').open = false;
      load();
    });
    search.addEventListener('input', render);
    typeFilter.addEventListener('change', render);
    sortSel.addEventListener('change', function () { savePrefs(); render(); });
    showIdle.addEventListener('change', function () { savePrefs(); render(); });
    var resizeTimer;
    window.addEventListener('resize', function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 150); });
    document.addEventListener('keydown', function (ev) {
      if (ev.target.matches('input, select, textarea')) return;
      if (ev.key === 'ArrowLeft') shift(-1);
      else if (ev.key === 'ArrowRight' && state.to !== null) shift(1);
      else if (ev.key === '/') { ev.preventDefault(); search.focus(); }
    });

    // rafraîchissement automatique en mode « maintenant »
    setInterval(function () { if (state.to === null && !document.hidden) load(); }, 60 * 1000);
    setupTooltip();
    load();
  }

  // ---------- page d'un appareil ----------
  function hostPage(name) {
    formatDates(document);
    setupTooltip();
    var now = Math.floor(Date.now() / 1000);
    var from = now - 30 * DAY;
    getJSON('../api/timeline?host=' + encodeURIComponent(name) + '&from=' + from + '&to=' + now).then(function (data) {
      var h = data.hosts[0];
      if (!h) return;
      document.getElementById('host-dot').classList.toggle('on', h.online);
      function online(a, b) {
        return h.segments.reduce(function (acc, s) {
          return acc + (s[2] === 1 ? Math.max(0, Math.min(s[1], b) - Math.max(s[0], a)) : 0);
        }, 0);
      }
      [[1, 'up-1'], [7, 'up-7'], [30, 'up-30']].forEach(function (x) {
        var sec = online(data.now - x[0] * DAY, data.now);
        var e = document.getElementById(x[1]);
        e.textContent = fmtDuration(sec);
        e.title = pct(sec / (x[0] * DAY)) + ' du temps';
      });

      // une ligne par jour, de minuit à minuit
      var rows = [];
      var d = new Date(data.now * 1000); d.setHours(0, 0, 0, 0);
      for (var i = 0; i < 7; i++) {
        rows.push({ start: Math.floor(d.getTime() / 1000) });
        d.setDate(d.getDate() - 1);
      }
      // chaque jour est ramené sur l'axe 00:00 → 24:00 d'aujourd'hui
      var rows0 = rows[0].start;
      rows.forEach(function (r) {
        var off = r.start - rows0;
        r.segments = h.segments.filter(function (s) { return s[1] > r.start && s[0] < r.start + DAY; }).map(function (s) {
          return [Math.max(s[0], r.start) - off, Math.min(s[1], r.start + DAY) - off, s[2]];
        });
      });
      renderTimeline(document.getElementById('days'), rows.map(function (r, idx) {
        var label = idx === 0 ? 'Aujourd’hui' : idx === 1 ? 'Hier'
          : new Date(r.start * 1000).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' });
        var on = r.segments.reduce(function (a, s) { return a + (s[2] === 1 ? s[1] - s[0] : 0); }, 0);
        return { label: label, segments: r.segments, pctText: on ? fmtDuration(on) : '' };
      }), rows0, rows0 + DAY, data.now, 'Pas de données.');
      // les dates des infobulles doivent rester celles du vrai jour : on les corrige
      document.querySelectorAll('#days .tl-row').forEach(function (row, idx) {
        var off = rows[idx].start - rows0;
        row.querySelectorAll('.tl-seg').forEach(function (s) {
          s.dataset.s = +s.dataset.s + off; s.dataset.e = +s.dataset.e + off;
          s.dataset.name = idx === 0 ? 'Aujourd’hui' : idx === 1 ? 'Hier' : row.querySelector('.tl-name').textContent;
        });
      });
    }).catch(function () { /* la page reste utilisable sans la frise */ });
  }

  window.WifiLog = { dashboard: dashboard, hostPage: hostPage, formatDates: formatDates };
})();
