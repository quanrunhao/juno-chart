/* 인사이트 > 레버리지 예상: 주말처럼 레버리지 ETF가 닫혀 있을 때, 내 ETF 수익률로 "실제 코인 평단가"를 거꾸로 추정하고
   지금 코인 현물 가격으로 내 ETF가 어느 정도일지, 평단까지 얼마나 올라야 하는지 보여준다. (단순 비례 추정이라 대략치) */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var COINS = [['BTC', '비트코인', 'BTCUSDT'], ['ETH', '이더리움', 'ETHUSDT']], TFS = [['15분', '15', 900], ['1시간', '60', 3600], ['4시간', '240', 14400], ['일', 'D', 86400]];
  var S = J.store('juno.lev') || {}; S.coin = S.coin || 'BTC'; S.tf = S.tf || '60'; S.BTC = S.BTC || { ret: '', lev: 2, ref: '' }; S.ETH = S.ETH || { ret: '', lev: 2, ref: '' };
  var box, chartDiv, chart, candle, lines = [], ws = null, last = {}, auto = {}, res, inputs = {}, themeSig = '', data = null, rTimer = null;
  function save() { J.store('juno.lev', S); }
  function sym() { return COINS.filter(function (c) { return c[0] === S.coin; })[0][2]; }
  function name() { return COINS.filter(function (c) { return c[0] === S.coin; })[0][1]; }
  function prec() { return S.coin === 'BTC' ? 1 : 2; }
  function px(v) { return v == null || !isFinite(v) ? '-' : v.toLocaleString('en-US', { minimumFractionDigits: prec(), maximumFractionDigits: prec() }); }
  function pc(v, d) { return v == null || !isFinite(v) ? '-' : (v >= 0 ? '+' : '') + v.toFixed(d == null ? 2 : d) + '%'; }
  function cls(v) { return v == null || !isFinite(v) ? '' : v >= 0 ? 'up' : 'dn'; }
  function isDark() { var t = document.documentElement.getAttribute('data-theme'); return t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches); }

  // 마지막 미국 정규장 마감 시각(뉴욕 16:00, 평일). 공휴일은 반영하지 않는다.
  function nyClose() {
    var f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false, weekday: 'short', year: 'numeric', month: 'numeric', day: 'numeric' });
    function parts(ms) { var o = {}; f.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; }); return o; }
    var now = Date.now();
    for (var d = 0; d < 8; d++) {
      var p = parts(now - d * 86400000), wd = p.weekday; if (wd === 'Sat' || wd === 'Sun') continue;
      var base = Date.UTC(+p.year, +p.month - 1, +p.day), c = [base + 20 * 3600000, base + 21 * 3600000];
      for (var i = 0; i < 2; i++) { var h = +parts(c[i]).hour % 24; if (h === 16 && c[i] <= now) return c[i]; }
    }
    return null;
  }
  function kline(s, iv, o) { return fetch('https://api.bybit.com/v5/market/kline?category=spot&symbol=' + s + '&interval=' + iv + '&limit=' + (o.limit || 500) + (o.start ? '&start=' + o.start : '') + (o.end ? '&end=' + o.end : '')).then(function (r) { return r.json(); }).then(function (j) { if (j.retCode !== 0) throw new Error('x'); return j.result.list; }); }
  function loadRef() {
    var c = S.coin, t = nyClose(); if (!t || (auto[c] && auto[c].t === t)) { calc(); return; }
    kline(COINS.filter(function (x) { return x[0] === c; })[0][2], '1', { start: t - 180000, end: t, limit: 5 }).then(function (l) {
      l.sort(function (a, b) { return a[0] - b[0]; }); var k = l.filter(function (r) { return +r[0] <= t - 60000; }).pop() || l[l.length - 1];
      auto[c] = { price: parseFloat(k[4]), t: t }; if (inputs.ref && S.coin === c) inputs.ref.placeholder = '자동: ' + px(auto[c].price); calc(); drawLines();
    }).catch(function () { calc(); });
  }
  function refPrice() { var m = parseFloat(S[S.coin].ref); if (m > 0) return { price: m, manual: true }; var a = auto[S.coin]; return a ? { price: a.price, t: a.t } : null; }

  // ---- 계산 ----
  function model() {
    var st = S[S.coin], R = parseFloat(st.ret), L = parseFloat(st.lev), rp = refPrice(), now = last[sym()];
    if (!isFinite(R) || !(L > 0) || !rp) return null;
    var g = 1 + R / 100 / L; if (g <= 0) return { err: '이 수익률은 배율로 나누면 -100% 이하라 계산할 수 없어요.' };
    var avg = rp.price / g, m = { R: R, L: L, ref: rp, avg: avg, now: now };
    if (now) { m.under = now / avg - 1; m.etf = m.under * L * 100; m.need = avg / now - 1; m.sinceRef = now / rp.price - 1; }
    return m;
  }
  function calc() {
    if (!res) return; res.innerHTML = ''; var m = model(), st = S[S.coin];
    if (!m) { res.appendChild(el('div', 'muted', !isFinite(parseFloat(st.ret)) ? '위에 내 ' + name() + ' 레버리지 ETF 수익률(%)을 입력하면 계산해요.' : '기준 가격을 불러오는 중이에요...')); return; }
    if (m.err) { res.appendChild(el('div', 'muted', m.err)); return; }
    var cards = el('div', 'icards');
    function card(a, b, c, k, d) { var x = el('div', 'icard'); x.innerHTML = '<small></small><b></b><span></span><small></small>'; x.children[0].textContent = a; x.children[1].textContent = b; x.children[2].textContent = c || ''; if (k) x.children[2].className = k; x.children[3].textContent = d || ''; cards.appendChild(x); }
    card('예상 실제 ' + name() + ' 평단', '$' + px(m.avg), '', '', '입력한 수익률 ' + pc(m.R) + ' ÷ 배율 ' + m.L + ' 로 거꾸로 계산');
    if (m.now) {
      card('현재 ' + name() + ' 현물 가격', '$' + px(m.now), '기준가 대비 ' + pc(m.sinceRef * 100), cls(m.sinceRef), '기준가 $' + px(m.ref.price) + (m.ref.manual ? ' (직접 입력)' : ' (미국장 마감 시점)'));
      card('지금 내 ETF 예상 수익률', pc(m.etf), m.under >= 0 ? '평단보다 ' + pc(m.under * 100) + ' 위' : '평단보다 ' + pc(m.under * 100) + ' 아래', cls(m.etf), 'ETF가 열려 있었다면의 대략치');
      card('평단까지 필요한 상승', m.need > 0 ? pc(m.need * 100) : '이미 평단 위', m.need > 0 ? '$' + px(m.now) + ' → $' + px(m.avg) : '평단보다 ' + pc(m.under * 100).replace('+', '') + ' 위', m.need > 0 ? 'dn' : 'up', m.need > 0 ? '본전(ETF 0%)이 되는 가격' : '평단 아래로 내려가기 전까지의 여유');
    }
    res.appendChild(cards);
    if (m.now) {
      var tb = el('table', 'itbl'), hr = el('tr'); ['목표 ETF 수익률', '필요한 ' + name() + ' 가격', '지금 가격에서 필요한 변동'].forEach(function (x) { var th = el('th'); th.textContent = x; hr.appendChild(th); }); tb.appendChild(hr);
      [0, 10, 20, 50, 100].forEach(function (t) { var tgt = m.avg * (1 + t / 100 / m.L), tr = el('tr'), c = function (x, k) { var td = el('td', k || ''); td.textContent = x; tr.appendChild(td); }; c(pc(t, 0)); c('$' + px(tgt)); var need = tgt / m.now - 1; c(pc(need * 100), cls(need)); tb.appendChild(tr); });
      var w = el('div', 'itwrap'); w.appendChild(tb); res.appendChild(el('div', 'liqh', '목표 수익률별 필요한 가격')); res.appendChild(w);
    }
    var n = el('div', 'muted'); n.textContent = '레버리지 ETF는 매일 수익률을 다시 맞추기 때문에, 오르락내리락이 심한 장에서는 "코인 변동률 × 배율"보다 조금씩 더 깎입니다. 이 화면은 수익률을 배율로 단순히 나눈 대략적인 추정이라 실제 평단과 차이가 날 수 있고, 환율·수수료·괴리율은 반영하지 않아요. 기준 시점은 미국 정규장 마감(공휴일 미반영)이며, 입력한 수익률은 그 시점의 값이라고 가정합니다. 입력값은 이 기기에만 저장돼요.'; res.appendChild(n);
  }
  function drawLines() {
    if (!candle) return; lines.forEach(function (l) { try { candle.removePriceLine(l); } catch (e) {} }); lines = []; var m = model(); if (!m || m.err) return;
    lines.push(candle.createPriceLine({ price: m.avg, color: '#ff5a3c', lineWidth: 2, lineStyle: 2, axisLabelVisible: true, title: '내 평단(예상)' }));
    lines.push(candle.createPriceLine({ price: m.ref.price, color: '#8791a8', lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: '기준가' }));
  }

  // ---- 차트 ----
  function build() {
    if (chart) { try { chart.remove(); } catch (e) {} chart = null; } themeSig = isDark() ? 'd' : 'l';
    var bg = J.css('--bg') || '#fff', fg = J.css('--fg') || '#111', ln = J.css('--line') || '#ddd', up = J.css('--up') || '#26a69a', dn = J.css('--down') || '#ef5350';
    chart = LightweightCharts.createChart(chartDiv, { width: chartDiv.clientWidth || 800, height: 420, layout: { background: { type: 'solid', color: bg }, textColor: fg, fontSize: 12 }, grid: { vertLines: { color: ln }, horzLines: { color: ln } }, rightPriceScale: { borderColor: ln }, timeScale: { borderColor: ln, timeVisible: true, secondsVisible: false }, crosshair: { mode: 0 } });
    candle = chart.addCandlestickSeries({ upColor: up, downColor: dn, borderUpColor: up, borderDownColor: dn, wickUpColor: up, wickDownColor: dn, priceFormat: { type: 'price', precision: prec(), minMove: prec() === 1 ? 0.1 : 0.01 },
      autoscaleInfoProvider: function (orig) { var r = orig(), m = model(); if (r && m && !m.err) { r.priceRange.minValue = Math.min(r.priceRange.minValue, m.avg); r.priceRange.maxValue = Math.max(r.priceRange.maxValue, m.avg); } return r; } });   // 내 평단선이 항상 보이게
    loadCandles();
  }
  function loadCandles() {
    var s = sym(), tf = S.tf, c = S.coin; kline(s, tf, {}).then(function (l) {
      if (c !== S.coin || tf !== S.tf || !candle) return;
      var rows = l.map(function (r) { return { time: +r[0] / 1000, open: +r[1], high: +r[2], low: +r[3], close: +r[4] }; }).sort(function (a, b) { return a.time - b.time; });
      candle.setData(rows); if (rows.length) { last[s] = rows[rows.length - 1].close; } drawLines(); chart.timeScale().fitContent(); calc(); connect();
    }).catch(function () { connect(); });
  }
  function connect() {
    if (ws) { try { ws.onclose = null; ws.close(); } catch (e) {} ws = null; }
    var s = sym(), tf = S.tf, w;
    try { w = new WebSocket('wss://stream.bybit.com/v5/public/spot'); } catch (e) { return; } ws = w;
    w.onopen = function () { w.send(JSON.stringify({ op: 'subscribe', args: ['tickers.' + s, 'kline.' + tf + '.' + s] })); };
    w.onmessage = function (e) {
      try {
        var m = JSON.parse(e.data); if (!m.topic || !m.data) return;
        if (m.topic.indexOf('tickers.') === 0) { var p = parseFloat(m.data.lastPrice); if (p > 0) { last[s] = p; if (!rTimer) rTimer = setTimeout(function () { rTimer = null; calc(); }, 600); } }
        else if (m.topic.indexOf('kline.') === 0 && candle && s === sym() && tf === S.tf) { (Array.isArray(m.data) ? m.data : [m.data]).forEach(function (k) { candle.update({ time: +k.start / 1000, open: +k.open, high: +k.high, low: +k.low, close: +k.close }); }); }
      } catch (x) {}
    };
    w.onclose = function () { if (ws === w) { ws = null; setTimeout(function () { if (box && box.offsetParent) connect(); }, 3000); } };
    w.pingT = setInterval(function () { if (!box || !box.offsetParent) { try { w.close(); } catch (e) {} clearInterval(w.pingT); ws = null; return; } try { w.send('{"op":"ping"}'); } catch (e) {} }, 20000);
  }

  function seg(list, cur, fn) { var s = el('div', 'seg2'); list.forEach(function (x) { var b = el('button', x[1] === cur || x[0] === cur ? 'on' : '', x[0] === 'BTC' || x[0] === 'ETH' ? x[1] : x[0]); b.type = 'button'; b.onclick = function () { fn(x); }; s.appendChild(b); }); return s; }
  function field(label, hint, inp) { var d = el('label', 'levf'); var a = el('span'); a.textContent = label; d.appendChild(a); d.appendChild(inp); if (hint) { var h = el('small'); h.textContent = hint; d.appendChild(h); } return d; }
  function render() {
    box.innerHTML = ''; var h = el('div', 'inshead'), t = el('h2'); t.textContent = '레버리지 예상'; h.appendChild(t); h.appendChild(el('span', 'sp'));
    h.appendChild(seg(COINS.map(function (c) { return [c[0], c[1]]; }), S.coin, function (x) { S.coin = x[0]; save(); render(); })); box.appendChild(h);
    var st = S[S.coin], card = el('section', 'fsec'); card.appendChild(Object.assign(el('div', 'muted'), { textContent: '내 ' + name() + ' 레버리지 ETF의 수익률을 넣으면, 거꾸로 실제 ' + name() + ' 평단을 추정해요. (미국 정규장이 닫힌 주말·휴일에 쓰기 좋아요)' }));
    var row = el('div', 'levrow');
    var ret = el('input'); ret.type = 'number'; ret.step = 'any'; ret.placeholder = '예: -12.5'; ret.value = st.ret; ret.oninput = function () { st.ret = ret.value; save(); calc(); drawLines(); };
    var lev = el('input'); lev.type = 'number'; lev.step = '0.5'; lev.min = '0.5'; lev.value = st.lev; lev.oninput = function () { st.lev = lev.value; save(); calc(); drawLines(); };
    var ref = el('input'); ref.type = 'number'; ref.step = 'any'; ref.value = st.ref; ref.placeholder = auto[S.coin] ? '자동: ' + px(auto[S.coin].price) : '자동(미국장 마감 시점)'; ref.oninput = function () { st.ref = ref.value; save(); calc(); drawLines(); };
    inputs = { ret: ret, lev: lev, ref: ref };
    row.appendChild(field('내 ETF 수익률 (%)', '앱에 표시된 마지막 수익률', ret)); row.appendChild(field('ETF 배율', '2배면 2', lev)); row.appendChild(field('기준 ' + name() + ' 가격 ($)', '비우면 마지막 미국장 마감 시점 가격', ref));
    card.appendChild(row); box.appendChild(card);
    var bar = el('div', 'levbar'); bar.appendChild(Object.assign(el('b'), { textContent: name() + ' 현물 (바이비트 USDT)' })); bar.appendChild(el('span', 'sp'));
    bar.appendChild(seg(TFS.map(function (x) { return [x[0], x[1]]; }).map(function (x) { return [x[0], x[1]]; }), (TFS.filter(function (x) { return x[1] === S.tf; })[0] || TFS[1])[0], function (x) { S.tf = x[1]; save(); render(); })); box.appendChild(bar);
    chartDiv = el('div', 'levchart'); box.appendChild(chartDiv); res = el('div', 'levres'); box.appendChild(res);
    build(); loadRef(); calc();
  }
  J.insight.register('lev', { label: '레버리지 예상', order: 60, mount: function (c) { box = el('div', 'inswrap'); c.appendChild(box); render(); }, onShow: function () { if (box && ((isDark() ? 'd' : 'l') !== themeSig)) render(); else { if (chart && chartDiv) chart.applyOptions({ width: chartDiv.clientWidth }); if (!ws) connect(); loadRef(); } } });
  window.addEventListener('resize', function () { if (chart && chartDiv && box && box.offsetParent) chart.applyOptions({ width: chartDiv.clientWidth }); });
})();
