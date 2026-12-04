/* 인사이트 > 고래: ① 세 거래소 큰 체결 합산 ② 비트코인 온체인 대형 전송 ③ 큰 계정 롱·숏 비율.
   고래의 신원은 알 수 없고, 큰 돈의 움직임을 참고용으로 모아 보여준다. 큰 체결은 주노 차트를 켜 둔 동안만 쌓인다. */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, box, sym = J.store('juno.whsym') || 'BTCUSDT', win = J.store('juno.whwin') || 3600;
  var SYMS = [['BTCUSDT', '비트코인', 'BTC'], ['ETHUSDT', '이더리움', 'ETH']], WINS = [[900, '15분'], [3600, '1시간'], [14400, '4시간'], [86400, '24시간']];
  var BIGT = { BTCUSDT: 300000, ETHUSDT: 150000 };
  var EV = (J.store('juno.whale') || []).filter(function (e) { return Date.now() - e.t < 86400000; }), since = EV.length ? EV[0].t : null, saveT = null, drawT = null;
  var XN = { B: '바이비트', N: '바이낸스', O: 'OKX' }, ST = { B: '연결 중', N: '연결 중', O: '연결 중' }, GOT = { B: 0, N: 0, O: 0 }, CONN = {}, OPENAT = {}, ni = 0;
  var CT = { 'BTC-USDT-SWAP': 0.01, 'ETH-USDT-SWAP': 0.1 };
  var NURL = ['wss://fstream.binance.com/market/stream?streams=btcusdt@aggTrade/ethusdt@aggTrade', 'wss://fstream.binance.com/stream?streams=btcusdt@aggTrade/ethusdt@aggTrade'];
  var onchain = null, ocMsg = '불러오는 중...', ratios = null, rMsg = '불러오는 중...', rAt = 0;

  function usd(v) { return v >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? '$' + (v / 1e3).toFixed(0) + 'K' : '$' + v.toFixed(0); }
  function tm(t) { var d = new Date(t), p = function (n) { return (n < 10 ? '0' : '') + n; }; return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()); }
  function persist() { clearTimeout(saveT); saveT = setTimeout(function () { var cut = Date.now() - 86400000; EV = EV.filter(function (e) { return e.t >= cut; }); if (EV.length > 3000) EV = EV.slice(-3000); J.store('juno.whale', EV); }, 3000); }
  function schedule() { if (drawT || !box || !box.offsetParent) return; drawT = setTimeout(function () { drawT = null; draw(); }, 700); }

  // 한 번의 큰 주문이 여러 체결로 쪼개져 오므로, 같은 거래소·종목·방향의 1초 이내 체결은 하나로 묶는다
  var ACC = {};
  function trade(x, s, side, p, v) {
    if (!(p > 0 && v > 0)) return; var k = x + s + side, now = Date.now(), a = ACC[k];
    if (a && now - a.last <= 1000) { a.v += v; a.pv += p * v; a.last = now; } else { flush(k); ACC[k] = { x: x, s: s, side: side, t: now, last: now, v: v, pv: p * v }; }   // v = 달러 금액, pv = 가격×금액(가중평균용)
  }
  function flush(k) { var a = ACC[k]; if (!a) return; delete ACC[k]; if (a.v >= BIGT[a.s]) { EV.push({ t: a.t, x: a.x, s: a.s, side: a.side, p: a.pv / a.v, v: a.v }); if (!since) since = a.t; persist(); schedule(); } }
  setInterval(function () { var now = Date.now(); Object.keys(ACC).forEach(function (k) { if (now - ACC[k].last > 1000) flush(k); }); }, 500);

  var PARSE = {
    B: function (m) { if (!m.topic || m.topic.indexOf('publicTrade.') !== 0 || !m.data) return; m.data.forEach(function (d) { var p = parseFloat(d.p); trade('B', d.s, d.S === 'Buy' ? 'B' : 'S', p, p * parseFloat(d.v)); }); },
    N: function (m) { var d = m.data; if (!d || d.e !== 'aggTrade' || (d.s !== 'BTCUSDT' && d.s !== 'ETHUSDT')) return; var p = parseFloat(d.p); trade('N', d.s, d.m ? 'S' : 'B', p, p * parseFloat(d.q)); },
    O: function (m) { if (!m.data || !m.arg || m.arg.channel !== 'trades') return; m.data.forEach(function (d) { var k = CT[d.instId]; if (!k) return; var p = parseFloat(d.px); trade('O', d.instId === 'BTC-USDT-SWAP' ? 'BTCUSDT' : 'ETHUSDT', d.side === 'buy' ? 'B' : 'S', p, p * parseFloat(d.sz) * k); }); }
  };
  function connect(k) {
    var c = CONN[k] = CONN[k] || { ws: null, ping: null }; if (c.ws) return;
    var url = k === 'B' ? 'wss://stream.bybit.com/v5/public/linear' : k === 'O' ? 'wss://ws.okx.com:8443/ws/v5/public' : NURL[ni], w;
    try { w = new WebSocket(url); } catch (e) { ST[k] = '연결 실패'; return; } c.ws = w;
    w.onopen = function () {
      ST[k] = '연결됨'; OPENAT[k] = Date.now();
      if (k === 'B') { w.send(JSON.stringify({ op: 'subscribe', args: ['publicTrade.BTCUSDT', 'publicTrade.ETHUSDT'] })); c.ping = setInterval(function () { try { w.send('{"op":"ping"}'); } catch (e) {} }, 20000); }
      if (k === 'O') { w.send(JSON.stringify({ op: 'subscribe', args: [{ channel: 'trades', instId: 'BTC-USDT-SWAP' }, { channel: 'trades', instId: 'ETH-USDT-SWAP' }] })); c.ping = setInterval(function () { try { w.send('ping'); } catch (e) {} }, 25000); }
      schedule();
    };
    w.onmessage = function (e) { if (e.data === 'pong') return; GOT[k]++; try { PARSE[k](JSON.parse(e.data)); } catch (x) {} };
    w.onerror = function () { ST[k] = '연결 오류'; if (k === 'N') ni = (ni + 1) % NURL.length; };
    w.onclose = function () { c.ws = null; if (c.ping) { clearInterval(c.ping); c.ping = null; } if (ST[k] === '연결됨') ST[k] = '끊김'; schedule(); setTimeout(function () { connect(k); }, ST[k] === '연결 오류' ? 15000 : 3000); };
  }
  function start() { ['B', 'N', 'O'].forEach(connect); }
  setInterval(function () { var c = CONN.N; if (!c || !c.ws || ST.N !== '연결됨' || GOT.N > 0 || !OPENAT.N || Date.now() - OPENAT.N < 120000 || GOT.B + GOT.O < 50) return; ni = (ni + 1) % NURL.length; OPENAT.N = Date.now(); try { c.ws.close(); } catch (e) {} }, 30000);

  // ---- ② 온체인 (브라우저가 Blockchair 공개 API에서 직접 받음) ----
  function loadChain() {
    if (onchain && Date.now() - onchain.updated < 600000) return;
    var since = new Date(Date.now() - 86400000).toISOString().slice(0, 19).replace('T', ' ');
    fetch('https://api.blockchair.com/bitcoin/transactions?q=' + encodeURIComponent('time(' + since + '..)') + '&s=' + encodeURIComponent('output_total(desc)') + '&limit=20').then(function (r) { return r.json(); }).then(function (j) {
      var items = (j.data || []).map(function (r) { return { hash: r.hash, t: Date.parse(r.time.replace(' ', 'T') + 'Z') / 1000, btc: r.output_total / 1e8, usd: r.output_total_usd }; });
      if (!items.length) throw 0; onchain = { updated: Date.now(), items: items }; draw();
    }).catch(function () { ocMsg = '온체인 자료를 받지 못했어요. (무료 공개 서비스의 요청 제한이나 브라우저 제한일 수 있어요. 잠시 뒤 다시 열어보세요.)'; draw(); });
  }
  // ---- ③ 큰 계정 롱·숏 비율 (바이낸스 공개 통계) ----
  function loadRatios() {
    rAt = Date.now(); var out = {}, left = 3, S = sym;
    [['pos', 'topLongShortPositionRatio'], ['acc', 'topLongShortAccountRatio'], ['all', 'globalLongShortAccountRatio']].forEach(function (q) {
      fetch('https://fapi.binance.com/futures/data/' + q[1] + '?symbol=' + S + '&period=1h&limit=24').then(function (r) { return r.json(); }).then(function (j) { if (Array.isArray(j) && j.length) out[q[0]] = j; }).catch(function () {}).then(function () { if (--left === 0) { if (out.pos || out.acc || out.all) { ratios = { sym: S, d: out }; } else rMsg = '바이낸스 통계를 받지 못했어요. (지역·브라우저 제한으로 막혔을 수 있어요)'; draw(); } });
    });
  }

  function seg(list, cur, fn) { var s = el('div', 'seg2'); list.forEach(function (x) { var b = el('button', x[0] === cur ? 'on' : '', x[1]); b.type = 'button'; b.onclick = function () { fn(x[0]); }; s.appendChild(b); }); return s; }
  function sec(title, sub) { var d = el('section', 'fsec'), h = el('div', 'fhead'); h.innerHTML = '<h3></h3><small></small>'; h.children[0].textContent = title; h.children[1].textContent = sub; d.appendChild(h); return d; }
  function analyze(B, S, n, big) {
    var tot = B + S, out = []; if (!tot) return ['이 기간에는 큰 체결이 아직 없어요. 시장이 조용하거나, 막 수집을 시작한 상태입니다.'];
    var br = B / tot * 100;
    out.push(br >= 65 ? '큰 매수 체결이 ' + br.toFixed(0) + '%로 우세합니다. 큰 돈이 사는 쪽으로 움직이고 있어요.' : br <= 35 ? '큰 매도 체결이 ' + (100 - br).toFixed(0) + '%로 우세합니다. 큰 돈이 파는 쪽으로 움직이고 있어요.' : '큰 매수 ' + br.toFixed(0) + '% · 큰 매도 ' + (100 - br).toFixed(0) + '%로 한쪽으로 기울지 않았습니다. 큰 돈이 서로 맞서고 있는 모습이에요.');
    out.push('순매수(매수-매도)는 ' + (B >= S ? '+' : '-') + usd(Math.abs(B - S)) + '이고, 가장 큰 단일 체결은 ' + usd(big.v) + '(' + XN[big.x] + ', ' + (big.side === 'B' ? '매수' : '매도') + ')입니다.');
    out.push('큰 체결은 신원을 알 수 없습니다. 한 사람이 쪼개 넣은 것일 수도, 헤지·차익거래일 수도 있어서 방향을 확정하는 근거로 쓰기보다 참고만 하세요.');
    return out;
  }
  function draw() {
    if (!box) return; box.innerHTML = '';
    var h = el('div', 'inshead'), t = el('h2'); t.textContent = '고래'; h.appendChild(t); h.appendChild(el('span', 'sp'));
    h.appendChild(seg(SYMS, sym, function (v) { sym = v; J.store('juno.whsym', v); ratios = null; rMsg = '불러오는 중...'; loadRatios(); draw(); }));
    var w2 = seg(WINS, win, function (v) { win = v; J.store('juno.whwin', v); draw(); }); w2.style.marginLeft = '8px'; h.appendChild(w2); box.appendChild(h);

    // ① 큰 체결
    var s1 = sec('① 큰 체결 감시', '바이비트·바이낸스·OKX에서 한 번에 ' + usd(BIGT[sym]) + ' 이상 체결된 것을 합산 (1초 안의 쪼개진 체결은 하나로 묶음)'); box.appendChild(s1);
    var cut = Date.now() - win * 1000, ev = EV.filter(function (e) { return e.s === sym && e.t >= cut; }), B = 0, S = 0, nb = 0, ns = 0, per = { B: 0, N: 0, O: 0 }, big = null;
    ev.forEach(function (e) { if (e.side === 'B') { B += e.v; nb++; } else { S += e.v; ns++; } per[e.x] += e.v; if (!big || e.v > big.v) big = e; });
    var cards = el('div', 'icards');
    [['큰 매수 체결', usd(B), nb + '건', 'up'], ['큰 매도 체결', usd(S), ns + '건', 'dn'], ['순매수', (B >= S ? '+' : '-') + usd(Math.abs(B - S)), B + S ? (B >= S ? '사는 쪽이 더 큼' : '파는 쪽이 더 큼') : '아직 없음', B >= S ? 'up' : 'dn']].forEach(function (x) { var d = el('div', 'icard'); d.innerHTML = '<small></small><b></b><span></span>'; d.children[0].textContent = x[0]; d.children[1].textContent = x[1]; d.children[2].textContent = x[2]; d.children[2].className = x[3]; cards.appendChild(d); });
    s1.appendChild(cards);
    if (B + S) { var bar = el('div', 'liqbar'); bar.innerHTML = '<i></i><i></i>'; bar.children[0].style.cssText = 'width:' + (B / (B + S) * 100) + '%;background:var(--up)'; bar.children[1].style.cssText = 'width:' + (S / (B + S) * 100) + '%;background:var(--down)'; s1.appendChild(bar); }
    var pl = el('div', 'muted'); pl.textContent = '거래소별 · ' + ['B', 'N', 'O'].map(function (k) { return XN[k] + ' ' + usd(per[k]) + ' (' + ST[k] + (ST[k] === '연결됨' ? ' · 수신 ' + GOT[k] : '') + ')'; }).join(' · '); s1.appendChild(pl);
    var mean = el('div', 'fmean'); mean.style.borderColor = 'var(--accent)'; mean.innerHTML = '<b></b><ul></ul>'; mean.children[0].textContent = '지금 상태가 뜻하는 것';
    analyze(B, S, ev.length, big || { v: 0, x: 'B', side: 'B' }).forEach(function (x) { var li = el('li'); li.textContent = x; mean.children[1].appendChild(li); }); s1.appendChild(mean);
    if (ev.length) {
      var tb = el('table', 'itbl'); ev.slice(-25).reverse().forEach(function (e) { var tr = el('tr', e.v >= BIGT[sym] * 3 ? 'liqbig' : ''), c = function (x, k) { var td = el('td', k || ''); td.textContent = x; tr.appendChild(td); }; c(tm(e.t)); c(XN[e.x]); c(e.side === 'B' ? '큰 매수' : '큰 매도', e.side === 'B' ? 'up' : 'dn'); c(Math.round(e.p).toLocaleString('en-US')); c(usd(e.v)); tb.appendChild(tr); });
      var wr = el('div', 'itwrap'); wr.appendChild(tb); s1.appendChild(wr);
    }
    var n1 = el('div', 'muted'); n1.textContent = (since ? new Date(since).toLocaleString('ko-KR') + '부터 수집' : '수집 시작 전') + ' · 주노 차트를 켜 둔 동안만 쌓이고 최근 24시간만 보관해요. 바이낸스는 집계 체결(aggTrade) 기준입니다.'; s1.appendChild(n1);

    // ② 온체인
    var s2 = sec('② 비트코인 온체인 대형 전송', '최근 24시간 동안 블록체인에서 큰 금액이 오간 거래 (Blockchair 공개 자료, 이 화면을 열 때 불러옴)'); box.appendChild(s2);
    if (!onchain) s2.appendChild(el('div', 'muted', ocMsg)); else {
      var tb2 = el('table', 'itbl'), hr = el('tr'); ['시각', '금액(BTC)', '금액(USD)', '거래'].forEach(function (x) { var th = el('th'); th.textContent = x; hr.appendChild(th); }); tb2.appendChild(hr);
      onchain.items.slice(0, 15).forEach(function (r) { var tr = el('tr'), c = function (x) { var td = el('td'); td.textContent = x; tr.appendChild(td); return td; }; c(new Date(r.t * 1000).toLocaleString('ko-KR')); c(Math.round(r.btc).toLocaleString('en-US')); c(r.usd ? usd(r.usd) : '-'); var td = el('td'), a = document.createElement('a'); a.href = 'https://mempool.space/tx/' + r.hash; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = r.hash.slice(0, 8) + '… ↗'; td.appendChild(a); tr.appendChild(td); tb2.appendChild(tr); });
      var w3 = el('div', 'itwrap'); w3.appendChild(tb2); s2.appendChild(w3);
    }
    var n2 = el('div', 'muted'); n2.textContent = '금액은 거래의 출력 합계라서 "거스름돈으로 돌아온 몫"이 포함돼 실제 이동액보다 클 수 있어요. 어느 지갑이 거래소인지는 알 수 없어서 거래소 입출금 여부는 판단하지 못합니다. 이더리움 온체인은 아직 없어요.'; s2.appendChild(n2);

    // ③ 롱·숏 비율
    var s3 = sec('③ 큰 계정의 롱·숏 비율 (' + SYMS.filter(function (x) { return x[0] === sym; })[0][1] + ')', '바이낸스 선물이 공개하는 통계 · 1시간 간격'); box.appendChild(s3);
    if (!ratios || ratios.sym !== sym) s3.appendChild(el('div', 'muted', rMsg)); else {
      var ROW = [['pos', '큰 계정 보유 물량 기준', '자금이 큰 계정들이 실제로 쥔 물량 중 롱 비중'], ['acc', '큰 계정 수 기준', '자금이 큰 계정들 중 롱 포지션인 계정의 비중'], ['all', '전체 계정 수 기준', '일반 투자자까지 포함한 전체에서 롱 계정의 비중']];
      var g = el('div', 'icards'); ROW.forEach(function (r) {
        var a = ratios.d[r[0]]; if (!a) return; var cur = parseFloat(a[a.length - 1].longAccount) * 100, old = parseFloat(a[0].longAccount) * 100, d = el('div', 'icard');
        d.innerHTML = '<small></small><b></b><span></span><small></small>'; d.children[0].textContent = r[1]; d.children[1].textContent = '롱 ' + cur.toFixed(1) + '% · 숏 ' + (100 - cur).toFixed(1) + '%'; var df = cur - old; d.children[2].textContent = '24시간 전 대비 ' + (df >= 0 ? '+' : '') + df.toFixed(1) + '%p'; d.children[2].className = df >= 0 ? 'up' : 'dn'; d.children[3].textContent = r[2]; g.appendChild(d);
      }); s3.appendChild(g);
      var P = ratios.d.pos && parseFloat(ratios.d.pos[ratios.d.pos.length - 1].longAccount) * 100, A = ratios.d.all && parseFloat(ratios.d.all[ratios.d.all.length - 1].longAccount) * 100, m = el('div', 'fmean'); m.style.borderColor = 'var(--accent)'; m.innerHTML = '<b></b><ul></ul>'; m.children[0].textContent = '이 숫자가 뜻하는 것'; var L = [];
      if (P != null) L.push(P >= 55 ? '큰 계정들은 물량의 ' + P.toFixed(0) + '%를 롱에 두고 있어요. 큰 돈이 오른다 쪽에 기울어 있습니다.' : P <= 45 ? '큰 계정들은 물량의 ' + (100 - P).toFixed(0) + '%를 숏에 두고 있어요. 큰 돈이 내린다 쪽에 기울어 있습니다.' : '큰 계정들의 롱·숏이 거의 반반입니다. 뚜렷한 방향 베팅이 없어요.');
      if (P != null && A != null && Math.abs(P - A) >= 8) L.push('큰 계정(' + P.toFixed(0) + '%)과 전체 계정(' + A.toFixed(0) + '%)의 롱 비중이 많이 다릅니다. ' + (P > A ? '큰 돈은 일반 투자자보다 더 낙관적이에요.' : '큰 돈은 일반 투자자보다 더 신중합니다.'));
      L.push('롱 비중이 극단적으로 높으면 반대로 롱 청산에 취약하다는 뜻이기도 해서, 방향 신호가 아니라 쏠림 정도를 가늠하는 참고로만 보세요.'); L.forEach(function (x) { var li = el('li'); li.textContent = x; m.children[1].appendChild(li); }); s3.appendChild(m);
    }
    var f = el('div', 'muted'); f.textContent = '고래의 움직임은 신원을 알 수 없는 추정 자료이며 매수·매도 신호가 아닙니다.'; box.appendChild(f);
  }
  J.insight.register('whale', { label: '고래', order: 50, mount: function (c) { box = el('div', 'inswrap'); c.appendChild(box); draw(); }, onShow: function () { start(); draw(); loadChain(); if (Date.now() - rAt > 300000) loadRatios(); } });
  setTimeout(start, 2000);
})();
