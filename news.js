/* 뉴스: 코인·경제 뉴스 RSS를 모아서 오른쪽 창에 보여줌 (무료 RSS → JSON 중계 사용) */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var SRC = [
    { id: 'cd', name: '코인데스크', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/' },
    { id: 'ct', name: '코인텔레그래프', url: 'https://cointelegraph.com/rss' },
    { id: 'gk', name: '비트코인(한국어)', url: 'https://news.google.com/rss/search?q=' + encodeURIComponent('비트코인 OR 이더리움') + '&hl=ko&gl=KR&ceid=KR:ko' },
    { id: 'ge', name: '경제·증시(한국어)', url: 'https://news.google.com/rss/search?q=' + encodeURIComponent('연준 OR 금리 OR 나스닥 OR 환율') + '&hl=ko&gl=KR&ceid=KR:ko' }
  ];
  var CFG = J.store('juno.news') || { on: { cd: true, ct: true, gk: true, ge: true }, kw: '' };
  var fileAge = 0, items = [], status = {}, listEl, statEl, timer = null, loading = false;

  function save() { J.store('juno.news', CFG); }
  function tfetch(u, ms) {   // 응답이 없으면 포기 (무한 '불러오는 중' 방지)
    var c = typeof AbortController !== 'undefined' ? new AbortController() : null, t = setTimeout(function () { if (c) c.abort(); }, ms || 8000);
    return fetch(u, c ? { signal: c.signal } : {}).then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; });
  }
  function ago(t) {
    var m = Math.floor((Date.now() - t) / 60000);
    if (m < 1) return '방금'; if (m < 60) return m + '분 전'; if (m < 1440) return Math.floor(m / 60) + '시간 전'; return Math.floor(m / 1440) + '일 전';
  }
  function viaJson(u) {
    return tfetch('https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(u)).then(function (r) { return r.json(); }).then(function (j) {
      if (j.status !== 'ok') throw new Error('x');
      return j.items.map(function (i) { return { title: i.title, link: i.link, t: Date.parse((i.pubDate || '').replace(' ', 'T') + 'Z') || Date.parse(i.pubDate) || Date.now() }; });
    });
  }
  function viaXml(u) {
    return tfetch('https://api.allorigins.win/raw?url=' + encodeURIComponent(u)).then(function (r) { return r.text(); }).then(function (x) {
      var d = new DOMParser().parseFromString(x, 'text/xml'), out = [];
      [].forEach.call(d.querySelectorAll('item'), function (it) {
        var g = function (n) { var e = it.querySelector(n); return e ? e.textContent : ''; };
        out.push({ title: g('title'), link: g('link'), t: Date.parse(g('pubDate')) || Date.now() });
      });
      if (!out.length) throw new Error('x');
      return out;
    });
  }
  function loadOne(s) {
    return viaJson(s.url).catch(function () { return viaXml(s.url); }).then(function (arr) {
      status[s.id] = arr.length; return arr.map(function (a) { a.src = s.name; return a; });
    }).catch(function () { status[s.id] = -1; return []; });
  }
  function load() {
    if (loading) return; loading = true; if (statEl) statEl.textContent = '불러오는 중...';
    var base = location.pathname.replace(/[^\/]*$/, '');
    tfetch(base + 'data/news.json?' + Date.now(), 8000).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.items || !j.items.length) throw new Error('x'); status = {}; fileAge = j.updated;
      return j.items.filter(function (a) { return CFG.on[a.sid] !== false; }).map(function (a) { return { title: a.title, link: a.link, t: a.t, src: a.src }; });
    }).catch(function () {
      fileAge = 0;
      return Promise.all(SRC.filter(function (s) { return CFG.on[s.id]; }).map(loadOne)).then(function (r) { return [].concat.apply([], r); });
    }).then(function (arr) {
      var all = arr, seen = {};
      items = all.filter(function (a) { var k = a.title; if (seen[k]) return false; seen[k] = 1; return true; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 120);
      loading = false; render();
    });
  }
  function render() {
    if (!listEl) return;
    var kw = (CFG.kw || '').trim().toLowerCase();
    var bad = SRC.filter(function (s) { return CFG.on[s.id] && status[s.id] === -1; }).map(function (s) { return s.name; });
    statEl.textContent = (bad.length ? '불러오기 실패: ' + bad.join(', ') + ' · ' : '') + (fileAge ? '자료 갱신 ' + ago(fileAge) + ' (15분마다 자동)' : '업데이트 ' + new Date().toLocaleTimeString('ko-KR'));
    listEl.innerHTML = '';
    var shown = items.filter(function (a) { return !kw || a.title.toLowerCase().indexOf(kw) >= 0; });
    if (!shown.length) { listEl.appendChild(el('div', 'muted', loading ? '불러오는 중...' : '표시할 뉴스가 없습니다. (접속이 막혔거나 소스를 모두 껐을 수 있어요)')); return; }
    shown.forEach(function (a) {
      var r = el('a', 'nws'); r.href = a.link; r.target = '_blank'; r.rel = 'noopener';
      var fresh = Date.now() - a.t < 30 * 60000;
      var t = el('div', 'nt'); t.textContent = a.title; r.appendChild(t);
      var m = el('div', 'nm2'); m.textContent = a.src + ' · ' + ago(a.t); if (fresh) { var n = el('b', '', 'NEW'); m.insertBefore(n, m.firstChild); }
      r.appendChild(m); listEl.appendChild(r);
    });
  }
  J.side.register('news', { label: '뉴스', title: '뉴스 (속보)', icon: 'news', order: 62,
    mount: function (c) {
      var top = el('div', 'sec'), chips = el('div', 'frm');
      SRC.forEach(function (s) {
        var l = el('label'), cb = el('input'); cb.type = 'checkbox'; cb.checked = !!CFG.on[s.id];
        cb.onchange = function () { CFG.on[s.id] = cb.checked; save(); load(); };
        l.appendChild(cb); l.appendChild(document.createTextNode(s.name)); chips.appendChild(l);
      });
      var kw = el('input', 'sinp'); kw.placeholder = '단어로 걸러보기 (예: 비트코인, 금리)'; kw.value = CFG.kw || '';
      kw.oninput = function () { CFG.kw = kw.value; save(); render(); };
      var row = el('div', 'frm'); statEl = el('span', 'muted', ''); var rb = el('button', 'sbtn', '새로고침'); rb.type = 'button'; rb.onclick = load;
      row.appendChild(rb); row.appendChild(statEl);
      top.appendChild(chips); top.appendChild(kw); top.appendChild(row);
      var sc = el('div', 'dscroll'); listEl = el('div', 'nwl'); sc.appendChild(listEl);
      c.appendChild(top); c.appendChild(sc);
      render(); if (!items.length) load();
    },
    onShow: function () { if (Date.now() - (items.length ? items[0].fetched || 0 : 0) > 0) { /* noop */ } clearInterval(timer); timer = setInterval(load, 5 * 60000); },
    onHide: function () { clearInterval(timer); timer = null; } });
})();
