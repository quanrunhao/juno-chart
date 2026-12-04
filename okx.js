/* OKX 내 포지션 (읽기 전용): 포지션·미체결 주문·손절/익절을 차트에 선으로 보여줌. 주문/매매 기능은 없음.
   API 키는 이 기기의 localStorage('juno.okx')에만 저장되며 백업에 들어가지 않음. 반드시 '읽기 전용' 키를 쓸 것. */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var CFG = J.store('juno.okx') || { key: '', secret: '', pass: '', demo: false, line: true };
  var BASE = 'https://www.okx.com';
  var S = { pos: [], ord: [], algo: [], eq: null, err: '', t: 0, busy: false };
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
      }).catch(function (e) {
        S.err = /Failed to fetch|NetworkError|Load failed/i.test(String(e.message)) ? 'OKX에 연결하지 못했어요. 인터넷 문제이거나, 브라우저에서 OKX로 직접 요청이 막혀 있을 수 있어요.' : e.message;
      }).then(function () { S.busy = false; J.Draw.ver++; render(); });
  }
  function start() { clearInterval(timer); if (connected()) { timer = setInterval(function () { if (!document.hidden) load(); }, 10000); load(); } }

  // ----- 차트 선 -----
  function drawLine(p, ctx, pl, price, color, text, dash) {
    var y = p.pToY(price); if (y == null || y < 0 || y > pl.h) return;
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.2; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pl.w, y); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = '11px sans-serif'; var w = ctx.measureText(text).width + 10, x = pl.w - w - 6;
    ctx.fillStyle = color; ctx.globalAlpha = 0.92; ctx.fillRect(x, y - 9, w, 18); ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 5, y); ctx.restore();
  }
  J.okxDraw = function (p, ctx, pl) {
    if (!CFG.line || !connected()) return;
    var s = p.cfg.s, up = '#26a69a', dn = '#ef5350';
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
    var rows = [['수량', Math.abs(+x.pos)], ['평단', x.avgPx], ['현재가', x.markPx], ['청산가', +x.liqPx ? x.liqPx : '-'], ['미실현 손익', (upl >= 0 ? '+' : '') + upl.toFixed(2) + (x.uplRatio ? ' (' + (x.uplRatio * 100).toFixed(1) + '%)' : '')]];
    rows.forEach(function (r) { var d = el('div', 'okr'), a = el('span'), v = el('span'); a.textContent = r[0]; v.textContent = r[1]; if (r[0].indexOf('손익') >= 0) v.className = upl >= 0 ? 'up' : 'dn'; d.appendChild(a); d.appendChild(v); c.appendChild(d); });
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
    sv.onclick = function () { save(); S.err = ''; start(); render(); };
    dc.onclick = function () { if (!confirm('저장된 API 키를 이 기기에서 삭제할까요?')) return; CFG.key = CFG.secret = CFG.pass = ''; save(); clearInterval(timer); S = { pos: [], ord: [], algo: [], eq: null, err: '', t: 0, busy: false }; J.Draw.ver++; render(); };
    row.appendChild(sv); if (connected()) row.appendChild(dc); set.appendChild(row); body.appendChild(set);
    if (!connected()) return;
    var top = el('div', 'frm'), lb2 = el('label'), c2 = el('input'); c2.type = 'checkbox'; c2.checked = !!CFG.line;
    c2.onchange = function () { CFG.line = c2.checked; save(); J.Draw.ver++; }; lb2.appendChild(c2); lb2.appendChild(document.createTextNode('차트에 선으로 표시'));
    var rb = el('button', 'sbtn', '새로고침'); rb.type = 'button'; rb.onclick = load; top.appendChild(lb2); top.appendChild(rb); body.appendChild(top);
    var st = el('div', 'muted'); st.textContent = S.err ? '' : (S.t ? '10초마다 자동 갱신 · ' + new Date(S.t).toLocaleTimeString('ko-KR') + (S.eq != null ? ' · 총 자산 ' + S.eq.toFixed(2) + ' USD' : '') : '불러오는 중...'); body.appendChild(st);
    if (S.err) { var er = el('div', 'okerr'); er.textContent = S.err; body.appendChild(er); }
    if (S.t && !S.pos.length) body.appendChild(el('div', 'muted', '열려 있는 포지션이 없습니다.'));
    S.pos.forEach(function (x) { body.appendChild(card(x)); });
    var n = S.ord.length + S.algo.length;
    if (n) { var h = el('h4'); h.textContent = '미체결·조건 주문 ' + n + '개'; body.appendChild(h); }
    S.ord.forEach(function (o) { var d = el('div', 'okr okline'); d.textContent = o.instId + ' · ' + (o.side === 'buy' ? '매수' : '매도') + ' ' + o.sz + ' @ ' + o.px; body.appendChild(d); });
    S.algo.forEach(function (o) { var d = el('div', 'okr okline'); d.textContent = o.instId + ' · ' + (o.tpTriggerPx ? '익절 ' + o.tpTriggerPx + ' ' : '') + (o.slTriggerPx ? '손절 ' + o.slTriggerPx : '') + (o.triggerPx && !o.tpTriggerPx && !o.slTriggerPx ? '조건 ' + o.triggerPx : ''); body.appendChild(d); });
  }
  J.side.register('okx', { label: '포지션', title: 'OKX 내 포지션 (읽기 전용)', icon: 'pos', order: 65,
    mount: function (c) { var sc = el('div', 'dscroll'); body = el('div', 'sec'); sc.appendChild(body); c.appendChild(sc); render(); }, onShow: function () { render(); if (connected()) load(); } });
  setTimeout(start, 1500);
})();
