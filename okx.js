/* OKX 내 포지션 (읽기 전용): 포지션·미체결 주문·손절/익절을 차트에 선으로 보여줌. 주문/매매 기능은 없음.
   API 키는 이 기기의 localStorage('juno.okx')에만 저장되며 백업에 들어가지 않음. 반드시 '읽기 전용' 키를 쓸 것. */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var CFG = J.store('juno.okx') || { key: '', secret: '', pass: '', demo: false, line: true };
  var BASE = 'https://www.okx.com';
  var S = { pos: [], ord: [], algo: [], eq: null, err: '', t: 0, busy: false, fund: {}, fills: [] };
  var fillTimer = null;
  var body, timer = null;

  function sym(instId) { return String(instId).replace(/-(SWAP|\d{6})$/, '').replace(/-/g, ''); }
  function connected() { return !!(CFG.key && CFG.secret && CFG.pass); }
  function b64(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function sign(msg) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(CFG.secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
      .then(function (k) { return crypto.subtle.sign('HMAC', k, enc.encode(msg)); }).then(b64);
  }
  function api(path) {                       // 읽기(GET)만 한다
    var ts = new Date().toISOString();
    return sign(ts + 'GET' + path).then(function (sg) {
      var h = { 'OK-ACCESS-KEY': CFG.key, 'OK-ACCESS-SIGN': sg, 'OK-ACCESS-TIMESTAMP': ts, 'OK-ACCESS-PASSPHRASE': CFG.pass };
      if (CFG.demo) h['x-simulated-trading'] = '1';
      return fetch(BASE + path, { headers: h });
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j.code !== '0') throw new Error('OKX 응답: ' + (j.msg || j.code) + ' (' + j.code + ')');
      return j.data || [];
    });
  }
  function load() {
    if (!connected() || S.busy) return; S.busy = true;
    Promise.all([api('/api/v5/account/positions'), api('/api/v5/trade/orders-pending'),
      api('/api/v5/trade/orders-algo-pending?ordType=conditional'), api('/api/v5/trade/orders-algo-pending?ordType=oco'), api('/api/v5/account/balance')])
      .then(function (r) {
        S.pos = r[0].filter(function (p) { return +p.pos !== 0; }); S.ord = r[1]; S.algo = r[2].concat(r[3]);
        S.eq = r[4][0] ? +r[4][0].totalEq : null; S.err = ''; S.t = Date.now();
        return loadFunding();
      }).catch(function (e) {
        S.err = /Failed to fetch|NetworkError|Load failed/i.test(String(e.message)) ? 'OKX에 연결하지 못했어요. 인터넷 문제이거나, 브라우저에서 OKX로 직접 요청이 막혀 있을 수 있어요.' : e.message;
      }).then(function () { S.busy = false; J.Draw.ver++; render(); renderBottom(); });
  }
  // 펀딩비: OKX 공개 정보(서명 필요 없음). 포지션이 있는 종목만 불러온다.
  function loadFunding() {
    var ids = {}; S.pos.forEach(function (x) { ids[x.instId] = 1; });
    return Promise.all(Object.keys(ids).map(function (id) {
      return fetch(BASE + '/api/v5/public/funding-rate?instId=' + encodeURIComponent(id)).then(function (r) { return r.json(); }).then(function (j) {
        var d = j.data && j.data[0]; if (d) S.fund[id] = { rate: +d.fundingRate, time: +d.fundingTime };
      }).catch(function () {});
    }));
  }
  // 이번 정산에서 내 포지션이 받는(+)/내는(-) 예상 금액
  function fundPay(x) {
    var f = S.fund[x.instId]; if (!f || !isFinite(f.rate)) return null;
    var long = x.posSide === 'long' || (x.posSide === 'net' && +x.pos > 0), notional = Math.abs(+x.notionalUsd) || Math.abs(+x.pos) * (+x.markPx);
    return (long ? -1 : 1) * notional * f.rate;
  }
  function fundTxt(x) {
    var f = S.fund[x.instId]; if (!f) return '-';
    var pay = fundPay(x), left = Math.max(0, f.time - Date.now()), h = Math.floor(left / 3600000), m = Math.floor(left % 3600000 / 60000), d = new Date(f.time);
    return { rate: (f.rate * 100 >= 0 ? '+' : '') + (f.rate * 100).toFixed(4) + '%', next: h + '시간 ' + m + '분 후 (' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ')', pay: pay, who: f.rate > 0 ? '롱→숏 지급' : f.rate < 0 ? '숏→롱 지급' : '지급 없음' };
  }
  // ----- 내 체결 내역 (최근 약 3개월, OKX가 주는 만큼) → 차트에 LL·LS·SS·SL -----
  // 롱 진입=LL, 롱 청산=LS, 숏 진입=SS, 숏 청산=SL
  function fillTag(f) {
    var buy = f.side === 'buy', ps = f.posSide;
    if (ps === 'long') return buy ? 'LL' : 'LS';
    if (ps === 'short') return buy ? 'SL' : 'SS';
    var close = f.fillPnl !== '' && f.fillPnl != null && +f.fillPnl !== 0;     // 한 방향(net) 계좌: 손익이 찍히면 청산 체결
    return close ? (buy ? 'SL' : 'LS') : (buy ? 'LL' : 'SS');
  }
  function loadFills() {
    if (!connected()) return;
    var all = [];
    (function page(n, after) {
      api('/api/v5/trade/fills-history?instType=SWAP&limit=100' + (after ? '&after=' + after : '')).then(function (r) {
        all = all.concat(r);
        if (r.length >= 100 && n < 3) return page(n + 1, r[r.length - 1].billId);
        S.fills = all.map(function (f) { return { s: sym(f.instId), t: Math.floor(+f.ts / 1000), px: +f.fillPx, tag: fillTag(f) }; }).filter(function (f) { return f.px > 0 && f.t > 0; });
        J.Draw.ver++;
      }).catch(function () {});
    })(0, '');
  }
  function lum(c) { var m = /^#?([0-9a-f]{6})$/i.exec(String(c).trim()); if (!m) return 0.3; var n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }
  function drawFills(p, ctx, pl) {
    if (CFG.fills === false || !connected() || !S.fills.length || !p.data.length) return;
    var d = p.data, s = p.cfg.s, first = d[0].time, upc = J.css('--up'), dnc = J.css('--down'), last = d[d.length - 1].time + (p.ivl ? p.ivl() : 0);
    ctx.save(); ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    S.fills.forEach(function (f) {
      if (f.s !== s || f.t < first || f.t > last) return;
      var lo = 0, hi = d.length - 1, r = 0; while (lo <= hi) { var m = (lo + hi) >> 1; if (d[m].time <= f.t) { r = m; lo = m + 1; } else hi = m - 1; }
      var x = p.timeToX(d[r].time), y = p.pToY(f.px); if (x == null || y == null || x < -10 || x > pl.w + 10) return;
      var sellSide = f.tag === 'LS' || f.tag === 'SS', yy = y + (sellSide ? -11 : 11), w = 22, h = 14;
      var ac = sellSide ? dnc : upc;      // 산 것(LL·SL)은 초록, 판 것(LS·SS)은 빨강 — 롱·숏 상관없이
      ctx.fillStyle = ac; ctx.globalAlpha = 0.92; ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - w / 2, yy - h / 2, w, h, 7); else ctx.rect(x - w / 2, yy - h / 2, w, h);
      ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = lum(ac) > 0.6 ? '#1b2330' : '#fff'; ctx.fillText(f.tag, x, yy + 0.5);
      ctx.strokeStyle = ac; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, yy + (sellSide ? h / 2 : -h / 2)); ctx.lineTo(x, y); ctx.stroke();
    });
    ctx.restore();
  }
  function start() { clearInterval(fillTimer); if (connected()) { fillTimer = setInterval(function () { if (!document.hidden) loadFills(); }, 60000); loadFills(); } clearInterval(timer); if (connected()) { timer = setInterval(function () { if (!document.hidden) load(); }, 10000); load(); } }

  // ----- 차트 선 -----
  function drawLine(p, ctx, pl, price, color, text, dash) {
    var y = p.pToY(price); if (y == null || y < 0 || y > pl.h) return;
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.2; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pl.w, y); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = '11px sans-serif'; var w = ctx.measureText(text).width + 10, x = pl.w - w - 6;
    ctx.fillStyle = color; ctx.globalAlpha = 0.92; ctx.fillRect(x, y - 9, w, 18); ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 5, y); ctx.restore();
  }
  // 마우스 가격에서 내 포지션이 청산되면 얼마(USDT)·몇 %인지 (차트 마우스 옆 표시용). 수량은 명목가치÷현재가로 추정, %는 증거금 대비
  J.okxPnl = function (s, price) {
    if (!connected() || !(price > 0)) return [];
    var out = [];
    S.pos.forEach(function (x) {
      if (sym(x.instId) !== s) return;
      var long = x.posSide === 'long' || (x.posSide === 'net' && +x.pos > 0), avg = +x.avgPx, mk = +x.markPx || +x.last || 0, notional = +x.notionalUsd;
      if (!(avg > 0) || !(notional > 0) || !(mk > 0)) return;
      var units = notional / mk, usd = (long ? 1 : -1) * units * (price - avg), margin = +x.imr || +x.margin, lev = +x.lever || 0;
      var pct = margin > 0 ? usd / margin * 100 : (lev ? (long ? 1 : -1) * (price - avg) / avg * lev * 100 : null);
      out.push({ long: long, usd: usd, pct: pct, lev: lev });
    });
    return out;
  };
  J.okxDraw = function (p, ctx, pl) {
    try { drawFills(p, ctx, pl); } catch (e) {}
    if (!CFG.line || !connected()) return;
    var s = p.cfg.s, up = J.css('--up'), dn = J.css('--down');
    S.pos.forEach(function (x) {
      if (sym(x.instId) !== s) return;
      var long = x.posSide === 'long' || (x.posSide === 'net' && +x.pos > 0), upl = +x.upl, sz = Math.abs(+x.pos);
      drawLine(p, ctx, pl, +x.avgPx, long ? up : dn, (long ? '롱 ' : '숏 ') + sz + ' · 평단 ' + J.fmt(+x.avgPx, p.prec || 1) + ' · ' + (upl >= 0 ? '+' : '') + upl.toFixed(2), []);
      if (+x.liqPx) drawLine(p, ctx, pl, +x.liqPx, '#f0a020', '청산 ' + J.fmt(+x.liqPx, p.prec || 1), [2, 4]);
    });
    S.ord.forEach(function (o) { if (sym(o.instId) === s && +o.px) drawLine(p, ctx, pl, +o.px, '#6b7a90', (o.side === 'buy' ? '매수' : '매도') + ' 주문 ' + o.sz, [6, 4]); });
    S.algo.forEach(function (o) {
      if (sym(o.instId) !== s) return;
      if (+o.tpTriggerPx) drawLine(p, ctx, pl, +o.tpTriggerPx, '#2e9e6b', '익절 ' + J.fmt(+o.tpTriggerPx, p.prec || 1), [6, 4]);
      if (+o.slTriggerPx) drawLine(p, ctx, pl, +o.slTriggerPx, '#c24848', '손절 ' + J.fmt(+o.slTriggerPx, p.prec || 1), [6, 4]);
      if (+o.triggerPx && !+o.tpTriggerPx && !+o.slTriggerPx) drawLine(p, ctx, pl, +o.triggerPx, '#8a6fd0', '조건 주문 ' + J.fmt(+o.triggerPx, p.prec || 1), [6, 4]);
    });
  };

  // ----- 화면 -----
  function save() { J.store('juno.okx', CFG); }
  function card(x) {
    var long = x.posSide === 'long' || (x.posSide === 'net' && +x.pos > 0), upl = +x.upl, c = el('div', 'okp');
    var h = el('div', 'okh'), nm = el('b'); nm.textContent = x.instId; var tg = el('span', 'tg ' + (long ? 'l' : 's')); tg.textContent = (long ? '롱' : '숏') + (x.lever ? ' ' + x.lever + 'x' : '');
    h.appendChild(nm); h.appendChild(tg); c.appendChild(h);
    var rows = [['수량', Math.abs(+x.pos)], ['평단', x.avgPx], ['현재가', x.markPx], ['청산가', +x.liqPx ? x.liqPx : '-'], ['미실현 손익', (upl >= 0 ? '+' : '') + upl.toFixed(2) + (x.uplRatio ? ' (' + (x.uplRatio * 100).toFixed(1) + '%)' : '')]].concat((function () { var f = fundTxt(x); if (f === '-') return []; return [['펀딩비', f.rate + ' · ' + f.who], ['다음 정산', f.next], ['예상 정산금', (f.pay >= 0 ? '+' : '') + f.pay.toFixed(3) + ' USD' + (f.pay >= 0 ? ' (받음)' : ' (냄)')]]; })());
    rows.forEach(function (r) { var d = el('div', 'okr'), a = el('span'), v = el('span'); a.textContent = r[0]; v.textContent = r[1]; if (r[0].indexOf('손익') >= 0) v.className = upl >= 0 ? 'up' : 'dn'; if (r[0] === '예상 정산금') v.className = String(r[1]).charAt(0) === '+' ? 'up' : 'dn'; d.appendChild(a); d.appendChild(v); c.appendChild(d); });
    c.onclick = function () { J.openSymbol(sym(x.instId)); };
    return c;
  }
  function render() {
    if (!body) return; body.innerHTML = '';
    var set = el('details'); set.open = !connected(); var sm = el('summary', '', connected() ? 'API 설정' : 'API 연결하기'); set.appendChild(sm);
    var warn = el('div', 'muted', '⚠ OKX에서 API 키를 만들 때 권한은 "읽기"만 체크하세요. 거래·출금 권한은 절대 주지 마세요. 키는 이 기기에만 저장되고 백업에 들어가지 않습니다.'); set.appendChild(warn);
    [['key', 'API 키'], ['secret', '시크릿 키'], ['pass', '패스프레이즈']].forEach(function (f) {
      var i = el('input', 'sinp'); i.type = f[0] === 'key' ? 'text' : 'password'; i.placeholder = f[1]; i.value = CFG[f[0]] || ''; i.autocomplete = 'new-password'; i.name = 'juno-okx-' + f[0]; i.spellcheck = false; i.oninput = function () { CFG[f[0]] = i.value.trim(); }; set.appendChild(i);
    });
    var lb = el('label', 'frm'), cb = el('input'); cb.type = 'checkbox'; cb.checked = !!CFG.demo; cb.onchange = function () { CFG.demo = cb.checked; }; lb.appendChild(cb); lb.appendChild(document.createTextNode('모의투자 계정 (데모 키)')); set.appendChild(lb);
    var row = el('div', 'frm'), sv = el('button', 'sbtn pri', '저장하고 연결'), dc = el('button', 'sbtn danger', '연결 끊기 (키 삭제)'); sv.type = dc.type = 'button';
    sv.onclick = function () { save(); S.err = ''; start(); render(); renderBottom(); };
    dc.onclick = function () { if (!confirm('저장된 API 키를 이 기기에서 삭제할까요?')) return; CFG.key = CFG.secret = CFG.pass = ''; save(); clearInterval(timer); S = { pos: [], ord: [], algo: [], eq: null, err: '', t: 0, busy: false, fund: {} }; J.Draw.ver++; render(); renderBottom(); };
    row.appendChild(sv); if (connected()) row.appendChild(dc); set.appendChild(row); body.appendChild(set);
    if (!connected()) return;
    var top = el('div', 'frm'), lb2 = el('label'), c2 = el('input'); c2.type = 'checkbox'; c2.checked = !!CFG.line;
    c2.onchange = function () { CFG.line = c2.checked; save(); J.Draw.ver++; }; lb2.appendChild(c2); lb2.appendChild(document.createTextNode('차트에 선으로 표시'));
    var rb = el('button', 'sbtn', '새로고침'); rb.type = 'button'; rb.onclick = load; top.appendChild(lb2); top.appendChild(rb); body.appendChild(top);
    var fr = el('div', 'frm'), lf = el('label'), cf = el('input'); cf.type = 'checkbox'; cf.checked = CFG.fills !== false;
    cf.onchange = function () { CFG.fills = cf.checked; save(); J.Draw.ver++; }; lf.appendChild(cf); lf.appendChild(document.createTextNode('차트에 내 체결 표시 (산 것 LL·SL 초록 / 판 것 LS·SS 빨강)')); fr.appendChild(lf); body.appendChild(fr);
    var tp = el('div', 'frm'), l3 = el('label'), c3 = el('input'); c3.type = 'checkbox'; c3.checked = CFG.bottom !== false;
    c3.onchange = function () { CFG.bottom = c3.checked; save(); renderBottom(); }; l3.appendChild(c3); l3.appendChild(document.createTextNode('차트 아래에 표로 보기')); tp.appendChild(l3); body.appendChild(tp);
    var st = el('div', 'muted'); st.textContent = S.err ? '' : (S.t ? '10초마다 자동 갱신 · ' + new Date(S.t).toLocaleTimeString('ko-KR') + (S.eq != null ? ' · 총 자산 ' + S.eq.toFixed(2) + ' USD' : '') : '불러오는 중...'); body.appendChild(st);
    if (S.err) { var er = el('div', 'okerr'); er.textContent = S.err; body.appendChild(er); }
    if (S.t && !S.pos.length) body.appendChild(el('div', 'muted', '열려 있는 포지션이 없습니다.'));
    S.pos.forEach(function (x) { body.appendChild(card(x)); });
    var n = S.ord.length + S.algo.length;
    if (n) { var h = el('h4'); h.textContent = '미체결·조건 주문 ' + n + '개'; body.appendChild(h); }
    S.ord.forEach(function (o) { var d = el('div', 'okr okline'); d.textContent = o.instId + ' · ' + (o.side === 'buy' ? '매수' : '매도') + ' ' + o.sz + ' @ ' + o.px; body.appendChild(d); });
    S.algo.forEach(function (o) { var d = el('div', 'okr okline'); d.textContent = o.instId + ' · ' + (o.tpTriggerPx ? '익절 ' + o.tpTriggerPx + ' ' : '') + (o.slTriggerPx ? '손절 ' + o.slTriggerPx : '') + (o.triggerPx && !o.tpTriggerPx && !o.slTriggerPx ? '조건 ' + o.triggerPx : ''); body.appendChild(d); });
  }

  // ----- 차트 아래 패널 (거래소처럼 표로 보기) -----
  var bp, bpHead, bpBody, tab = 'pos';
  function mountBottom() {
    var grid = document.getElementById('grid'); if (!grid || bp) return;
    var center = el('div'); center.id = 'center'; grid.parentNode.insertBefore(center, grid); center.appendChild(grid);
    bp = el('div'); bp.id = 'bpanel'; bp.style.display = 'none';
    var rz = el('div', 'bprz'); rz.title = '끌어서 높이 조절';
    rz.onpointerdown = function (e) {
      e.preventDefault(); var y0 = e.clientY, h0 = CFG.bh || 200; rz.setPointerCapture(e.pointerId);
      rz.onpointermove = function (ev) { CFG.bh = Math.max(90, Math.min(window.innerHeight * 0.7, h0 + (y0 - ev.clientY))); bp.style.height = CFG.bh + 'px'; };
      rz.onpointerup = function () { rz.onpointermove = rz.onpointerup = null; save(); };
    };
    bpHead = el('div', 'bphead'); bpBody = el('div', 'bpbody');
    bp.appendChild(rz); bp.appendChild(bpHead); bp.appendChild(bpBody); center.appendChild(bp);
  }
  function tbl(cols, rows, onRow) {
    var t = el('table', 'bpt'), th = el('tr');
    cols.forEach(function (c) { var h = el('th'); h.textContent = c; th.appendChild(h); }); t.appendChild(th);
    rows.forEach(function (r) {
      var tr = el('tr'); if (onRow) { tr.style.cursor = 'pointer'; tr.onclick = function () { onRow(r); }; }
      r.cells.forEach(function (c) { var td = el('td'); td.textContent = c.t; if (c.c) td.className = c.c; tr.appendChild(td); }); t.appendChild(tr);
    });
    return t;
  }
  function ts(ms) { var d = new Date(+ms); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function num(v, d) { v = +v; return isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: d == null ? 4 : d }) : '-'; }
  function renderBottom() {
    mountBottom(); if (!bp) return;
    var show = connected() && CFG.bottom !== false; bp.style.display = show ? 'flex' : 'none';
    if (!show) { J.panels().forEach(function (p) { p.sizeOverlay && p.sizeOverlay(); }); return; }
    bp.style.height = (CFG.min ? 30 : (CFG.bh || 200)) + 'px'; bp.classList.toggle('min', !!CFG.min);
    bpHead.innerHTML = '';
    [['pos', '포지션 (' + S.pos.length + ')'], ['ord', '미체결 주문 (' + S.ord.length + ')'], ['algo', '익절·손절 / 조건 주문 (' + S.algo.length + ')']].forEach(function (t) {
      var b = el('button', tab === t[0] ? 'on' : '', t[1]); b.type = 'button'; b.onclick = function () { tab = t[0]; CFG.min = false; save(); renderBottom(); }; bpHead.appendChild(b);
    });
    var sp = el('span', 'sp'); bpHead.appendChild(sp);
    var info = el('span', 'muted'); info.textContent = S.err ? '⚠ 연결 오류 (오른쪽 포지션 탭 확인)' : (S.eq != null ? '총 자산 ' + S.eq.toFixed(2) + ' USD' : ''); bpHead.appendChild(info);
    var mb = el('button', 'x', CFG.min ? '▲' : '▼'); mb.type = 'button'; mb.title = CFG.min ? '펼치기' : '접기'; mb.onclick = function () { CFG.min = !CFG.min; save(); renderBottom(); }; bpHead.appendChild(mb);
    var cb = el('button', 'x', '✕'); cb.type = 'button'; cb.title = '아래 패널 닫기 (오른쪽 포지션 탭에서 다시 켤 수 있음)'; cb.onclick = function () { CFG.bottom = false; save(); renderBottom(); render(); }; bpHead.appendChild(cb);
    bpBody.innerHTML = '';
    var open = function (r) { J.openSymbol(sym(r.id)); };
    if (tab === 'pos') {
      bpBody.appendChild(S.pos.length ? tbl(['종목', '방향', '수량', '평단', '현재가', '청산가', '증거금', '미실현 손익', '수익률', '배율', '마진', '펀딩비', '다음 정산', '예상 정산금'], S.pos.map(function (x) {
        var long = x.posSide === 'long' || (x.posSide === 'net' && +x.pos > 0), upl = +x.upl, c = upl >= 0 ? 'up' : 'dn';
        return { id: x.instId, cells: [{ t: x.instId }, { t: long ? '롱' : '숏', c: long ? 'up' : 'dn' }, { t: num(Math.abs(+x.pos)) }, { t: num(x.avgPx, 2) }, { t: num(x.markPx, 2) }, { t: +x.liqPx ? num(x.liqPx, 2) : '-' },
          { t: num(x.imr || x.margin, 2) }, { t: (upl >= 0 ? '+' : '') + upl.toFixed(2), c: c }, { t: x.uplRatio !== '' && x.uplRatio != null ? (x.uplRatio * 100).toFixed(2) + '%' : '-', c: c }, { t: x.lever ? x.lever + 'x' : '-' }, { t: x.mgnMode === 'isolated' ? '격리' : x.mgnMode === 'cross' ? '교차' : (x.mgnMode || '-') }].concat((function () { var f = fundTxt(x); if (f === '-') return [{ t: '-' }, { t: '-' }, { t: '-' }]; return [{ t: f.rate + ' (' + f.who + ')' }, { t: f.next }, { t: (f.pay >= 0 ? '+' : '') + f.pay.toFixed(3), c: f.pay >= 0 ? 'up' : 'dn' }]; })()) };
      }), open) : el('div', 'muted bpe', S.t ? '열려 있는 포지션이 없습니다.' : '불러오는 중...'));
    } else if (tab === 'ord') {
      bpBody.appendChild(S.ord.length ? tbl(['종목', '방향', '유형', '가격', '수량', '체결', '시간'], S.ord.map(function (o) {
        return { id: o.instId, cells: [{ t: o.instId }, { t: o.side === 'buy' ? '매수' : '매도', c: o.side === 'buy' ? 'up' : 'dn' }, { t: o.ordType === 'limit' ? '지정가' : o.ordType === 'market' ? '시장가' : o.ordType }, { t: num(o.px, 2) }, { t: num(o.sz) }, { t: num(o.accFillSz) }, { t: ts(o.cTime) }] };
      }), open) : el('div', 'muted bpe', '미체결 주문이 없습니다.'));
    } else {
      bpBody.appendChild(S.algo.length ? tbl(['종목', '방향', '익절가', '손절가', '발동가', '수량', '시간'], S.algo.map(function (o) {
        return { id: o.instId, cells: [{ t: o.instId }, { t: o.side === 'buy' ? '매수' : o.side === 'sell' ? '매도' : '-', c: o.side === 'buy' ? 'up' : 'dn' }, { t: +o.tpTriggerPx ? num(o.tpTriggerPx, 2) : '-' }, { t: +o.slTriggerPx ? num(o.slTriggerPx, 2) : '-' }, { t: +o.triggerPx ? num(o.triggerPx, 2) : '-' }, { t: o.sz === '-1' ? '전체' : num(o.sz) }, { t: ts(o.cTime) }] };
      }), open) : el('div', 'muted bpe', '익절·손절·조건 주문이 없습니다.'));
    }
    J.panels().forEach(function (p) { p.sizeOverlay && p.sizeOverlay(); });
  }
  J.side.register('okx', { label: '포지션', title: 'OKX 내 포지션 (읽기 전용)', icon: 'pos', order: 65,
    mount: function (c) { var sc = el('div', 'dscroll'); body = el('div', 'sec'); sc.appendChild(body); c.appendChild(sc); render(); }, onShow: function () { render(); if (connected()) load(); } });
  setTimeout(function () { mountBottom(); renderBottom(); start(); }, 1500);
})();
