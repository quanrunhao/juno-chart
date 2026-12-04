/* 호가: 현재 선택한 차트 종목의 실시간 호가창 + 보조기능
   (매수/매도 비율, 큰 주문(벽) 강조, 보는 법 설명, 가격 묶음, 차트에 벽 표시, 한 줄 요약, 실시간 체결) */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, fmt = J.fmt;
  var ROWS = 10, TRADES = 40;
  var C = J.store('juno.book') || { mult: 1, wall: true, help: false };
  var asks = {}, bids = {}, trades = [], sym = null, unsub = null, unsubT = null, shown = false, dirty = false, tdirty = false, box = {}, timer = null;
  var wallLines = [], wallSig = '', wallAt = 0;
  var H = {}, everShown = false, sampler = null, verdict = 'mid', cardAt = 0;   // 종목별 흐름 기록 (사이트를 열어둔 동안 쌓임)
  var WINS = [['5분', 300000], ['15분', 900000], ['1시간', 3600000]];
  function hist(s) { return H[s] || (H[s] = { samples: [], flow: [], since: Date.now() }); }

  function saveC() { J.store('juno.book', C); }
  function clearWalls() {
    wallLines.forEach(function (w) { try { w.panel.candles.removePriceLine(w.line); } catch (e) {} });
    wallLines = []; wallSig = '';
  }
  function stop() {
    if (unsub) { unsub(); unsub = null; } if (unsubT) { unsubT(); unsubT = null; }
    sym = null; asks = {}; bids = {}; trades = []; clearWalls();
  }
  function hasBook() { for (var k in bids) return true; return false; }
  function takeSample() {
    if (!sym || !hasBook()) return;
    var ta = 0, tb = 0, k;
    for (k in asks) ta += asks[k]; for (k in bids) tb += bids[k];
    if (ta + tb <= 0) return;
    var h = hist(sym), now = Date.now();
    h.samples.push({ t: now, p: tb / (ta + tb) * 100 });
    while (h.samples.length && h.samples[0].t < now - 3600000) h.samples.shift();
  }
  function winBook(h, ms) {
    var now = Date.now(), a = h.samples.filter(function (x) { return x.t >= now - ms; });
    if (a.length < 2) return null;
    return { v: a.reduce(function (t, x) { return t + x.p; }, 0) / a.length, full: (now - h.since) >= ms * 0.8, span: now - a[0].t };
  }
  function winFlow(h, ms) {
    var now = Date.now(), b = 0, sl = 0;
    h.flow.forEach(function (x) { if (x.t >= now - ms) { if (x.b) b += x.v; else sl += x.v; } });
    if (b + sl <= 0) return null;
    return { v: b / (b + sl) * 100, full: (now - h.since) >= ms * 0.8 };
  }
  function gauge(w) {
    if (!w) return '<div class="g na"><b>--</b></div>';
    return '<div class="g' + (w.full ? '' : ' part') + '"><i style="width:' + w.v.toFixed(0) + '%"></i><b>' + w.v.toFixed(0) + '%' + (w.full ? '' : '*') + '</b></div>';
  }
  function renderFlow() {
    if (!box.flow || !sym) return;
    var h = hist(sym), rows = '', base = null, anyPart = false;
    WINS.forEach(function (w) {
      var b = winBook(h, w[1]), f = winFlow(h, w[1]);
      if ((b && !b.full) || (f && !f.full)) anyPart = true;
      rows += '<div class="fr"><span>' + w[0] + '</span>' + gauge(b) + gauge(f) + '</div>';
      if (!base && (b || f) && (w[0] === '5분' || w[0] === '15분')) { /* 기준 선택은 아래에서 */ }
    });
    // 판정 기준: 15분 → 없으면 5분
    var b15 = winBook(h, 900000), f15 = winFlow(h, 900000), b5 = winBook(h, 300000), f5 = winFlow(h, 300000);
    var bb = b15 || b5, ff = f15 || f5, label = b15 || f15 ? '최근 15분' : '최근 5분';
    var parts = [bb && bb.v, ff && ff.v].filter(function (x) { return x != null; });
    var score = parts.length ? parts.reduce(function (t, x) { return t + x; }, 0) / parts.length : null;
    if (score != null) {
      // 쉽게 뒤집히지 않도록: 들어갈 때와 나올 때 기준을 다르게 한다
      if (verdict === 'buy') { if (score < 52) verdict = score <= 44 ? 'sell' : 'mid'; }
      else if (verdict === 'sell') { if (score > 48) verdict = score >= 56 ? 'buy' : 'mid'; }
      else verdict = score >= 56 ? 'buy' : score <= 44 ? 'sell' : 'mid';
    }
    var vt = score == null ? '데이터 모으는 중…' : verdict === 'buy' ? '매수 우세' : verdict === 'sell' ? '매도 우세' : '균형';
    box.fv.textContent = vt; box.fv.className = 'fv ' + (score == null ? '' : verdict === 'buy' ? 'up' : verdict === 'sell' ? 'dn' : '');
    box.fs.textContent = score == null ? '호가와 체결이 조금 쌓이면 표시됩니다. (약 10초 이상)' :
      '기준: ' + label + (bb ? ' · 호가 ' + bb.v.toFixed(0) + '%' : '') + (ff ? ' · 체결 ' + ff.v.toFixed(0) + '%' : '') + ' (매수 비율)';
    box.fr.innerHTML = '<div class="fr fh"><span></span><span>호가 매수</span><span>체결 매수</span></div>' + rows;
    box.fn.textContent = anyPart ? '* 아직 그 시간만큼 쌓이지 않아서 열어둔 시간 기준 평균입니다.' : '';
  }
  function start() {
    var a = J.active(); if (!a) return;
    if (sym === a.cfg.s && unsub) { if (wallSig) { wallSig = ''; } return; }
    stop(); sym = a.cfg.s;
    var s = sym;
    unsub = J.Feed.sub('orderbook.50.' + s, function (m) {
      if (s !== sym) return;
      var d = m.data; if (!d) return;
      if (m.type === 'snapshot') { asks = {}; bids = {}; }
      (d.a || []).forEach(function (r) { if (+r[1] === 0) delete asks[r[0]]; else asks[r[0]] = +r[1]; });
      (d.b || []).forEach(function (r) { if (+r[1] === 0) delete bids[r[0]]; else bids[r[0]] = +r[1]; });
      dirty = true;
    });
    unsubT = J.Feed.sub('publicTrade.' + s, function (m) {
      if (s !== sym || !Array.isArray(m.data)) return;
      var hh = hist(s), nowT = Date.now();
      m.data.forEach(function (t) { var o = { t: +t.T, p: +t.p, v: +t.v, b: t.S === 'Buy' }; trades.unshift(o); hh.flow.push({ t: nowT, v: o.v, b: o.b }); });
      while (hh.flow.length && hh.flow[0].t < nowT - 3600000) hh.flow.shift();
      if (trades.length > TRADES) trades.length = TRADES;
      tdirty = true;
    });
    if (box.title) box.title.textContent = s;
    dirty = tdirty = true;
  }

  function qty(q) { return q >= 1000 ? fmt(q, 0) : q >= 1 ? fmt(q, 2) : fmt(q, 4); }
  function decimals(map) {
    var d = 0; Object.keys(map).forEach(function (k) { var i = k.indexOf('.'); if (i >= 0) d = Math.max(d, k.length - i - 1); });
    return d;
  }
  // 가격을 묶음 단위로 합침 (매도는 올림, 매수는 내림)
  function group(map, g, dec, up) {
    var out = {};
    Object.keys(map).forEach(function (k) {
      var p = +k, b = (up ? Math.ceil(p / g - 1e-9) : Math.floor(p / g + 1e-9)) * g;
      var key = b.toFixed(dec); out[key] = (out[key] || 0) + map[k];
    });
    return out;
  }
  function levels(map, ascending) {
    return Object.keys(map).map(function (k) { return { p: k, q: map[k] }; }).sort(function (x, y) { return ascending ? x.p - y.p : y.p - x.p; });
  }
  function avg(list) { return list.length ? list.reduce(function (t, r) { return t + r.q; }, 0) / list.length : 0; }
  function biggest(list) { var b = null; list.forEach(function (r) { if (!b || r.q > b.q) b = r; }); return b; }

  function rowsHtml(list, cls, max, wallMin) {
    var cum = 0;
    return list.map(function (r) {
      cum += r.q; r.c = cum;
      var wall = r.q >= wallMin;
      return '<div class="br ' + cls + (wall ? ' wall' : '') + '"><i style="width:' + Math.max(1, cum / max * 100) + '%"></i><span>' + J.fmtPrice(sym, +r.p) + '</span><span>' + qty(r.q) + (wall ? ' <em>벽</em>' : '') + '</span><span>' + qty(cum) + '</span></div>';
    }).join('');
  }

  function updateWalls(bigA, bigB) {
    if (!C.wall) { clearWalls(); return; }
    var p = J.active();
    var sig = (p ? J.panels().indexOf(p) : -1) + '|' + (bigA ? bigA.p : '') + '|' + (bigB ? bigB.p : '');
    if (sig === wallSig || Date.now() - wallAt < 1000) return;
    wallAt = Date.now(); clearWalls(); wallSig = sig;
    if (!p || p.cfg.s !== sym || !p.candles) return;
    [[bigA, '#ef5350', '매도벽'], [bigB, '#26a69a', '매수벽']].forEach(function (x) {
      if (!x[0]) return;
      try { wallLines.push({ panel: p, line: p.candles.createPriceLine({ price: +x[0].p, color: x[1], lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: x[2] + ' ' + qty(x[0].q) }) }); } catch (e) {}
    });
  }

  function render() {
    if (!shown || !box.asks) return;
    if (sym && box.ft) {
      var sec = Math.floor((Date.now() - hist(sym).since) / 1000), h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), ss = sec % 60;
      var tx = '읽은 시간 ' + (h ? h + '시간 ' : '') + (h || m ? m + '분 ' : '') + ss + '초';
      if (box.ft.textContent !== tx) box.ft.textContent = tx;
    }
    if (Date.now() - cardAt > 2000) { cardAt = Date.now(); renderFlow(); }
    if (dirty) {
      dirty = false;
      var dec = Math.max(decimals(asks), decimals(bids)), tick = Math.pow(10, -dec);
      if (box.dec !== dec || box.sym !== sym) { box.dec = dec; box.sym = sym; buildGroupSel(tick, dec); }
      var g = tick * C.mult;
      var ga = levels(group(asks, g, dec, true), true), gb = levels(group(bids, g, dec, false), false);
      var totA = ga.reduce(function (t, r) { return t + r.q; }, 0), totB = gb.reduce(function (t, r) { return t + r.q; }, 0), tot = totA + totB;
      var pctB = tot ? totB / tot * 100 : 50;
      // 1) 매수/매도 비율
      box.rb.style.width = pctB + '%'; box.ra.style.width = (100 - pctB) + '%';
      box.rbT.textContent = '매수 ' + pctB.toFixed(0) + '%'; box.raT.textContent = '매도 ' + (100 - pctB).toFixed(0) + '%';
      // 2) 벽: 평균의 3배 이상
      var avgA = avg(ga), avgB = avg(gb), wA = Math.max(avgA * 3, 1e-12), wB = Math.max(avgB * 3, 1e-12);
      var bigA = biggest(ga), bigB = biggest(gb);
      if (bigA && bigA.q < wA) bigA = null; if (bigB && bigB.q < wB) bigB = null;
      var shownA = ga.slice(0, ROWS), shownB = gb.slice(0, ROWS);
      var max = Math.max(shownA.reduce(function (t, r) { return t + r.q; }, 0), shownB.reduce(function (t, r) { return t + r.q; }, 0), 1e-9);
      var cumA = 0, htmlA = shownA.map(function (r) {
        cumA += r.q; var wall = r.q >= wA;
        return '<div class="br a' + (wall ? ' wall' : '') + '"><i style="width:' + Math.max(1, cumA / max * 100) + '%"></i><span>' + J.fmtPrice(sym, +r.p) + '</span><span>' + qty(r.q) + (wall ? ' <em>벽</em>' : '') + '</span><span>' + qty(cumA) + '</span></div>';
      });
      box.asks.innerHTML = htmlA.reverse().join('');
      box.bids.innerHTML = rowsHtml(shownB, 'b', max, wB);
      var bestA = ga.length ? +ga[0].p : null, bestB = gb.length ? +gb[0].p : null;
      var rawA = Object.keys(asks).map(Number).sort(function (x, y) { return x - y; })[0], rawB = Object.keys(bids).map(Number).sort(function (x, y) { return y - x; })[0];
      var t = J.T && J.T.map[sym], last = t && t.last != null ? t.last : (rawA != null && rawB != null ? (rawA + rawB) / 2 : null);
      box.last.textContent = last != null ? J.fmtPrice(sym, last) : '--';
      box.spread.textContent = rawA != null && rawB != null ? '스프레드 ' + J.fmtPrice(sym, rawA - rawB) + ' (' + ((rawA - rawB) / rawA * 100).toFixed(3) + '%)' : '';
      // 6) 한 줄 요약
      var verdict = pctB >= 58 ? '매수 우세' : pctB <= 42 ? '매도 우세' : '비슷함';
      var txt = verdict;
      if (bigA) txt += ' · 위쪽 ' + J.fmtPrice(sym, +bigA.p) + '에 큰 매도벽';
      if (bigB) txt += ' · 아래쪽 ' + J.fmtPrice(sym, +bigB.p) + '에 큰 매수벽';
      if (!bigA && !bigB && tot) txt += ' · 두드러진 큰 벽 없음';
      box.sum.textContent = tot ? txt : '호가를 불러오는 중…';
      box.sum.className = 'bsum ' + (pctB >= 58 ? 'up' : pctB <= 42 ? 'dn' : '');
      // 5) 차트에 벽 표시
      updateWalls(bigA, bigB);
    }
    if (tdirty) {
      tdirty = false;
      var avgV = trades.length ? trades.reduce(function (t, r) { return t + r.v; }, 0) / trades.length : 0;
      var bv = 0, sv = 0;
      box.tr.innerHTML = trades.map(function (r) {
        if (r.b) bv += r.v; else sv += r.v;
        var d = new Date(r.t), hh = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2);
        var big = trades.length >= 10 && r.v >= avgV * 4;
        return '<div class="tr ' + (r.b ? 'b' : 'a') + (big ? ' big' : '') + '"><span>' + hh + '</span><span>' + J.fmtPrice(sym, r.p) + '</span><span>' + qty(r.v) + '</span></div>';
      }).join('') || '<div class="muted" style="padding:8px 12px">체결을 기다리는 중…</div>';
      var tt = bv + sv;
      box.trsum.textContent = tt ? '최근 ' + trades.length + '건 · 매수 체결 ' + (bv / tt * 100).toFixed(0) + '% / 매도 체결 ' + (sv / tt * 100).toFixed(0) + '%' : '';
    }
  }

  function buildGroupSel(tick, dec) {
    var sel = box.gsel; if (!sel) return;
    sel.innerHTML = '';
    [1, 5, 10, 50, 100, 500].forEach(function (m) {
      var o = el('option', '', (tick * m).toFixed(dec).replace(/\.?0+$/, '') || String(tick * m)); o.value = m; sel.appendChild(o);
    });
    sel.value = String(C.mult);
  }

  var HELP = [
    '호가창은 "지금 사려는 주문"과 "팔려는 주문"이 가격별로 얼마나 쌓여 있는지 보여줍니다.',
    '빨간색(위)은 팔려는 사람, 초록색(아래)은 사려는 사람입니다. 가운데 숫자가 현재가입니다.',
    '한쪽에 물량이 유난히 큰 가격은 "벽"입니다. 매도벽은 가격이 위로 가기 힘든 자리, 매수벽은 아래로 떨어질 때 받쳐주는 자리일 수 있습니다.',
    '위쪽 막대는 매수와 매도 물량의 비율입니다. 초록이 길면 사려는 힘이 더 많이 쌓여 있다는 뜻입니다.',
    '큰 주문은 일부러 올렸다가 취소하는 경우도 많아서, 벽이 항상 지켜지는 것은 아닙니다. 참고용으로만 보세요.',
    '맨 위 "호가 흐름"은 순간값이 아니라 최근 5분·15분·1시간 평균입니다. 호가 매수 비율과 실제 체결 매수 비율을 같이 보고, 한쪽으로 꾸준히 기울 때만 "우세"로 바뀝니다.',
    '아래 체결 내역은 실제로 거래가 성사된 기록입니다. 진한 줄은 평소보다 훨씬 큰 체결입니다.'
  ];

  function mount(c) {
    var wrap = el('div', 'bk');
    var top = el('div', 'btop');
    var title = el('b', '', sym || '');
    var helpB = el('button', 'sbtn', '? 보는 법'); helpB.type = 'button';
    top.appendChild(title); top.appendChild(el('span', 'sp')); top.appendChild(helpB);
    var help = el('div', 'bhelp'); help.innerHTML = '<ul>' + HELP.map(function (h) { return '<li>' + h + '</li>'; }).join('') + '</ul>';
    help.style.display = C.help ? 'block' : 'none';
    helpB.onclick = function () { C.help = !C.help; help.style.display = C.help ? 'block' : 'none'; saveC(); };
    var flow = el('div', 'flow'), fh = el('div', 'fh2', '호가 흐름 <small>(큰 흐름 · 천천히 바뀜)</small>');
    var ft = el('div', 'fts', '읽은 시간 0초');
    var fv = el('div', 'fv', '데이터 모으는 중…'), fs = el('div', 'fs muted'), fr = el('div', 'frs'), fn = el('div', 'muted');
    fn.style.fontSize = '11px';
    [fh, ft, fv, fs, fr, fn].forEach(function (n) { flow.appendChild(n); });
    var sum = el('div', 'bsum', '호가를 불러오는 중…');
    var ratio = el('div', 'bratio'), rb = el('div', 'rb'), ra = el('div', 'ra'), rbT = el('span'), raT = el('span');
    rb.appendChild(rbT); ra.appendChild(raT); ratio.appendChild(rb); ratio.appendChild(ra);
    ratio.title = '호가 50단계 안에 쌓인 매수·매도 물량 비율';
    var ctl = el('div', 'bctl');
    var gl = el('label', '', '가격 묶음 '), gsel = el('select', 'ssel');
    gsel.onchange = function () { C.mult = +gsel.value; saveC(); dirty = true; };
    gl.appendChild(gsel);
    var wl = el('label', '', ''), wc = el('input'); wc.type = 'checkbox'; wc.checked = !!C.wall; wl.appendChild(wc); wl.appendChild(document.createTextNode(' 차트에 큰 벽 표시'));
    wc.onchange = function () { C.wall = wc.checked; saveC(); if (!C.wall) clearWalls(); dirty = true; wallSig = ''; };
    ctl.appendChild(gl); ctl.appendChild(wl);
    var head = el('div', 'bh'); head.innerHTML = '<span>가격 (USDT)</span><span>수량</span><span>누적</span>';
    var ah = el('div', 'half asks'), bh = el('div', 'half');
    var mid = el('div', 'mid'), last = el('b', '', '--'), spread = el('span', 'muted', ''); mid.appendChild(last); mid.appendChild(spread);
    var th = el('div', 'bh tht'); th.innerHTML = '<span>체결 시각</span><span>가격</span><span>수량</span>';
    var trsum = el('div', 'muted'); trsum.style.padding = '4px 12px';
    var tr = el('div', 'trs');
    [top, help, flow, sum, ratio, ctl, head, ah, mid, bh, el('div', 'bsep', '실시간 체결'), trsum, th, tr].forEach(function (n) { wrap.appendChild(n); });
    c.appendChild(wrap);
    box = { ft: ft, flow: flow, fv: fv, fs: fs, fr: fr, fn: fn, title: title, asks: ah, bids: bh, last: last, spread: spread, rb: rb, ra: ra, rbT: rbT, raT: raT, sum: sum, gsel: gsel, tr: tr, trsum: trsum, dec: null, sym: null };
    buildGroupSel(0.01, 2);
  }

  J.on('chartchange', function () { if (everShown) start(); });
  // 호가 창을 열지 않아도, 차트가 뜨면 바로 호가·체결 흐름을 모으기 시작한다 (열어 보면 그동안 쌓인 평균이 보인다)
  var boot = setInterval(function () { if (!J.active()) return; clearInterval(boot); everShown = true; start(); if (!sampler) sampler = setInterval(takeSample, 5000); }, 1000);
  J.side.register('book', {
    label: '호가', title: '호가', icon: 'book', order: 20, mount: mount,
    onShow: function () {
      shown = true; everShown = true; start(); dirty = tdirty = true; cardAt = 0;
      if (!timer) timer = setInterval(render, 200);
      if (!sampler) sampler = setInterval(takeSample, 5000);     // 한 번 열면 닫아도 흐름 기록은 계속 쌓는다
    },
    onHide: function () { shown = false; clearWalls(); clearInterval(timer); timer = null; }
  });
})();
