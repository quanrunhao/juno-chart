/* 인사이트 > 섹터: 미국 섹터 ETF의 수익률과 RSI로 증시가 어느 쪽으로 쏠리는지 보기. 자료는 GitHub Actions가 data/sectors.json 으로 모아둔다 */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var PER = [['d1', '1일', 2], ['w1', '1주', 4], ['m1', '1개월', 8], ['m3', '3개월', 15]];
  var per = (J.store('juno.sectorper') || 'm1'), data = null, box, msg = '';

  function pct(v, d) { return v == null ? '-' : (v >= 0 ? '+' : '') + v.toFixed(d == null ? 2 : d) + '%'; }
  function cls(v) { return v == null ? '' : v >= 0 ? 'up' : 'dn'; }
  function rsiLabel(r) { return r == null ? '-' : r >= 70 ? '과매수' : r >= 60 ? '다소 높음' : r <= 30 ? '과매도' : r <= 40 ? '다소 낮음' : '중립'; }
  function rsiCls(r) { return r == null ? '' : r >= 70 ? 'hot' : r <= 30 ? 'cold' : ''; }
  function tint(v, scale) {
    if (v == null) return 'var(--panel)';
    var a = Math.min(100, Math.abs(v) / scale * 100) * 0.6 + 6;
    return 'color-mix(in srgb, var(' + (v >= 0 ? '--up' : '--down') + ') ' + a.toFixed(0) + '%, var(--bg))';
  }
  function spark(arr, up) {
    var w = 90, h = 26, mn = Math.min.apply(null, arr), mx = Math.max.apply(null, arr), r = mx - mn || 1;
    var pts = arr.map(function (v, i) { return (i * w / (arr.length - 1)).toFixed(1) + ',' + (h - 2 - (v - mn) / r * (h - 4)).toFixed(1); }).join(' ');
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '"><polyline points="' + pts + '" fill="none" stroke="var(' + (up ? '--up' : '--down') + ')" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  }
  function load() {
    var base = location.pathname.replace(/[^\/]*$/, '');
    fetch(base + 'data/sectors.json?' + Date.now()).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.items || !j.items.length) throw new Error('x'); data = j; msg = ''; render();
    }).catch(function () { msg = '섹터 자료가 아직 없습니다. 서버가 자료를 모으는 중일 수 있어요. (최대 1시간 정도 걸려요)'; render(); });
  }
  function card(title, name, sub, c) {
    var d = el('div', 'icard'); var t = el('small'); t.textContent = title; var n = el('b'); n.textContent = name; var s = el('span', c || ''); s.textContent = sub; d.appendChild(t); d.appendChild(n); d.appendChild(s); return d;
  }
  function render() {
    if (!box) return; box.innerHTML = '';
    var h = el('div', 'inshead'), t = el('h2'); t.textContent = '섹터 흐름'; h.appendChild(t);
    var seg = el('div', 'seg2'); PER.forEach(function (p) { var b = el('button', p[0] === per ? 'on' : '', p[1]); b.type = 'button'; b.onclick = function () { per = p[0]; J.store('juno.sectorper', per); render(); }; seg.appendChild(b); });
    h.appendChild(el('span', 'sp')); h.appendChild(seg); box.appendChild(h);
    if (!data) { box.appendChild(el('div', 'muted', msg || '불러오는 중...')); return; }
    var sec = data.items.filter(function (x) { return x.k !== 'm'; }), base = data.items.filter(function (x) { return x.k === 'm'; });
    var scale = PER.filter(function (p) { return p[0] === per; })[0][2], plabel = PER.filter(function (p) { return p[0] === per; })[0][1];
    var byP = sec.filter(function (x) { return x[per] != null; }).sort(function (a, b) { return b[per] - a[per]; });
    var byR = sec.filter(function (x) { return x.rsi != null; }).sort(function (a, b) { return b.rsi - a.rsi; });
    // 분위기 한 줄
    var avg = function (k) { var a = sec.filter(function (x) { return x.k === k && x.m1 != null; }); return a.length ? a.reduce(function (s, x) { return s + x.m1; }, 0) / a.length : null; };
    var c = avg('c'), d = avg('d'), mood = '';
    if (c != null && d != null) {
      var df = c - d;
      mood = df > 1 ? '위험 선호 분위기: 최근 1개월 경기민감 섹터(기술·금융·에너지 등)가 방어 섹터(헬스케어·유틸리티 등)보다 평균 ' + df.toFixed(1) + '%p 더 올랐습니다.'
        : df < -1 ? '방어적 분위기: 최근 1개월 방어 섹터가 경기민감 섹터보다 평균 ' + (-df).toFixed(1) + '%p 더 올랐습니다. 시장이 조심스러워하는 모습입니다.'
        : '뚜렷한 쏠림이 없습니다: 경기민감 섹터와 방어 섹터의 최근 1개월 차이가 ' + Math.abs(df).toFixed(1) + '%p로 작습니다.';
    }
    if (mood) { var m = el('div', 'imood'); m.textContent = mood; box.appendChild(m); }
    var cards = el('div', 'icards');
    if (byP.length) { var a = byP[0], z = byP[byP.length - 1]; cards.appendChild(card(plabel + ' 가장 강한 섹터', a.n + ' (' + a.t + ')', pct(a[per]), cls(a[per]))); cards.appendChild(card(plabel + ' 가장 약한 섹터', z.n + ' (' + z.t + ')', pct(z[per]), cls(z[per]))); }
    if (byR.length) { var ho = byR[0], co = byR[byR.length - 1]; cards.appendChild(card('가장 과매수 (RSI 높음)', ho.n + ' (' + ho.t + ')', 'RSI ' + ho.rsi.toFixed(0) + ' · ' + rsiLabel(ho.rsi), rsiCls(ho.rsi))); cards.appendChild(card('가장 과매도 (RSI 낮음)', co.n + ' (' + co.t + ')', 'RSI ' + co.rsi.toFixed(0) + ' · ' + rsiLabel(co.rsi), rsiCls(co.rsi))); }
    box.appendChild(cards);
    // 히트맵
    var hm = el('div', 'iheat');
    byP.forEach(function (x) {
      var tile = el('div', 'itile'); tile.style.background = tint(x[per], scale);
      tile.innerHTML = '<b></b><small></small><strong></strong><em></em>';
      tile.children[0].textContent = x.t; tile.children[1].textContent = x.n; tile.children[2].textContent = pct(x[per]); tile.children[3].textContent = 'RSI ' + (x.rsi != null ? x.rsi.toFixed(0) : '-');
      if (x.rsi != null && (x.rsi >= 70 || x.rsi <= 30)) tile.classList.add(x.rsi >= 70 ? 'hot' : 'cold');
      hm.appendChild(tile);
    });
    box.appendChild(hm);
    // 표
    var tb = el('table', 'itbl'), hr = el('tr');
    ['섹터', '1일', '1주', '1개월', '3개월', 'S&P 대비(1개월)', 'RSI(14)', '50일선 대비', '최근 30일'].forEach(function (x, i) { var th = el('th'); th.textContent = x; hr.appendChild(th); }); tb.appendChild(hr);
    var spy = base.filter(function (x) { return x.t === 'SPY'; })[0];
    var rows = base.concat(byP).concat(sec.filter(function (x) { return x[per] == null; }));
    rows.forEach(function (x) {
      var tr = el('tr', x.k === 'm' ? 'mk' : ''), rel = spy && x.m1 != null && spy.m1 != null && x.k !== 'm' ? x.m1 - spy.m1 : null;
      var cell = function (t, c) { var td = el('td', c || ''); td.textContent = t; tr.appendChild(td); };
      var n = el('td'); n.innerHTML = '<b></b> <small></small>'; n.children[0].textContent = x.n; n.children[1].textContent = x.t; tr.appendChild(n);
      cell(pct(x.d1), cls(x.d1)); cell(pct(x.w1), cls(x.w1)); cell(pct(x.m1), cls(x.m1)); cell(pct(x.m3), cls(x.m3)); cell(rel == null ? '-' : pct(rel), cls(rel));
      var rt = el('td', 'rsi ' + rsiCls(x.rsi)); rt.innerHTML = '<div class="rbar"><i></i></div><span></span>';
      if (x.rsi != null) { rt.querySelector('i').style.left = Math.max(0, Math.min(100, x.rsi)) + '%'; rt.querySelector('span').textContent = x.rsi.toFixed(0) + ' ' + rsiLabel(x.rsi); } else rt.querySelector('span').textContent = '-';
      tr.appendChild(rt); cell(pct(x.vs50), cls(x.vs50));
      var sp = el('td'); sp.innerHTML = spark(x.spark || [0, 0], (x.m1 || 0) >= 0); tr.appendChild(sp);
      tb.appendChild(tr);
    });
    var wrap = el('div', 'itwrap'); wrap.appendChild(tb); box.appendChild(wrap);
    var asof = data.items[0].asof ? new Date(data.items[0].asof * 1000) : null;
    var f = el('div', 'muted'); f.textContent = '일봉 기준 · RSI는 14일 · 데이터 기준일 ' + (asof ? (asof.getMonth() + 1) + '/' + asof.getDate() : '-') + ' · 자료 갱신 ' + new Date(data.updated).toLocaleString('ko-KR') + ' · 지연된 자료이며 매수·매도 신호가 아닙니다. RSI 70 이상은 과매수, 30 이하는 과매도의 참고 기준일 뿐입니다.'; box.appendChild(f);
  }
  J.insight.register('sectors', { label: '섹터', order: 10, mount: function (c) { box = el('div', 'inswrap'); c.appendChild(box); render(); load(); }, onShow: function () { if (!data || Date.now() - data.updated > 10 * 60000) load(); } });
})();
