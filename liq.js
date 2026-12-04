/* 인사이트 > 청산: 바이비트·바이낸스·OKX 공개 시세로 비트·이더 실제 청산을 합산해 보여주고, 코인글래스 청산맵 링크를 둔다.
   청산 기록을 주는 무료 과거 자료가 없어서, 주노 차트를 켜 둔 동안 받은 것만 쌓인다(최근 24시간분을 이 기기에 보관). */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, box, sym = J.store('juno.liqsym') || 'BTCUSDT', win = J.store('juno.liqwin') || 3600;
  var SYMS = [['BTCUSDT', '비트코인'], ['ETHUSDT', '이더리움']];
  var WINS = [[900, '15분'], [3600, '1시간'], [14400, '4시간'], [86400, '24시간']];
  var EV = (J.store('juno.liq') || []).filter(function (e) { return Date.now() - e.t < 86400000; }), since = EV.length ? EV[0].t : null, saveT = null;
  var BIG = { BTCUSDT: 500000, ETHUSDT: 200000 };
  function usd(v) { return v >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? '$' + (v / 1e3).toFixed(1) + 'K' : '$' + v.toFixed(0); }
  function tm(t) { var d = new Date(t), p = function (n) { return (n < 10 ? '0' : '') + n; }; return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()); }
  function persist() { clearTimeout(saveT); saveT = setTimeout(function () { var cut = Date.now() - 86400000; EV = EV.filter(function (e) { return e.t >= cut; }); if (EV.length > 3000) EV = EV.slice(-3000); J.store('juno.liq', EV); }, 3000); }
  var XN = { B: '바이비트', N: '바이낸스', O: 'OKX' }, ST = { B: '연결 중', N: '연결 중', O: '연결 중' }, CONN = {};
  var CT = { 'BTC-USDT-SWAP': 0.01, 'ETH-USDT-SWAP': 0.1 };   // OKX 계약 1개당 코인 수
  function add(x, s, side, p, v) { if (!(p > 0 && v > 0)) return; EV.push({ t: Date.now(), x: x, s: s, side: side, p: p, v: v }); if (!since) since = Date.now(); persist(); schedule(); }
  // 거래소마다 방향 표기가 달라서 모두 'L'(롱이 청산됨) / 'S'(숏이 청산됨)으로 통일
  var PARSE = {
    B: function (m) { if (!m.topic || m.topic.indexOf('allLiquidation.') !== 0 || !m.data) return; m.data.forEach(function (d) { add('B', d.s, d.S === 'Buy' ? 'L' : 'S', parseFloat(d.p), parseFloat(d.p) * parseFloat(d.v)); }); },
    N: function (m) { var o = m.data && m.data.o; if (!o || (o.s !== 'BTCUSDT' && o.s !== 'ETHUSDT')) return; var p = parseFloat(o.ap) > 0 ? parseFloat(o.ap) : parseFloat(o.p), q = parseFloat(o.z) > 0 ? parseFloat(o.z) : parseFloat(o.q); add('N', o.s, o.S === 'SELL' ? 'L' : 'S', p, p * q); },
    O: function (m) { if (!m.data || !m.arg || m.arg.channel !== 'liquidation-orders') return; m.data.forEach(function (d) { var k = CT[d.instId]; if (!k) return; (d.details || []).forEach(function (x) { var p = parseFloat(x.bkPx); add('O', d.instId === 'BTC-USDT-SWAP' ? 'BTCUSDT' : 'ETHUSDT', (x.posSide === 'short' || (x.posSide !== 'long' && x.side === 'buy')) ? 'S' : 'L', p, p * parseFloat(x.sz) * k); }); }); }
  };
  // 바이낸스는 선물 웹소켓 주소 체계를 /market 등으로 나눴다고 해서 새 주소를 먼저 쓰고, 안 되면 예전 주소를 번갈아 시도한다
  var NURL = ['wss://fstream.binance.com/market/stream?streams=btcusdt@forceOrder/ethusdt@forceOrder', 'wss://fstream.binance.com/stream?streams=btcusdt@forceOrder/ethusdt@forceOrder'], ni = 0, GOT = { B: 0, N: 0, O: 0 }, OPENAT = {};
  var URLS = { B: 'wss://stream.bybit.com/v5/public/linear', O: 'wss://ws.okx.com:8443/ws/v5/public' };
  var DESC = ['B', 'N', 'O'];
  var drawT = null; function schedule() { if (drawT || !box || !box.offsetParent) return; drawT = setTimeout(function () { drawT = null; draw(); }, 500); }
  function connect(k) {
    var c = CONN[k] = CONN[k] || { ws: null, ping: null, retry: null }; if (c.ws) return;
    var w; try { w = new WebSocket(k === 'N' ? NURL[ni] : URLS[k]); } catch (e) { ST[k] = '연결 실패'; return; } c.ws = w;
    w.onopen = function () {
      ST[k] = '연결됨'; OPENAT[k] = Date.now();
      if (k === 'B') { w.send(JSON.stringify({ op: 'subscribe', args: SYMS.map(function (s) { return 'allLiquidation.' + s[0]; }) })); c.ping = setInterval(function () { try { w.send('{"op":"ping"}'); } catch (e) {} }, 20000); }
      if (k === 'O') { w.send(JSON.stringify({ op: 'subscribe', args: [{ channel: 'liquidation-orders', instType: 'SWAP' }] })); c.ping = setInterval(function () { try { w.send('ping'); } catch (e) {} }, 25000); }
      schedule();
    };
    w.onmessage = function (e) { if (e.data === 'pong') return; GOT[k]++; try { PARSE[k](JSON.parse(e.data)); } catch (x) {} };
    w.onerror = function () { ST[k] = '연결 오류'; if (k === 'N') ni = (ni + 1) % NURL.length; };
    w.onclose = function () { c.ws = null; if (c.ping) { clearInterval(c.ping); c.ping = null; } if (ST[k] === '연결됨') ST[k] = '끊김'; schedule(); c.retry = setTimeout(function () { connect(k); }, ST[k] === '연결 오류' ? 15000 : 3000); };
  }
  function start() { DESC.forEach(connect); }
  // 바이낸스가 연결은 됐는데 한참 아무것도 안 오고 다른 거래소는 계속 오면, 주소를 바꿔 다시 연결한다
  setInterval(function () {
    var c = CONN.N; if (!c || !c.ws || ST.N !== '연결됨' || GOT.N > 0 || !OPENAT.N || Date.now() - OPENAT.N < 240000 || GOT.B + GOT.O < 5) return;
    ni = (ni + 1) % NURL.length; OPENAT.N = Date.now(); try { c.ws.close(); } catch (e) {}
  }, 30000);
  function draw() {
    if (!box) return; box.innerHTML = '';
    var h = el('div', 'inshead'), t = el('h2'); t.textContent = '청산'; h.appendChild(t); h.appendChild(el('span', 'sp'));
    var s1 = el('div', 'seg2'); SYMS.forEach(function (x) { var b = el('button', x[0] === sym ? 'on' : '', x[1]); b.type = 'button'; b.onclick = function () { sym = x[0]; J.store('juno.liqsym', sym); draw(); }; s1.appendChild(b); }); h.appendChild(s1);
    var s2 = el('div', 'seg2'); s2.style.marginLeft = '8px'; WINS.forEach(function (x) { var b = el('button', x[0] === win ? 'on' : '', x[1]); b.type = 'button'; b.onclick = function () { win = x[0]; J.store('juno.liqwin', win); draw(); }; s2.appendChild(b); }); h.appendChild(s2);
    box.appendChild(h);
    // 청산맵 링크
    var lk = el('div', 'liqlinks'); lk.appendChild(el('span', 'muted', '앞으로 청산이 몰린 가격대(추정 청산맵)는 코인글래스에서 볼 수 있어요:'));
    [['청산맵 열기 ↗', 'https://www.coinglass.com/pro/futures/LiquidationMap'], ['청산 히트맵 ↗', 'https://www.coinglass.com/liquidation-heatmap']].forEach(function (x) { var a = document.createElement('a'); a.href = x[1]; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = x[0]; lk.appendChild(a); });
    box.appendChild(lk);
    var cut = Date.now() - win * 1000, ev = EV.filter(function (e) { return e.s === sym && e.t >= cut; });
    var L = 0, S = 0, nl = 0, ns = 0; ev.forEach(function (e) { if (e.side === 'L') { L += e.v; nl++; } else { S += e.v; ns++; } });
    var tot = L + S, cards = el('div', 'icards');
    var cd = function (a, b, c, k) { var d = el('div', 'icard'); d.innerHTML = '<small></small><b></b><span></span>'; d.children[0].textContent = a; d.children[1].textContent = b; d.children[2].textContent = c; if (k) d.children[2].className = k; return d; };
    cards.appendChild(cd('롱 청산 (롱 포지션이 강제 정리)', usd(L), nl + '건', 'dn'));
    cards.appendChild(cd('숏 청산 (숏 포지션이 강제 정리)', usd(S), ns + '건', 'up'));
    cards.appendChild(cd('합계', usd(tot), tot ? (L > S ? '롱 쪽이 더 많이 터졌어요' : S > L ? '숏 쪽이 더 많이 터졌어요' : '비슷해요') : '아직 없음'));
    box.appendChild(cards);
    var per = { B: 0, N: 0, O: 0 }; ev.forEach(function (e) { per[e.x || 'B'] += e.v; });
    var pl = el('div', 'muted'); pl.textContent = '거래소별 · ' + DESC.map(function (k) { return XN[k] + ' ' + usd(per[k]) + ' (' + ST[k] + (ST[k] === '연결됨' ? ' · 수신 ' + GOT[k] + '건' : '') + ')'; }).join(' · '); box.appendChild(pl);
    if (tot) { var bar = el('div', 'liqbar'); bar.innerHTML = '<i></i><i></i>'; bar.children[0].style.cssText = 'width:' + (L / tot * 100) + '%;background:var(--down)'; bar.children[1].style.cssText = 'width:' + (S / tot * 100) + '%;background:var(--up)'; box.appendChild(bar); }
    // 가격대별 막대
    if (ev.length) {
      var mn = Math.min.apply(null, ev.map(function (e) { return e.p; })), mx = Math.max.apply(null, ev.map(function (e) { return e.p; })), raw = Math.max((mx - mn) / 20, mx * 0.0005), mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 5, 10].map(function (k) { return k * mag; }).filter(function (v) { return v >= raw; })[0];
      var bk = {}; ev.forEach(function (e) { var k = Math.floor(e.p / step) * step; (bk[k] = bk[k] || { L: 0, S: 0 })[e.side] += e.v; });
      var keys = Object.keys(bk).map(Number).sort(function (a, b) { return b - a; }), top = Math.max.apply(null, keys.map(function (k) { return bk[k].L + bk[k].S; }));
      var hd = el('div', 'liqh'); hd.textContent = '가격대별 청산 금액'; box.appendChild(hd);
      var hs = el('div', 'liqhist'); keys.forEach(function (k) {
        var r = el('div', 'liqrow'), v = bk[k]; r.innerHTML = '<span></span><div><i></i><i></i></div><em></em>';
        r.children[0].textContent = k.toLocaleString('en-US'); r.children[1].children[0].style.cssText = 'width:' + (v.L / top * 100) + '%;background:var(--down)'; r.children[1].children[1].style.cssText = 'width:' + (v.S / top * 100) + '%;background:var(--up)'; r.children[2].textContent = usd(v.L + v.S); hs.appendChild(r);
      }); box.appendChild(hs);
      // 최근 목록
      var h3 = el('div', 'liqh'); h3.textContent = '최근 청산'; box.appendChild(h3);
      var tb = el('table', 'itbl'), big = BIG[sym];
      ev.slice(-30).reverse().forEach(function (e) {
        var tr = el('tr', e.v >= big ? 'liqbig' : ''), c = function (x, k) { var td = el('td', k || ''); td.textContent = x; tr.appendChild(td); };
        c(tm(e.t)); c(XN[e.x || 'B']); c(e.side === 'L' ? '롱 청산' : '숏 청산', e.side === 'L' ? 'dn' : 'up'); c(e.p.toLocaleString('en-US')); c(usd(e.v)); tb.appendChild(tr);
      });
      var wr = el('div', 'itwrap'); wr.appendChild(tb); box.appendChild(wr);
    } else box.appendChild(el('div', 'muted', '이 기간에 받은 청산이 아직 없어요. 주노 차트를 켜 두면 실시간으로 쌓여요.'));
    var f = el('div', 'muted'); f.textContent = '바이비트 + 바이낸스 + OKX의 USDT 무기한 계약 청산 합산 · 바이낸스는 같은 종목에서 1초에 가장 큰 한 건만 알려줘서 실제보다 적게 잡힐 수 있어요 · ' + (since ? tm(since) + ' (' + new Date(since).toLocaleDateString('ko-KR') + ')부터 수집한 자료' : '수집 시작 전') + ' · 과거 청산 자료는 받을 수 없어서 주노 차트를 켜 둔 동안(탭이 열려 있는 동안)만 쌓이고 최근 24시간만 보관해요. 큰 청산(' + usd(BIG[sym]) + ' 이상)은 굵게 표시돼요. 청산 규모는 참고 자료이며 매매 신호가 아닙니다.'; box.appendChild(f);
  }
  J.insight.register('liq', { label: '청산', order: 40, mount: function (c) { box = el('div', 'inswrap'); c.appendChild(box); draw(); }, onShow: function () { start(); draw(); } });
  setTimeout(start, 1500);   // 화면을 안 열어도 주노 차트가 켜져 있는 동안 계속 모은다
})();
