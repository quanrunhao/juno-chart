/* 주가 화면 (알람 화면 전용): 종목들의 현재가를 실시간으로 띄우고, 비트/주식으로 나눠 종목마다 한 줄 해설을 붙인다.
   검색(이름·티커·초성), 메인 종목(맨 위 큰 카드) 지원. 시세는 와치(watch.js)의 시세 저장소를 함께 쓴다. */
(function () {
  'use strict';
  if (!window.__alarm) return;
  var J = window.Juno, el = J.el, T = J.T;
  var CFG = J.store('juno.quotes') || {};
  if (!Array.isArray(CFG.main)) CFG.main = ['BTCUSDT', 'ETHUSDT'];
  CFG.tab = CFG.tab || 'all'; CFG.sort = CFG.sort || 'turn';
  function save() { J.store('juno.quotes', CFG); }
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function chosung(t) { var o = '', i, c; for (i = 0; i < t.length; i++) { c = t.charCodeAt(i); o += (c >= 0xAC00 && c <= 0xD7A3) ? CHO[Math.floor((c - 0xAC00) / 588)] : t[i]; } return o; }
  function esc(x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }

  // ---------- 코스피(네이버 증권, data/kospi.json) ----------
  var K = { map: {}, list: [], updated: 0, status: '', fetching: false };
  function fmtKrw(v) { return v >= 1e12 ? (v / 1e12).toFixed(2) + '조' : v >= 1e8 ? Math.round(v / 1e8).toLocaleString('en-US') + '억' : v >= 1e4 ? Math.round(v / 1e4).toLocaleString('en-US') + '만' : String(Math.round(v)); }
  function loadK(force) {
    if (K.fetching || (!force && Date.now() - K.at < 60000)) return; K.fetching = true; K.at = Date.now();
    fetch('data/kospi.json?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      K.map = {}; K.list = [];
      (j.stocks || []).forEach(function (x) {
        var s = 'KS:' + x.c; K.list.push(s);
        K.map[s] = { base: x.c, name: x.n, last: x.p, pct: x.r, turn: x.a, high: +x.h || null, low: +x.l || null, cap: x.m, krw: 1 };
      });
      K.updated = j.updated; K.status = j.status; K.err = ''; K.fetching = false; paint(true);
    }).catch(function () { K.fetching = false; K.err = '코스피 시세를 불러오지 못했어요'; });
  }
  function isK(s) { return s.indexOf('KS:') === 0; }
  function get(s) { return isK(s) ? K.map[s] : T.map[s]; }
  function info(s) { if (isK(s)) { var o = K.map[s] || {}; return { base: o.base || '', name: o.name || '', tag: '코스피', cls: 'kospi' }; } return J.meta(s); }
  function price(s, v) { return isK(s) ? (isFinite(v) ? Math.round(v).toLocaleString('en-US') + '원' : '--') : J.fmtPrice(s, v); }
  function turnTxt(s, v) { return isK(s) ? fmtKrw(v) : J.fmtTurn(v); }

  var root = el('div'); root.id = 'quotes';
  var bar = el('div', 'qbar'), list = el('div', 'qlist');
  var q = el('input'); q.type = 'search'; q.placeholder = '종목 검색 (이름 · 티커 · 초성 ㅂㅌㅋ)'; q.className = 'qsearch';
  bar.appendChild(q);
  var tabs = {};
  [['all', '전체'], ['crypto', '비트(가상화폐)'], ['stock', '미국 주식·지수'], ['kospi', '코스피']].forEach(function (t) {
    var b = el('button', 'qtab', t[1]); b.type = 'button'; b.onclick = function () { CFG.tab = t[0]; save(); paint(true); }; tabs[t[0]] = b; bar.appendChild(b);
  });
  var so = el('select', 'qsel'); [['turn', '거래대금 순'], ['pct', '상승률 순'], ['pctd', '하락률 순'], ['name', '이름 순']].forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; so.appendChild(op); });
  so.value = CFG.sort; so.onchange = function () { CFG.sort = so.value; save(); paint(true); }; bar.appendChild(so);
  var infoEl = el('span', 'qinfo', ''); bar.appendChild(infoEl);
  root.appendChild(bar); root.appendChild(list);
  var ab = document.getElementById('alarmbar'); ab.parentNode.insertBefore(root, ab.nextSibling);

  var st = document.createElement('style');
  st.textContent = '#quotes{display:none;flex-direction:column;flex:1;min-height:0;overflow:hidden}body.view-quotes #quotes{display:flex}body.view-quotes #main,body.view-quotes #insight{display:none!important}' +
    '.qbar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 12px;border-bottom:1px solid var(--line);background:var(--panel)}' +
    '.qsearch{flex:1;min-width:160px;padding:7px 10px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--fg);font:inherit}' +
    '.qtab,.qsel{font:inherit;padding:6px 10px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--fg);cursor:pointer}.qtab.on{background:var(--accent);color:#fff;border-color:var(--accent)}.qinfo{color:var(--muted);font-size:12px}' +
    '.qlist{flex:1;overflow:auto;padding:10px 12px;-webkit-overflow-scrolling:touch}.qh{font-weight:700;margin:14px 0 6px;font-size:14px}.qh small{color:var(--muted);font-weight:400;margin-left:6px}' +
    '.qmain{display:-webkit-box;display:flex;flex-wrap:wrap;margin:-4px}.qcard{box-sizing:border-box;width:calc(33.333% - 8px);min-width:220px;margin:4px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:var(--panel);position:relative}' +
    '.qcard .nm{font-weight:700}.qcard .sub{color:var(--muted);font-size:12px}.qcard .pr{font-size:34px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.2;margin:4px 0}.qcard .pc{font-size:18px;font-weight:700}.qcard .tx{font-size:12px;color:var(--muted);margin-top:4px}' +
    '.qx{position:absolute;right:8px;top:6px;border:0;background:none;color:var(--muted);cursor:pointer;font-size:16px}' +
    '.qrow{display:flex;align-items:center;padding:7px 4px;border-bottom:1px solid var(--line)}.qrow .st{width:26px;border:0;background:none;cursor:pointer;font-size:16px;color:var(--muted)}.qrow .st.on{color:#f5a623}' +
    '.qrow .l{width:34%;min-width:0}.qrow .l b{margin-right:6px}.qrow .l span{color:var(--muted);font-size:12px}.qrow .p{width:17%;text-align:right;font-variant-numeric:tabular-nums;font-weight:600}.qrow .c{width:12%;text-align:right;font-weight:600}.qrow .t{flex:1;padding-left:12px;font-size:12px;color:var(--muted)}' +
    '.q-up{color:var(--up)}.q-dn{color:var(--down)}.qmore{margin:10px 0;padding:8px 16px;font:inherit;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--fg);cursor:pointer}';
  document.head.appendChild(st);

  function isCrypto(s) { return !isK(s) && J.meta(s).cls === 'crypto'; }
  function lines(s, o, rank, total) {          // 종목 한 줄 해설 (받아 온 숫자로 규칙에 따라 만든 글)
    var p = o.pct, tone = p >= 10 ? '급등' : p >= 3 ? '강세' : p > 0.5 ? '소폭 상승' : p > -0.5 ? '보합' : p > -3 ? '소폭 하락' : p > -10 ? '약세' : '급락';
    var t = [], pos;
    if (isFinite(p)) t.push((isK(s) ? '오늘 ' : '24시간 ') + (p >= 0 ? '+' : '') + p.toFixed(2) + '% ' + tone);
    if (o.high > o.low && isFinite(o.last)) {
      pos = (o.last - o.low) / (o.high - o.low) * 100;
      t.push('하루 범위의 ' + Math.round(pos) + '% 자리' + (pos >= 90 ? ' (고점 근처)' : pos <= 10 ? ' (저점 근처)' : ''));
      t.push('고점 대비 ' + ((o.last / o.high - 1) * 100).toFixed(1) + '%');
    }
    if (isFinite(o.turn) && total) t.push('거래대금 ' + turnTxt(s, o.turn) + ' (상위 ' + Math.max(1, Math.round(rank / total * 100)) + '%)');
    return t.join(' · ');
  }
  function sortFn() {
    return function (a, b) {
      var A = get(a), B = get(b);
      if (CFG.sort === 'name') return a < b ? -1 : 1;
      var k = CFG.sort === 'turn' ? 'turn' : 'pct', d = CFG.sort === 'pctd' ? 1 : -1, x = isFinite(A[k]) ? A[k] : -Infinity, y = isFinite(B[k]) ? B[k] : -Infinity;
      return d * (x - y);
    };
  }
  function matches(s, qq) {
    if (!qq) return true;
    var m = info(s), low = (s + ' ' + m.base + ' ' + m.name + ' ' + m.tag).toLowerCase(); qq = qq.toLowerCase();
    return /^[ㄱ-ㅎ]+$/.test(qq) ? chosung(m.name).indexOf(qq) >= 0 : low.indexOf(qq) >= 0;
  }
  var LIMIT = { crypto: 60, stock: 60, kospi: 60 }, vis = false, dirty = false, lastPaint = 0, timer = null;
  function card(s, rank, total) {
    var o = get(s) || {}, m = info(s), c = o.pct >= 0 ? 'q-up' : 'q-dn';
    return '<div class="qcard"><button class="qx" data-x="' + s + '" title="메인에서 빼기">✕</button><div class="nm">' + esc(m.base) + ' <span class="sub">' + esc(m.name) + (m.tag ? ' · ' + esc(m.tag) : '') + '</span></div>' +
      '<div class="pr ' + c + '">' + price(s, o.last) + '</div><div class="pc ' + c + '">' + (isFinite(o.pct) ? (o.pct >= 0 ? '+' : '') + o.pct.toFixed(2) + '%' : '--') + '</div>' +
      '<div class="tx">' + esc(lines(s, o, rank, total)) + '</div></div>';
  }
  function row(s, rank, total) {
    var o = get(s) || {}, m = info(s), c = o.pct >= 0 ? 'q-up' : 'q-dn', star = CFG.main.indexOf(s) >= 0;
    return '<div class="qrow"><button class="st' + (star ? ' on' : '') + '" data-s="' + s + '" title="메인 종목으로 위에 크게 올리기">' + (star ? '★' : '☆') + '</button><div class="l"><b>' + esc(m.base) + '</b><span>' + esc(m.name) + (m.tag ? ' · ' + esc(m.tag) : '') + '</span></div>' +
      '<div class="p">' + price(s, o.last) + '</div><div class="c ' + c + '">' + (isFinite(o.pct) ? (o.pct >= 0 ? '+' : '') + o.pct.toFixed(2) + '%' : '--') + '</div><div class="t">' + esc(lines(s, o, rank, total)) + '</div></div>';
  }
  function section(title, items, key, qq, rankMap, total) {
    var h = '<div class="qh">' + title + '<small>' + items.length + '개</small></div>', n = qq ? 120 : LIMIT[key];
    items.slice(0, n).forEach(function (s) { h += row(s, rankMap[s], total[key]); });
    if (items.length > n) h += '<button class="qmore" data-more="' + key + '">더 보기 (' + (items.length - n) + '개 남음)</button>';
    return h;
  }
  function paint(force) {
    if (!vis) { dirty = true; return; }
    var now = Date.now(); if (!force && now - lastPaint < 1500) return; lastPaint = now; dirty = false;
    var all = Object.keys(T.map).filter(function (s) { return T.map[s] && isFinite(T.map[s].last); }), qq = q.value.trim();
    Object.keys(tabs).forEach(function (k) { tabs[k].classList.toggle('on', CFG.tab === k); });
    if (CFG.tab === 'all' || CFG.tab === 'kospi') loadK(false);
    var ks = K.list.filter(function (s) { return K.map[s] && isFinite(K.map[s].last); });
    if (!all.length && !ks.length) { list.innerHTML = '<div class="qh">시세를 불러오는 중…</div>'; return; }
    var rankMap = {}, total = { crypto: 0, stock: 0, kospi: 0 };
    ['crypto', 'stock', 'kospi'].forEach(function (k) {
      var base = k === 'kospi' ? ks : all.filter(function (s) { return isCrypto(s) === (k === 'crypto'); });
      var g = base.slice().sort(function (a, b) { return (get(b).turn || 0) - (get(a).turn || 0); });
      total[k] = g.length; g.forEach(function (s, i) { rankMap[s] = i + 1; });
    });
    function grp(s) { return isK(s) ? 'kospi' : isCrypto(s) ? 'crypto' : 'stock'; }
    var h = '', main = CFG.main.filter(function (s) { var o = get(s); return o && isFinite(o.last); });
    if (!qq) {
      h += '<div class="qh">메인 종목<small>아래 목록의 ☆를 누르면 여기 크게 올라와요</small></div>';
      h += main.length ? '<div class="qmain">' + main.map(function (s) { return card(s, rankMap[s], total[grp(s)]); }).join('') + '</div>' : '<div class="tx" style="color:var(--muted)">아직 없어요. 목록에서 ☆를 눌러 추가하세요.</div>';
    }
    var f = sortFn(), cr = all.filter(function (s) { return isCrypto(s) && matches(s, qq); }).sort(f), sk = all.filter(function (s) { return !isCrypto(s) && matches(s, qq); }).sort(f), kp = ks.filter(function (s) { return matches(s, qq); }).sort(f);
    if (CFG.tab === 'all' || CFG.tab === 'crypto') h += section('비트 · 가상화폐', cr, 'crypto', qq, rankMap, total);
    if (CFG.tab === 'all' || CFG.tab === 'stock') h += section('미국 주식 · 지수 · ETF', sk, 'stock', qq, rankMap, total);
    if (CFG.tab === 'all' || CFG.tab === 'kospi') {
      var kt = K.updated ? new Date(K.updated) : null, kh = '코스피 · 시가총액 상위 ' + total.kospi + '개';
      if (kt) kh += ' <small>네이버 증권 · ' + (kt.getMonth() + 1) + '/' + kt.getDate() + ' ' + (kt.getHours() < 10 ? '0' : '') + kt.getHours() + ':' + (kt.getMinutes() < 10 ? '0' : '') + kt.getMinutes() + ' 기준 · ' + (K.status === 'OPEN' ? '장중에는 5분 안팎 지연' : '장 마감') + '</small>';
      h += kp.length || !K.err ? section(kh, kp, 'kospi', qq, rankMap, total) : '<div class="qh">' + K.err + '</div>';
    }
    if (qq && !cr.length && !sk.length && !kp.length) h += '<div class="qh">"' + esc(qq) + '" 검색 결과가 없어요</div>';
    var top = list.scrollTop; list.innerHTML = h; list.scrollTop = top;
    infoEl.textContent = '갱신 ' + new Date().toLocaleTimeString('ko-KR');
  }
  list.addEventListener('click', function (e) {
    var t = e.target, s = t.getAttribute && t.getAttribute('data-s'), x = t.getAttribute && t.getAttribute('data-x'), mo = t.getAttribute && t.getAttribute('data-more');
    if (s) { var i = CFG.main.indexOf(s); if (i >= 0) CFG.main.splice(i, 1); else { CFG.main.push(s); if (!isK(s)) T.watch(s); } save(); paint(true); }
    else if (x) { CFG.main = CFG.main.filter(function (v) { return v !== x; }); save(); paint(true); }
    else if (mo) { LIMIT[mo] += 60; paint(true); }
  });
  var qt = null; q.oninput = function () { clearTimeout(qt); qt = setTimeout(function () { paint(true); }, 200); };
  T.on(function () { paint(false); });
  CFG.main.forEach(function (s) { if (!isK(s)) T.watch(s); });
  J.quotes = { visible: function (f) { vis = !!f; T.need('quotes', vis); if (vis) { paint(true); if (!timer) timer = setInterval(function () { if (vis) paint(false); }, 2000); } } };
})();
