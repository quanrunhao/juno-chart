/* 인사이트 > 청산: 바이비트·바이낸스·OKX 공개 시세로 비트·이더 실제 청산을 합산해 보여주고, 코인글래스 청산맵 링크를 둔다.
   청산 기록을 주는 무료 과거 자료가 없어서, 주노 차트를 켜 둔 동안 받은 것만 쌓인다(최근 24시간분을 이 기기에 보관). */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, box, sym = J.store('juno.liqsym') || 'BTCUSDT', win = J.store('juno.liqwin') || 3600;
  var SYMS = [['BTCUSDT', '비트코인'], ['ETHUSDT', '이더리움']];
  var WINS = [[900, '15분'], [3600, '1시간'], [14400, '4시간'], [86400, '24시간']];
  var EV = (J.store('juno.liq') || []).filter(function (e) { return Date.now() - e.t < 86400000; }), since = EV.length ? EV[0].t : null, saveT = null;
  var helpOn = !!J.store('juno.liqhelp'), BIG = { BTCUSDT: 500000, ETHUSDT: 200000 };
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
  J.liqStart = start; J.liqEvents = function () { return EV; };   // 차트 지표('큰 청산 표시')가 쓴다: 지표를 켜면 수집을 시작
  // 바이낸스가 연결은 됐는데 한참 아무것도 안 오고 다른 거래소는 계속 오면, 주소를 바꿔 다시 연결한다
  setInterval(function () {
    var c = CONN.N; if (!c || !c.ws || ST.N !== '연결됨' || GOT.N > 0 || !OPENAT.N || Date.now() - OPENAT.N < 240000 || GOT.B + GOT.O < 5) return;
    ni = (ni + 1) % NURL.length; OPENAT.N = Date.now(); try { c.ws.close(); } catch (e) {}
  }, 30000);

  var HELP = [
    '청산은 레버리지(빌린 돈)로 거래하던 사람이 손실이 커져 증거금이 바닥나면 거래소가 포지션을 강제로 정리하는 것입니다.',
    '롱 청산 = 가격이 떨어져서 "오른다에 걸었던 사람"이 정리된 것. 숏 청산 = 가격이 올라서 "내린다에 걸었던 사람"이 정리된 것입니다.',
    '롱 청산이 많다 = 최근 가격이 내려가며 롱이 쓸려 나가는 중. 숏 청산이 많다 = 가격이 올라가며 숏이 쓸려 나가는 중입니다.',
    '청산은 강제 매도(롱)나 강제 매수(숏)라서 가격 움직임을 더 키웁니다. 한 번 터지면 다음 청산을 부르는 "연쇄 청산"이 생기기도 합니다.',
    '청산이 한 번에 크게 몰린 뒤에는 쏠림이 정리돼 움직임이 잠잠해지거나 반대로 튀는 경우가 많지만, 그게 곧 바닥·천장이라는 보장은 없습니다.',
    '가격대별 막대에서 긴 곳은 그 가격 근처에서 포지션이 많이 쓸려 나간 자리입니다. 그 가격이 어떤 사람들에게 위험했는지를 보여주는 기록입니다.',
    '청산은 이미 일어난 결과입니다. 앞으로를 알려주는 신호가 아니라 지금 시장이 얼마나 과열됐는지 가늠하는 참고 자료로 보세요.'
  ];
  function analyze(ev, tot, L, S, nl, ns) {
    var out = [];
    if (!tot) return ['이 기간에는 아직 청산이 없어요. 시장이 비교적 조용하거나, 막 수집을 시작한 상태입니다.'];
    var lr = L / tot * 100;
    if (lr >= 65) out.push('롱 청산이 ' + lr.toFixed(0) + '%로 우세합니다. 가격이 내려가며 오른다에 걸었던 사람들이 정리되고 있다는 뜻이에요. 하락 압력이 이어지는 중이거나, 한 번 크게 밀린 뒤일 수 있습니다.');
    else if (lr <= 35) out.push('숏 청산이 ' + (100 - lr).toFixed(0) + '%로 우세합니다. 가격이 올라가며 내린다에 걸었던 사람들이 정리되고 있다는 뜻이에요. 급하게 오르는 "숏 스퀴즈" 모습일 수 있습니다.');
    else out.push('롱 ' + lr.toFixed(0) + '% · 숏 ' + (100 - lr).toFixed(0) + '%로 한쪽으로 크게 기울지 않았습니다. 위아래로 크게 흔들리며 양쪽이 모두 털리는 장일 수 있습니다.');
    // 평소 대비 규모 (이 기간 길이로 쪼갠 과거 구간 평균과 비교)
    var now = Date.now(), n = 0, sum = 0, spanOk = EV.length && now - EV[0].t > win * 1000 * 3;
    if (spanOk) { for (var k = 1; k <= 6; k++) { var a = now - (k + 1) * win * 1000, b = now - k * win * 1000; if (a < EV[0].t) break; var v = 0; EV.forEach(function (e) { if (e.s === sym && e.t >= a && e.t < b) v += e.v; }); sum += v; n++; } }
    if (n >= 2 && sum > 0) { var ratio = tot / (sum / n); out.push(ratio >= 3 ? '직전 구간들 평균의 ' + ratio.toFixed(1) + '배로 청산이 폭발적으로 많습니다. 시장이 크게 요동치는 때입니다.' : ratio >= 1.5 ? '직전 구간들 평균보다 ' + ratio.toFixed(1) + '배 많습니다. 평소보다 시장이 불안정합니다.' : ratio <= 0.5 ? '직전 구간들 평균의 절반 이하라 평소보다 조용합니다.' : '직전 구간들과 비슷한 수준입니다.'); }
    else out.push('"평소보다 많은지"는 자료가 더 쌓여야 비교할 수 있어요. (최소 기간의 3배 이상 모여야 해요)');
    // 가격 집중
    var by = {}; ev.forEach(function (e) { var k = Math.round(e.p / (sym === 'BTCUSDT' ? 200 : 10)) * (sym === 'BTCUSDT' ? 200 : 10); by[k] = (by[k] || 0) + e.v; });
    var bk = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; })[0];
    if (bk && by[bk] / tot >= 0.3 && ev.length >= 8) out.push(Number(bk).toLocaleString('en-US') + ' 부근에 청산의 ' + (by[bk] / tot * 100).toFixed(0) + '%가 몰렸습니다. 이 가격대가 많은 사람들에게 위험 구간이었다는 뜻입니다.');
    var big = ev.filter(function (e) { return e.v >= BIG[sym]; }).length;
    if (big) out.push('큰 청산(' + usd(BIG[sym]) + ' 이상)이 ' + big + '건 있었습니다. 큰 포지션이 한 번에 정리되면 가격이 더 크게 출렁일 수 있습니다.');
    return out;
  }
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
    var mean = el('div', 'fmean'); mean.style.borderColor = 'var(--accent)'; mean.innerHTML = '<b></b><ul></ul>'; mean.children[0].textContent = '지금 상태가 뜻하는 것 (' + WINS.filter(function (w) { return w[0] === win; })[0][1] + ' 기준)';
    analyze(ev, tot, L, S, nl, ns).forEach(function (x) { var li = el('li'); li.textContent = x; mean.children[1].appendChild(li); });
    var hb = el('button', 'sbtn', helpOn ? '보는 법 접기' : '? 청산 보는 법'); hb.type = 'button'; hb.onclick = function () { helpOn = !helpOn; J.store('juno.liqhelp', helpOn ? 1 : 0); draw(); }; mean.appendChild(hb);
    if (helpOn) { var hu = el('ul', 'liqhelp'); HELP.forEach(function (x) { var li = el('li'); li.textContent = x; hu.appendChild(li); }); mean.appendChild(hu); }
    box.appendChild(mean);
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
