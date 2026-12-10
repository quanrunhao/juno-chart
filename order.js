/* 주문 (OKX 모의투자 전용 · 알람 화면에서만 사용): 종목 고르기 → 메이커/테이커 · 레버리지 · 금액 → 롱/숏, 포지션 청산, 미체결 취소.
   지금은 '모의투자(가짜 돈)'로만 동작합니다 — 모든 요청에 x-simulated-trading 헤더를 붙여서 실전 계좌로는 주문이 나가지 않습니다.
   API 키는 이 기기의 localStorage('juno.otrade')에만 저장되며 백업·기기 동기화에 들어가지 않습니다. */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var CFG = J.store('juno.otrade') || {};
  var DEF = { key: '', secret: '', pass: '', lever: 10, mgn: 'cross', typ: 'taker', gap: 5, amt: 100, confirm: true, sort: 'turn', sel: 'BTC-USDT-SWAP' };
  Object.keys(DEF).forEach(function (k) { if (CFG[k] == null) CFG[k] = DEF[k]; });
  var BASE = 'https://www.okx.com', DEMO = true;      // 실전 전환은 모의투자로 확인한 뒤에 따로 만든다
  var S = { tick: {}, ins: {}, pos: [], ord: [], eq: null, avail: null, posMode: 'net_mode', err: '', msg: '', msgOk: true, busy: false, tAcct: 0, tTick: 0, q: '' };
  var vis = false, timer = null, root, listEl, tkEl, side = 'long';

  function save() { J.store('juno.otrade', CFG); }
  function connected() { return !!(CFG.key && CFG.secret && CFG.pass); }
  function b64(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function sign(msg) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(CFG.secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
      .then(function (k) { return crypto.subtle.sign('HMAC', k, enc.encode(msg)); }).then(b64);
  }
  function netErr(e) {
    return /Failed to fetch|NetworkError|Load failed/i.test(String(e && e.message)) ? 'OKX에 연결하지 못했어요. 인터넷 문제이거나, 브라우저에서 OKX로 직접 요청이 막혀 있을 수 있어요.' : String(e && e.message || e);
  }
  // 서명이 필요한 요청 (method: GET | POST)
  function api(method, path, body) {
    var ts = new Date().toISOString(), bs = body ? JSON.stringify(body) : '';
    return sign(ts + method + path + bs).then(function (sg) {
      var h = { 'OK-ACCESS-KEY': CFG.key, 'OK-ACCESS-SIGN': sg, 'OK-ACCESS-TIMESTAMP': ts, 'OK-ACCESS-PASSPHRASE': CFG.pass };
      if (DEMO) h['x-simulated-trading'] = '1';
      if (method === 'POST') h['Content-Type'] = 'application/json';
      return fetch(BASE + path, { method: method, headers: h, body: method === 'POST' ? bs : undefined });
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j.code !== '0') {
        var d0 = j.data && j.data[0], why = d0 && d0.sMsg ? d0.sMsg + (d0.sCode ? ' (' + d0.sCode + ')' : '') : '';
        throw new Error('OKX 응답: ' + (why || j.msg || j.code) + ' (' + j.code + ')');
      }
      var d = j.data || [], f = d[0];
      if (f && f.sCode && f.sCode !== '0') throw new Error('OKX 응답: ' + (f.sMsg || f.sCode) + ' (' + f.sCode + ')');
      return d;
    });
  }
  function pub(path) { return fetch(BASE + path).then(function (r) { return r.json(); }).then(function (j) { if (j.code !== '0') throw new Error(j.msg || j.code); return j.data || []; }); }

  // ---------- 데이터 ----------
  function loadTickers() {
    S.tTick = Date.now();
    return pub('/api/v5/market/tickers?instType=SWAP').then(function (rows) {
      var m = {};
      rows.forEach(function (x) {
        if (!/-USDT-SWAP$/.test(x.instId)) return;
        var last = +x.last, o = +x.open24h;
        m[x.instId] = { id: x.instId, last: last, bid: +x.bidPx, ask: +x.askPx, pct: o ? (last - o) / o * 100 : 0, turn: (+x.volCcy24h || 0) * last };
      });
      S.tick = m; S.err = '';
    }).catch(function (e) { S.err = netErr(e); });
  }
  function loadIns(id) {
    if (S.ins[id]) return Promise.resolve(S.ins[id]);
    return pub('/api/v5/public/instruments?instType=SWAP&instId=' + encodeURIComponent(id)).then(function (r) {
      var x = r[0]; if (!x) throw new Error('종목 정보를 찾을 수 없어요');
      return (S.ins[id] = { ctVal: +x.ctVal, lotSz: x.lotSz, minSz: +x.minSz, tickSz: x.tickSz, lever: +x.lever || 100 });
    });
  }
  function loadAcct() {
    if (!connected() || S.busy) return Promise.resolve(); S.busy = true;
    return Promise.all([api('GET', '/api/v5/account/positions'), api('GET', '/api/v5/trade/orders-pending'), api('GET', '/api/v5/account/balance'), api('GET', '/api/v5/account/config')])
      .then(function (r) {
        S.pos = r[0].filter(function (p) { return +p.pos !== 0; }); S.ord = r[1];
        var b = r[2][0]; S.eq = b ? +b.totalEq : null;
        var u = b && (b.details || []).filter(function (d) { return d.ccy === 'USDT'; })[0]; S.avail = u ? +(u.availEq || u.availBal) : null;
        if (r[3][0] && r[3][0].posMode) S.posMode = r[3][0].posMode;
        S.err = ''; S.tAcct = Date.now();
      }).catch(function (e) { S.err = netErr(e); }).then(function () { S.busy = false; });
  }
  function tick() {
    Promise.all([loadTickers(), loadAcct()]).then(function () { paint(); });
  }

  // ---------- 주문 ----------
  function dec(s) { var i = String(s).indexOf('.'); return i < 0 ? 0 : String(s).length - i - 1; }
  function netPx(id, long, last) {      // 그물망: 롱은 현재가보다 gap% 낮게, 숏은 gap% 높게 (호가 단위에 맞춤)
    var ins = S.ins[id], g = (+CFG.gap > 0 ? +CFG.gap : 5) / 100, px = last * (long ? 1 - g : 1 + g);
    if (ins && +ins.tickSz) { var tk = +ins.tickSz; px = Math.round(px / tk) * tk; return +px.toFixed(dec(ins.tickSz)); }
    return px;
  }
  function calc(id, px) {      // 증거금 × 레버리지 → 계약 수
    var ins = S.ins[id]; if (!ins || !px) return null;
    var notional = CFG.amt * CFG.lever, raw = notional / (ins.ctVal * px), lot = +ins.lotSz || 1;
    var sz = Math.floor(raw / lot + 1e-9) * lot;
    return { notional: notional, sz: sz.toFixed(dec(ins.lotSz)), coin: sz * ins.ctVal, ok: sz >= ins.minSz && sz > 0, min: ins.minSz };
  }
  function say(t, ok) { S.msg = t; S.msgOk = ok !== false; paint(); }
  function place(dir) {
    var id = CFG.sel, t = S.tick[id]; if (!connected()) return say('먼저 API 키를 연결하세요', false);
    if (!t) return say('종목 시세를 아직 못 불러왔어요', false);
    var net = CFG.typ === 'net', maker = CFG.typ === 'maker' || net, px = net ? 0 : maker ? +CFG.px : t.last;
    if (maker && !net && !(px > 0)) return say('메이커(지정가)는 가격을 넣어야 해요', false);
    if (!(CFG.amt > 0) || !(CFG.lever >= 1)) return say('금액과 레버리지를 확인하세요', false);
    loadIns(id).then(function (ins) {
      if (net) px = netPx(id, dir === 'long', t.last);
      var c = calc(id, px); if (!c || !c.ok) throw new Error('금액이 너무 작아요 (최소 ' + ins.minSz + '계약, 지금 ' + (c ? c.sz : 0) + ')');
      var lev = Math.min(CFG.lever, ins.lever), long = dir === 'long';
      var txt = '[모의투자] ' + id.replace('-SWAP', '') + ' ' + (long ? '롱' : '숏') + ' ' + lev + 'x · ' + (net ? '그물망 ' + CFG.gap + '% ' + (long ? '아래' : '위') + ' ' + px + ' (현재가 ' + t.last + ')' : maker ? '메이커 ' + px : '테이커(시장가)') + '\n증거금 ' + CFG.amt + ' USDT → 약 ' + c.notional.toFixed(0) + ' USDT어치 (' + c.sz + '계약)';
      if (CFG.confirm && !confirm(txt + '\n\n주문할까요?')) return;
      var ls = S.posMode === 'long_short_mode', lv = { instId: id, lever: String(lev), mgnMode: CFG.mgn };
      if (ls && CFG.mgn === 'isolated') lv.posSide = long ? 'long' : 'short';
      var od = { instId: id, tdMode: CFG.mgn, side: long ? 'buy' : 'sell', ordType: maker ? 'post_only' : 'market', sz: c.sz };
      if (maker) od.px = String(px); if (ls) od.posSide = long ? 'long' : 'short';
      return api('POST', '/api/v5/account/set-leverage', lv).then(function () { return api('POST', '/api/v5/trade/order', od); }).then(function (r) {
        say('✅ 주문 접수 (' + (long ? '롱' : '숏') + ' ' + c.sz + '계약' + (r[0] && r[0].ordId ? ' · 주문번호 ' + r[0].ordId : '') + ')');
        return loadAcct().then(paint);
      });
    }).catch(function (e) { say('❌ ' + netErr(e), false); });
  }
  function closePos(p) {
    if (CFG.confirm && !confirm('[모의투자] ' + p.instId.replace('-SWAP', '') + ' 포지션을 시장가로 전부 청산할까요?')) return;
    api('POST', '/api/v5/trade/close-position', { instId: p.instId, mgnMode: p.mgnMode, posSide: p.posSide || 'net' })
      .then(function () { say('✅ 청산 요청 완료'); return loadAcct().then(paint); }).catch(function (e) { say('❌ ' + netErr(e), false); });
  }
  function cancelOrd(o) {
    api('POST', '/api/v5/trade/cancel-order', { instId: o.instId, ordId: o.ordId })
      .then(function () { say('✅ 주문 취소'); return loadAcct().then(paint); }).catch(function (e) { say('❌ ' + netErr(e), false); });
  }

  // ---------- 화면 ----------
  function fp(v) { v = +v; if (!isFinite(v)) return '-'; var a = Math.abs(v), d = a >= 1000 ? 1 : a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 5 : 7; return v.toLocaleString('en-US', { maximumFractionDigits: d }); }
  function ft(v) { return v >= 1e8 ? (v / 1e8).toFixed(1) + '억' : v >= 1e4 ? Math.round(v / 1e4) + '만' : Math.round(v) + ''; }
  function nm(id) { return id.replace('-USDT-SWAP', ''); }
  function selTicker() { return S.tick[CFG.sel]; }

  function paintList() {
    var q = S.q.toLowerCase(), rows = Object.keys(S.tick).map(function (k) { return S.tick[k]; }).filter(function (t) { return !q || nm(t.id).toLowerCase().indexOf(q) >= 0; });
    rows.sort(function (a, b) { return CFG.sort === 'pct' ? b.pct - a.pct : CFG.sort === 'pctd' ? a.pct - b.pct : CFG.sort === 'name' ? (nm(a.id) < nm(b.id) ? -1 : 1) : b.turn - a.turn; });
    var top = listEl.scrollTop; listEl.innerHTML = '';
    if (!rows.length) { listEl.appendChild(el('div', 'od-m', S.err || 'OKX 시세를 불러오는 중…')); return; }
    rows.slice(0, 100).forEach(function (t) {
      var r = el('div', 'od-row' + (t.id === CFG.sel ? ' on' : '')), c = t.pct >= 0 ? 'od-up' : 'od-dn';
      var a = el('b', '', nm(t.id)), p = el('span', 'p', fp(t.last)), pc = el('span', 'c ' + c, (t.pct >= 0 ? '+' : '') + t.pct.toFixed(2) + '%'), tn = el('span', 't', ft(t.turn));
      r.appendChild(a); r.appendChild(p); r.appendChild(pc); r.appendChild(tn);
      r.onclick = function () { CFG.sel = t.id; CFG.px = ''; save(); loadIns(t.id).then(paint, paint); paint(); };
      listEl.appendChild(r);
    });
    listEl.scrollTop = top;
  }

  function paintTicket() {
    var focus = document.activeElement && tkEl.contains(document.activeElement) && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    var keepSel = focus && document.activeElement.selectionStart != null ? document.activeElement.selectionStart : null;
    tkEl.innerHTML = '';
    var ban = el('div', 'od-ban', '🧪 모의투자 — 가짜 돈으로만 주문돼요 (실전 계좌는 건드리지 않아요)'); tkEl.appendChild(ban);

    var set = el('details', 'od-set'); set.open = !connected(); set.appendChild(el('summary', '', connected() ? 'API 설정 (모의투자 키)' : 'API 연결하기 (모의투자 키)'));
    set.appendChild(el('div', 'od-m', 'OKX에서 "모의투자 모드"로 바꾼 뒤 만든 API 키를 쓰세요 (실전 키와 달라요). 권한은 읽기+거래, 출금은 절대 주지 마세요. 키는 이 기기에만 저장돼요.'));
    [['key', 'API 키'], ['secret', '시크릿 키'], ['pass', '패스프레이즈']].forEach(function (f) {
      var i = el('input', 'od-in'); i.type = f[0] === 'key' ? 'text' : 'password'; i.placeholder = f[1]; i.value = CFG[f[0]] || ''; i.autocomplete = 'new-password'; i.spellcheck = false;
      i.oninput = function () { CFG[f[0]] = i.value.trim(); }; set.appendChild(i);
    });
    var sv = el('button', 'od-b', '저장하고 연결'), dc = el('button', 'od-b gray', '연결 끊기 (키 삭제)'); sv.type = dc.type = 'button';
    sv.onclick = function () { save(); S.err = ''; say('저장했어요. 불러오는 중…'); loadAcct().then(paint); };
    dc.onclick = function () { if (!confirm('저장된 API 키를 이 기기에서 삭제할까요?')) return; CFG.key = CFG.secret = CFG.pass = ''; save(); S.pos = []; S.ord = []; S.eq = null; paint(); };
    var br = el('div', 'od-r'); br.appendChild(sv); if (connected()) br.appendChild(dc); set.appendChild(br); tkEl.appendChild(set);

    var t = selTicker(), ins = S.ins[CFG.sel];
    var hd = el('div', 'od-hd'); hd.appendChild(el('b', '', nm(CFG.sel) + ' 무기한')); hd.appendChild(el('span', 'od-px', t ? fp(t.last) : '-'));
    if (t) hd.appendChild(el('span', 'od-sub ' + (t.pct >= 0 ? 'od-up' : 'od-dn'), (t.pct >= 0 ? '+' : '') + t.pct.toFixed(2) + '%')); tkEl.appendChild(hd);
    if (S.eq != null) tkEl.appendChild(el('div', 'od-m', '모의 총자산 ' + S.eq.toFixed(2) + ' USDT' + (S.avail != null ? ' · 사용 가능 ' + S.avail.toFixed(2) : '') + ' · ' + (S.posMode === 'long_short_mode' ? '롱숏 모드' : '단방향(net) 모드')));

    function seg(opts, val, fn) { var d = el('div', 'od-seg'); opts.forEach(function (o) { var b = el('button', val === o[0] ? 'on' : '', o[1]); b.type = 'button'; b.onclick = function () { fn(o[0]); }; d.appendChild(b); }); return d; }
    tkEl.appendChild(el('div', 'od-l', '주문 방식'));
    tkEl.appendChild(seg([['taker', '테이커 (시장가 · 바로 체결)'], ['maker', '메이커 (지정가 · 호가에 걸기)'], ['net', '그물망 체결']], CFG.typ, function (v) { CFG.typ = v; save(); paint(); }));
    if (CFG.typ === 'maker') {
      var pr = el('div', 'od-r'), pi = el('input', 'od-in'); pi.type = 'number'; pi.step = 'any'; pi.placeholder = '지정가'; pi.value = CFG.px || ''; pi.dataset.k = 'px'; pi.oninput = function () { CFG.px = pi.value; save(); preview(); };
      var f1 = el('button', 'od-b gray', '매수1호가'), f2 = el('button', 'od-b gray', '매도1호가'); f1.type = f2.type = 'button';
      f1.onclick = function () { var x = selTicker(); if (x) { CFG.px = String(x.bid); save(); paint(); } }; f2.onclick = function () { var x = selTicker(); if (x) { CFG.px = String(x.ask); save(); paint(); } };
      pr.appendChild(pi); pr.appendChild(f1); pr.appendChild(f2); tkEl.appendChild(pr);
      tkEl.appendChild(el('div', 'od-m', '호가에 걸어 두는 주문이에요(Post-only). 바로 체결될 가격이면 거절돼요 — 수수료가 더 싸요.'));
    }
    if (CFG.typ === 'net') {
      var gr = el('div', 'od-r'), gi = el('input', 'od-in sm'); gi.type = 'number'; gi.min = 0.1; gi.step = 'any'; gi.value = CFG.gap; gi.dataset.k = 'gap';
      gi.oninput = function () { if (+gi.value > 0) { CFG.gap = +gi.value; save(); preview(); } };
      gr.appendChild(el('span', 'od-sub', '현재가에서 얼마나 멀리')); gr.appendChild(gi); gr.appendChild(el('span', 'od-sub', '%')); tkEl.appendChild(gr);
      tkEl.appendChild(el('div', 'od-m', '아래 롱을 누르면 현재가보다 ' + CFG.gap + '% 낮은 가격에, 숏을 누르면 ' + CFG.gap + '% 높은 가격에 메이커 주문이 걸려요. 일부러 호가를 잡지 않아도 돼요. 나중에 OKX 차트에서 가격을 옮겨 조정하세요.'));
    }
    tkEl.appendChild(el('div', 'od-l', '레버리지 ' + CFG.lever + 'x' + (ins ? ' (최대 ' + ins.lever + 'x)' : '')));
    var lr = el('div', 'od-r'), li = el('input', 'od-in sm'); li.type = 'number'; li.min = 1; li.max = ins ? ins.lever : 125; li.value = CFG.lever; li.dataset.k = 'lev';
    li.oninput = function () { var v = Math.round(+li.value); if (v >= 1) { CFG.lever = Math.min(v, ins ? ins.lever : 125); save(); preview(); } };
    lr.appendChild(li); [2, 3, 5, 10, 20, 50].forEach(function (v) { var b = el('button', 'od-b gray', v + 'x'); b.type = 'button'; b.onclick = function () { CFG.lever = ins ? Math.min(v, ins.lever) : v; save(); paint(); }; lr.appendChild(b); });
    var mg = seg([['cross', '교차'], ['isolated', '격리']], CFG.mgn, function (v) { CFG.mgn = v; save(); paint(); }); mg.style.marginLeft = '6px'; lr.appendChild(mg); tkEl.appendChild(lr);

    tkEl.appendChild(el('div', 'od-l', '주문 금액 (내 돈 = 증거금, USDT)'));
    var ar = el('div', 'od-r'), ai = el('input', 'od-in sm'); ai.type = 'number'; ai.min = 0; ai.step = 'any'; ai.value = CFG.amt; ai.dataset.k = 'amt'; ai.oninput = function () { CFG.amt = +ai.value; save(); preview(); };
    ar.appendChild(ai); [10, 25, 50, 100].forEach(function (pc) { var b = el('button', 'od-b gray', pc + '%'); b.type = 'button'; b.title = '사용 가능 금액의 ' + pc + '%'; b.onclick = function () { if (S.avail == null) return say('연결 후 쓸 수 있어요', false); CFG.amt = Math.floor(S.avail * pc) / 100; save(); paint(); }; ar.appendChild(b); });
    tkEl.appendChild(ar);
    var pv = el('div', 'od-pv'); pv.id = 'od-pv'; tkEl.appendChild(pv);
    var cf = el('label', 'od-ck'), cc = el('input'); cc.type = 'checkbox'; cc.checked = !!CFG.confirm; cc.onchange = function () { CFG.confirm = cc.checked; save(); }; cf.appendChild(cc); cf.appendChild(document.createTextNode(' 주문 전 확인창 띄우기')); tkEl.appendChild(cf);
    var go = el('div', 'od-go'), lg = el('button', 'od-long', '롱 (매수)'), sh = el('button', 'od-short', '숏 (매도)'); lg.type = sh.type = 'button';
    lg.onclick = function () { place('long'); }; sh.onclick = function () { place('short'); }; go.appendChild(lg); go.appendChild(sh); tkEl.appendChild(go);
    if (S.msg) tkEl.appendChild(el('div', 'od-msg ' + (S.msgOk ? 'ok' : 'bad'), S.msg));
    if (S.err && connected()) tkEl.appendChild(el('div', 'od-msg bad', '⚠ ' + S.err));

    if (connected()) {
      tkEl.appendChild(el('h4', 'od-h', '내 포지션 (' + S.pos.length + ')'));
      if (!S.pos.length) tkEl.appendChild(el('div', 'od-m', S.tAcct ? '열려 있는 포지션이 없어요.' : '불러오는 중…'));
      S.pos.forEach(function (p) {
        var long = p.posSide === 'long' || (p.posSide === 'net' && +p.pos > 0), upl = +p.upl, d = el('div', 'od-pos');
        var l1 = el('div', ''); l1.appendChild(el('b', '', nm(p.instId))); l1.appendChild(el('span', 'od-tag ' + (long ? 'od-up' : 'od-dn'), (long ? '롱 ' : '숏 ') + (p.lever || '') + 'x'));
        l1.appendChild(el('span', 'od-sub', ' ' + Math.abs(+p.pos) + '계약 · 평단 ' + fp(p.avgPx) + (+p.liqPx ? ' · 청산 ' + fp(p.liqPx) : '')));
        var l2 = el('div', ''); l2.appendChild(el('span', upl >= 0 ? 'od-up' : 'od-dn', (upl >= 0 ? '+' : '') + upl.toFixed(2) + ' USDT' + (p.uplRatio !== '' && p.uplRatio != null ? ' (' + (p.uplRatio * 100).toFixed(1) + '%)' : '')));
        var cb = el('button', 'od-b gray', '시장가 청산'); cb.type = 'button'; cb.onclick = function () { closePos(p); }; l2.appendChild(cb); d.appendChild(l1); d.appendChild(l2); tkEl.appendChild(d);
      });
      tkEl.appendChild(el('h4', 'od-h', '미체결 주문 (' + S.ord.length + ')'));
      S.ord.forEach(function (o) {
        var d = el('div', 'od-pos'), l = el('div', ''); l.appendChild(el('b', '', nm(o.instId))); l.appendChild(el('span', 'od-sub', ' ' + (o.side === 'buy' ? '매수' : '매도') + ' ' + o.sz + '계약 @ ' + o.px + ' · ' + (o.ordType === 'post_only' ? '메이커' : o.ordType)));
        var cb = el('button', 'od-b gray', '취소'); cb.type = 'button'; cb.onclick = function () { cancelOrd(o); }; l.appendChild(cb); d.appendChild(l); tkEl.appendChild(d);
      });
    }
    preview();
    if (focus) { var n = tkEl.querySelector('[data-k="' + focus + '"]'); if (n) { n.focus(); try { if (keepSel != null) n.setSelectionRange(keepSel, keepSel); } catch (e) {} } }
  }
  function preview() {
    var pv = document.getElementById('od-pv'); if (!pv) return;
    var t = selTicker(), maker = CFG.typ === 'maker', px = maker ? +CFG.px : (t && t.last), c;
    if (!S.ins[CFG.sel]) { pv.textContent = '종목 정보를 불러오는 중…'; return; }
    if (CFG.typ === 'net') {
      if (!t) { pv.textContent = '시세를 기다리는 중…'; return; }
      var pl = netPx(CFG.sel, true, t.last), ps = netPx(CFG.sel, false, t.last), cl = calc(CFG.sel, pl), cs = calc(CFG.sel, ps);
      pv.textContent = '롱 → ' + fp(pl) + '에 걸기 (' + cl.sz + '계약) · 숏 → ' + fp(ps) + '에 걸기 (' + cs.sz + '계약) · 약 ' + cl.notional.toFixed(0) + ' USDT어치' + (cl.ok && cs.ok ? '' : ' ⚠ 최소 ' + cl.min + '계약보다 작아요');
      return;
    }
    c = calc(CFG.sel, px);
    if (!c) { pv.textContent = maker ? '지정가를 넣으면 수량이 계산돼요' : '시세를 기다리는 중…'; return; }
    pv.textContent = '→ 약 ' + c.notional.toFixed(0) + ' USDT어치 · ' + c.sz + '계약 (' + (+c.coin.toFixed(6)) + ' ' + nm(CFG.sel) + ')' + (c.ok ? '' : ' ⚠ 최소 ' + c.min + '계약보다 작아요');
  }
  function paint() {
    if (!vis || !root) return;
    if (document.activeElement && document.activeElement.tagName === 'INPUT' && tkEl.contains(document.activeElement) && document.activeElement.dataset.k) { preview(); paintList(); return; }
    paintList(); paintTicket();
  }

  function build() {
    root = el('div'); root.id = 'orders';
    var left = el('div', 'od-left'), bar = el('div', 'od-bar'), q = el('input', 'od-in'); q.type = 'search'; q.placeholder = '종목 검색 (예: BTC)';
    q.oninput = function () { S.q = q.value.trim(); paintList(); };
    var so = el('select', 'od-in sm'); [['turn', '거래대금 순'], ['pct', '상승률 순'], ['pctd', '하락률 순'], ['name', '이름 순']].forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; so.appendChild(op); });
    so.value = CFG.sort; so.onchange = function () { CFG.sort = so.value; save(); paintList(); };
    bar.appendChild(q); bar.appendChild(so); left.appendChild(bar);
    var hdr = el('div', 'od-row hd'); ['종목(무기한)', '가격', '24h', '거래대금'].forEach(function (x) { hdr.appendChild(el('span', '', x)); }); left.appendChild(hdr);
    listEl = el('div', 'od-list'); left.appendChild(listEl);
    tkEl = el('div', 'od-right');
    root.appendChild(left); root.appendChild(tkEl);
    var ab = document.getElementById('alarmbar'); ab.parentNode.insertBefore(root, ab.nextSibling);
    var st = document.createElement('style');
    st.textContent = '#orders{display:none;flex:1;min-height:0;overflow:hidden}body.view-order #orders{display:-webkit-box;display:flex}body.view-order #main,body.view-order #insight,body.view-order #quotes{display:none!important}' +
      '.od-left{width:44%;min-width:0;display:flex;flex-direction:column;border-right:1px solid var(--line);min-height:0}.od-bar{display:flex;gap:6px;padding:8px 10px;border-bottom:1px solid var(--line);background:var(--panel)}' +
      '.od-list{flex:1;overflow:auto;-webkit-overflow-scrolling:touch}.od-right{flex:1;overflow:auto;padding:10px 14px;-webkit-overflow-scrolling:touch}' +
      '.od-in{font:inherit;padding:7px 10px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--fg);box-sizing:border-box}.od-bar .od-in:first-child{flex:1;min-width:0}.od-in.sm{width:84px}.od-bar .od-in.sm{width:120px}.od-right .od-in:not(.sm){width:100%;margin:3px 0}' +
      '.od-row{display:flex;align-items:center;padding:7px 10px;border-bottom:1px solid var(--line);cursor:pointer;font-size:13px}.od-row.on{background:var(--hover)}.od-row.hd{cursor:default;color:var(--muted);font-size:12px;background:var(--panel)}' +
      '.od-row>*{flex:1;text-align:right;font-variant-numeric:tabular-nums}.od-row>*:first-child{text-align:left;flex:1.2}.od-row.hd>*:first-child{flex:1.2}.od-up{color:var(--up)}.od-dn{color:var(--down)}' +
      '.od-ban{padding:7px 10px;border-radius:6px;background:#f0a02025;border:1px solid #f0a020;font-weight:700;font-size:13px;margin-bottom:8px}.od-m{color:var(--muted);font-size:12px;margin:4px 0}' +
      '.od-hd{display:flex;align-items:baseline;gap:10px;margin:10px 0 4px;font-size:16px}.od-px{font-size:26px;font-weight:700;font-variant-numeric:tabular-nums}.od-sub{color:var(--muted);font-size:12px}' +
      '.od-l{font-weight:700;font-size:13px;margin:12px 0 4px}.od-r{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.od-seg{display:inline-flex;border:1px solid var(--line);border-radius:6px;overflow:hidden}' +
      '.od-seg button{font:inherit;font-size:13px;padding:7px 12px;border:0;background:var(--bg);color:var(--fg);cursor:pointer}.od-seg button.on{background:var(--accent);color:#fff}' +
      '.od-b{font:inherit;font-size:13px;padding:6px 12px;border:1px solid var(--line);border-radius:6px;background:var(--accent);color:#fff;cursor:pointer}.od-b.gray{background:var(--bg);color:var(--fg)}' +
      '.od-pv{margin:8px 0;font-size:13px;font-weight:600}.od-ck{display:block;font-size:12px;color:var(--muted);margin:6px 0}.od-go{display:flex;gap:10px;margin-top:6px}' +
      '.od-long,.od-short{flex:1;padding:14px 0;border:0;border-radius:8px;color:#fff;font:inherit;font-size:16px;font-weight:700;cursor:pointer}.od-long{background:var(--up)}.od-short{background:var(--down)}' +
      '.od-msg{margin-top:10px;padding:8px 10px;border-radius:6px;font-size:13px;white-space:pre-wrap}.od-msg.ok{background:#26a69a22}.od-msg.bad{background:#ef535022}' +
      '.od-h{margin:18px 0 6px;font-size:14px}.od-pos{padding:8px 0;border-bottom:1px solid var(--line);font-size:13px}.od-pos>div{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:2px 0}.od-pos .od-b{margin-left:auto}.od-tag{font-weight:700;margin-left:6px}' +
      '.od-set{margin-bottom:6px;border:1px solid var(--line);border-radius:6px;padding:6px 10px}.od-set summary{cursor:pointer;font-weight:700;font-size:13px}' +
      '.od-bar>*{margin-right:6px}.od-bar>*:last-child{margin-right:0}.od-r>*{margin:3px 6px 3px 0}.od-go>*+*{margin-left:10px}.od-hd>*{margin-right:10px}.od-pos>div>*{margin-right:6px}.od-pos>div>.od-b{margin-right:0}' +
      '@media(max-width:900px){.od-left{width:40%;min-width:0}.od-right{padding:8px 10px}.od-bar{padding:6px}.od-bar .od-in.sm{width:92px;padding:6px 4px;font-size:12px}.od-row{padding:7px 6px;font-size:12px}.od-row>*{min-width:0}' +
      '.od-seg{flex-wrap:wrap}.od-seg button{font-size:12px;padding:6px 8px}.od-b{padding:6px 8px;font-size:12px}.od-px{font-size:22px}.od-in.sm{width:70px}.od-long,.od-short{font-size:15px;padding:13px 0}}';
    document.head.appendChild(st);
  }
  J.order = {
    visible: function (f) {
      vis = !!f; if (vis && !root) build();
      clearInterval(timer);
      if (vis) { paint(); loadIns(CFG.sel).then(paint, paint); tick(); timer = setInterval(function () { if (!document.hidden) tick(); }, 5000); }
    }
  };
  // 확인용(테스트): 계산 함수
  J.order._calc = calc;
})();
