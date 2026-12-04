/* 인사이트 > 호가보조: 바이비트 호가 1000단계에서 비트·이더의 큰 주문(벽)을 모아 보여준다.
   벽이 얼마나 오래 버티는지, 가격이 닿기 전에 사라지는지(철회)를 기록해 "가짜 벽"을 가늠하게 돕는다. 차트를 켜 둔 동안 계속 모은다. */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, box, sym = J.store('juno.basym') || 'BTCUSDT', ws = null, ping = null, state = '연결 중', got = 0, drawT = null;
  var SYMS = [['BTCUSDT', '비트코인'], ['ETHUSDT', '이더리움']], FLOOR = { BTCUSDT: 1000000, ETHUSDT: 400000 };
  var BK = {}, WALLS = {}, LOG = [];
  SYMS.forEach(function (s) { BK[s[0]] = { a: {}, b: {} }; WALLS[s[0]] = {}; });

  function usd(v) { return v >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? '$' + (v / 1e3).toFixed(0) + 'K' : '$' + v.toFixed(0); }
  function tm(t) { var d = new Date(t), p = function (n) { return (n < 10 ? '0' : '') + n; }; return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()); }
  function dur(ms) { var s = Math.floor(ms / 1000); return s < 60 ? s + '초' : s < 3600 ? Math.floor(s / 60) + '분 ' + (s % 60) + '초' : Math.floor(s / 3600) + '시간 ' + Math.floor(s % 3600 / 60) + '분'; }
  function schedule() { if (drawT || !box || !box.offsetParent) return; drawT = setTimeout(function () { drawT = null; draw(); }, 1000); }

  function onMsg(m) {
    if (!m.topic || m.topic.indexOf('orderbook.1000.') !== 0 || !m.data) return; got++;
    var s = m.topic.slice(15), b = BK[s]; if (!b) return;
    if (m.type === 'snapshot') { b.a = {}; b.b = {}; }
    (m.data.a || []).forEach(function (r) { if (+r[1] === 0) delete b.a[r[0]]; else b.a[r[0]] = +r[1]; });
    (m.data.b || []).forEach(function (r) { if (+r[1] === 0) delete b.b[r[0]]; else b.b[r[0]] = +r[1]; });
  }
  function start() {
    if (ws) return;
    try { ws = new WebSocket('wss://stream.bybit.com/v5/public/linear'); } catch (e) { state = '연결 실패'; return; }
    ws.onopen = function () { state = '연결됨'; ws.send(JSON.stringify({ op: 'subscribe', args: SYMS.map(function (s) { return 'orderbook.1000.' + s[0]; }) })); ping = setInterval(function () { try { ws.send('{"op":"ping"}'); } catch (e) {} }, 20000); };
    ws.onmessage = function (e) { try { onMsg(JSON.parse(e.data)); } catch (x) {} };
    ws.onerror = function () { state = '연결 오류'; };
    ws.onclose = function () { ws = null; if (ping) { clearInterval(ping); ping = null; } if (state === '연결됨') state = '끊김'; SYMS.forEach(function (s) { BK[s[0]] = { a: {}, b: {} }; }); setTimeout(start, state === '연결 오류' ? 15000 : 3000); };
  }
  function lv(map) { return Object.keys(map).map(function (k) { return { p: +k, q: map[k] }; }); }
  function median(a) { var s = a.slice().sort(function (x, y) { return x - y; }); return s.length ? s[Math.floor(s.length / 2)] : 0; }
  // 매초 호가를 훑어 벽을 찾고, 사라진 벽이 "철회"인지 "소진(가격이 닿아 체결)"인지 구분한다
  function scan() {
    var now = Date.now();
    SYMS.forEach(function (S) {
      var s = S[0], b = BK[s], A = lv(b.a).sort(function (x, y) { return x.p - y.p; }), Bd = lv(b.b).sort(function (x, y) { return y.p - x.p; }); if (A.length < 20 || Bd.length < 20) return;
      var best = { a: A[0].p, b: Bd[0].p }, mid = (best.a + best.b) / 2, W = WALLS[s], seen = {};
      [['a', A], ['b', Bd]].forEach(function (sd) {
        var usds = sd[1].map(function (x) { return x.p * x.q; }), thr = Math.max(FLOOR[s], median(usds) * 8);
        sd[1].forEach(function (x, i) { var v = usds[i]; if (v < thr) return; var k = sd[0] + x.p; seen[k] = 1; var w = W[k]; if (!w) W[k] = { side: sd[0], p: x.p, since: now, v: v, peak: v }; else { w.v = v; if (v > w.peak) w.peak = v; } });
      });
      Object.keys(W).forEach(function (k) {
        if (seen[k]) return; var w = W[k]; delete W[k]; if (now - w.since < 10000) return;
        var reached = w.side === 'a' ? best.a >= w.p * 0.9995 : best.b <= w.p * 1.0005;
        LOG.unshift({ t: now, s: s, side: w.side, p: w.p, v: w.peak, age: now - w.since, kind: reached ? 'hit' : 'pull' }); if (LOG.length > 60) LOG.length = 60;
      });
    });
    schedule();
  }
  setInterval(scan, 2000);

  // 호가는 "가격 단위(틱) 몇 개"만 받을 수 있어서 현재가 근처 아주 좁은 구간만 보인다. 받은 범위의 1/4, 1/2, 전부를 기준으로 삼는다.
  function depth(s, frac) {
    var b = BK[s], A = lv(b.a), Bd = lv(b.b); if (!A.length || !Bd.length) return null;
    var best = Math.min.apply(null, A.map(function (x) { return x.p; })), bb = Math.max.apply(null, Bd.map(function (x) { return x.p; })), mid = (best + bb) / 2;
    var up = Math.max.apply(null, A.map(function (x) { return x.p; })) - mid, dn = mid - Math.min.apply(null, Bd.map(function (x) { return x.p; })), half = Math.min(up, dn) * frac, a = 0, d = 0;
    A.forEach(function (x) { if (x.p <= mid + half) a += x.p * x.q; }); Bd.forEach(function (x) { if (x.p >= mid - half) d += x.p * x.q; });
    return { a: a, b: d, mid: mid, half: half };
  }
  function seg(list, cur, fn) { var s = el('div', 'seg2'); list.forEach(function (x) { var b = el('button', x[0] === cur ? 'on' : '', x[1]); b.type = 'button'; b.onclick = function () { fn(x[0]); }; s.appendChild(b); }); return s; }
  function draw() {
    if (!box) return; box.innerHTML = '';
    var h = el('div', 'inshead'), t = el('h2'); t.textContent = '호가보조'; h.appendChild(t); h.appendChild(el('span', 'sp')); h.appendChild(seg(SYMS, sym, function (v) { sym = v; J.store('juno.basym', v); draw(); })); box.appendChild(h);
    var d1 = depth(sym, 1), d2 = depth(sym, 0.5);
    if (!d1) { box.appendChild(el('div', 'muted', state === '연결됨' ? '호가를 받는 중이에요...' : '바이비트 호가에 ' + state + ' 상태예요.')); return; }
    var mid = d1.mid, now = Date.now();
    var hd = el('div', 'liqh'); hd.textContent = '현재가 ' + Math.round(mid).toLocaleString('en-US') + ' 기준 호가 잔량 (받을 수 있는 호가 범위: 현재가 ±$' + d1.half.toFixed(0) + ' = ±' + (d1.half / mid * 100).toFixed(2) + '%)'; box.appendChild(hd);
    var cards = el('div', 'icards'); [0.25, 0.5, 1].forEach(function (p) {
      var d = depth(sym, p), tot = d.a + d.b, br = d.b / tot * 100, c = el('div', 'icard'); c.innerHTML = '<small></small><b></b><span></span>';
      c.children[0].textContent = '±$' + d.half.toFixed(0) + ' 범위 (±' + (d.half / mid * 100).toFixed(3) + '%)'; c.children[1].textContent = '매수 ' + usd(d.b) + ' · 매도 ' + usd(d.a); c.children[2].textContent = br >= 55 ? '사려는 주문이 ' + br.toFixed(0) + '% (받쳐주는 쪽)' : br <= 45 ? '팔려는 주문이 ' + (100 - br).toFixed(0) + '% (누르는 쪽)' : '균형 (매수 ' + br.toFixed(0) + '%)'; c.children[2].className = br >= 55 ? 'up' : br <= 45 ? 'dn' : ''; cards.appendChild(c);
    }); box.appendChild(cards);
    // 벽 목록
    var W = Object.keys(WALLS[sym]).map(function (k) { return WALLS[sym][k]; }), mk = function (side, title, color) {
      var list = W.filter(function (w) { return w.side === side; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 6), c = el('div', 'icard'); c.style.flex = '1'; var tt = el('small'); tt.textContent = title; c.appendChild(tt);
      if (!list.length) c.appendChild(el('span', 'muted', '눈에 띄는 벽 없음'));
      list.forEach(function (w) { var r = el('div', 'bawall'), dist = (w.p / mid - 1) * 100; r.innerHTML = '<b></b><em></em><small></small>'; r.children[0].textContent = Math.round(w.p).toLocaleString('en-US'); r.children[0].style.color = color; r.children[1].textContent = usd(w.v); r.children[2].textContent = (dist >= 0 ? '+' : '') + dist.toFixed(2) + '% · ' + dur(now - w.since) + ' 유지'; c.appendChild(r); }); return c;
    };
    var wl = el('div', 'bawl'); wl.appendChild(mk('a', '위쪽 매도벽 (가격이 오르기 힘든 자리일 수 있음)', 'var(--down)')); wl.appendChild(mk('b', '아래쪽 매수벽 (떨어질 때 받쳐줄 수 있는 자리)', 'var(--up)')); box.appendChild(wl);
    // 벽 변화 기록
    var h3 = el('div', 'liqh'); h3.textContent = '최근 사라진 벽'; box.appendChild(h3);
    var lg = LOG.filter(function (x) { return x.s === sym; });
    if (!lg.length) box.appendChild(el('div', 'muted', '아직 기록이 없어요. 벽이 10초 이상 버티다 사라지면 여기에 남아요.')); else {
      var tb = el('table', 'itbl'); lg.slice(0, 20).forEach(function (x) { var tr = el('tr'), c = function (v, k) { var td = el('td', k || ''); td.textContent = v; tr.appendChild(td); }; c(tm(x.t)); c(x.side === 'a' ? '매도벽' : '매수벽', x.side === 'a' ? 'dn' : 'up'); c(Math.round(x.p).toLocaleString('en-US')); c(usd(x.v)); c(dur(x.age) + ' 유지'); c(x.kind === 'hit' ? '가격이 닿아 소진' : '가격이 닿기 전에 철회'); tb.appendChild(tr); });
      var wr = el('div', 'itwrap'); wr.appendChild(tb); box.appendChild(wr);
    }
    var pulls = lg.filter(function (x) { return x.kind === 'pull'; }).length, m = el('div', 'fmean'); m.style.borderColor = 'var(--accent)'; m.innerHTML = '<b></b><ul></ul>'; m.children[0].textContent = '이 화면이 뜻하는 것'; var L = [];
    var tot1 = d1.a + d1.b, br1 = d1.b / tot1 * 100; L.push(br1 >= 55 ? '받은 호가 범위 안에서는 사려는 주문이 더 두껍습니다(' + br1.toFixed(0) + '%). 가격이 떨어질 때 받쳐줄 물량이 더 많다는 뜻이에요.' : br1 <= 45 ? '받은 호가 범위 안에서는 팔려는 주문이 더 두껍습니다(' + (100 - br1).toFixed(0) + '%). 가격이 오를 때 눌러줄 물량이 더 많다는 뜻이에요.' : '받은 호가 범위 안의 매수·매도 주문이 비슷해 한쪽으로 기울지 않았습니다.');
    if (lg.length >= 4) L.push('최근 사라진 벽 ' + lg.length + '개 중 ' + pulls + '개가 가격이 닿기 전에 철회됐습니다. ' + (pulls / lg.length >= 0.6 ? '철회 비율이 높아서 눈에 보이는 벽을 그대로 믿기 어려운 장입니다.' : '대부분 실제로 버티거나 체결된 벽이에요.'));
    L.push('벽은 일부러 올렸다가 취소하는 "가짜 벽"일 수 있습니다. 오래 유지된 벽일수록 믿을 만하고, 가격이 가까워지면 사라지는 벽은 조심하세요.'); L.forEach(function (x) { var li = el('li'); li.textContent = x; m.children[1].appendChild(li); }); box.appendChild(m);
    var f = el('div', 'muted'); f.textContent = '바이비트 USDT 무기한 계약 호가 1000단계 기준(현재가 근처 좁은 구간만 포함) · ' + state + ' · 벽의 기준: 해당 쪽 주문 평균의 8배 이상이면서 ' + usd(FLOOR[sym]) + ' 이상 · 차트를 켜 둔 동안만 모아요. 참고 자료이며 매매 신호가 아닙니다.'; box.appendChild(f);
  }
  J.insight.register('bookassist', { label: '호가보조', order: 45, mount: function (c) { box = el('div', 'inswrap'); c.appendChild(box); draw(); }, onShow: function () { draw(); } });
  setTimeout(start, 2500);
})();
