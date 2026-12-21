/* 알림: 가격 / 이평선 돌파 알림. 페이지가 열려 있는 동안 브라우저에서 계산한다. */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, fmt = J.fmt;
  var A = J.store('juno.alerts') || [];                // 알림 목록
  var CFG = J.store('juno.alertcfg') || { sound: true, tgToken: '', tgChat: '' };
  var FRIEREN_URL = 'http://127.0.0.1:47631/alert';       // 내 PC의 프리렌 앱 (켜져 있을 때만 받음)
  var LOG = J.store('juno.alertlog') || [];
  var rt = {};                                         // id -> 실행 중인 상태
  var shown = false, unread = 0, listEl = null, logEl = null, toastBox = null, actx = null;

  function save() { J.store('juno.alerts', A); }
  function saveCfg() { J.store('juno.alertcfg', CFG); }
  function nid() { return 'a' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
  function tfLabel(v) { return J.tfInfo(v)[0]; }
  function lineName(a) {
    if (a.type !== 'custom') return J.MA_NAMES[a.kind] + ' ' + a.len;
    var s = J.Custom && J.Custom.get(a.key), m = s && J.Custom.meta(a.key);
    return (s ? s.name : '(삭제된 지표)') + (m && m.plots.length > 1 && m.plots[a.line] ? ' · ' + m.plots[a.line].name : '');
  }
  function lineArr(a, r) {
    if (a.type === 'custom') {
      var L = J.Custom && J.Custom.calc(a.key, { o: r.o, h: r.h, l: r.l, c: r.c, v: r.v, t: r.t, tf: a.tf });
      return L ? (L[a.line] || L[0]) : r.c.map(function () { return null; });
    }
    return J.MA_FN[a.kind](r.c, a.len);
  }
  function condLabel(c) { return c === 'up' ? '위로 돌파' : c === 'down' ? '아래로 돌파' : '터치'; }
  function describe(a) {
    var b = J.baseOf(a.sym);
    if (a.type === 'price') return b + ' 가격이 ' + fmt(a.value, 4).replace(/\.?0+$/, '') + ' ' + condLabel(a.dir);
    if (a.type === 'custom') return b + ' ' + tfLabel(a.tf) + '봉 ' + lineName(a) + ' ' + condLabel(a.dir) + (a.closeOnly ? ' (봉 마감 때)' : '');
    return b + ' ' + tfLabel(a.tf) + '봉 ' + J.MA_NAMES[a.kind] + ' ' + a.len + ' ' + condLabel(a.dir) + (a.closeOnly ? ' (봉 마감 때)' : '');
  }

  // ---------- 알림 보내기 ----------
  function beep() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      [0, 0.22].forEach(function (t) {
        var o = actx.createOscillator(), g = actx.createGain();
        o.frequency.value = t ? 988 : 784; o.connect(g); g.connect(actx.destination);
        g.gain.setValueAtTime(0.0001, actx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.25, actx.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + t + 0.2);
        o.start(actx.currentTime + t); o.stop(actx.currentTime + t + 0.22);
      });
    } catch (e) {}
  }
  // iOS 12(아이패드 미니2)는 pointer 이벤트가 없고, 소리·음성은 '직접 탭한 순간'에만 열린다 → 터치/클릭으로 잠금 해제
  var unlocked = false;
  function unlock() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      var b = actx.createBuffer(1, 1, 22050), src = actx.createBufferSource(); src.buffer = b; src.connect(actx.destination); src.start(0);
    } catch (e) {}
    try {
      if (window.speechSynthesis && window.SpeechSynthesisUtterance) { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'ko-KR'; speechSynthesis.speak(u); }
    } catch (e) {}
    unlocked = true;
  }
  J.audioUnlock = function (say) { unlock(); if (say) speak(say); return unlocked; };
  ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, function f() { if (unlocked) return; unlock(); document.removeEventListener(ev, f, true); }, true);
  });

  function toast(title, text) {
    if (!toastBox) { toastBox = el('div', 'toast'); document.body.appendChild(toastBox); }
    var d = el('div'); var b = el('b'); b.textContent = title; var t = document.createElement('span'); t.textContent = text;
    d.appendChild(b); d.appendChild(t); toastBox.appendChild(d);
    setTimeout(function () { d.remove(); }, 9000);
  }
  function telegram(text) {
    if (!CFG.tgToken || !CFG.tgChat) return Promise.resolve(false);
    return fetch('https://api.telegram.org/bot' + encodeURIComponent(CFG.tgToken) + '/sendMessage', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: CFG.tgChat, text: text })
    }).then(function (r) { return r.json(); }).then(function (j) { return !!j.ok; }).catch(function () { return false; });
  }
  // 프리렌 앱(내 PC)에게도 알린다. 앱이 꺼져 있으면 조용히 실패하고, 글만 보낸다(키·설정은 보내지 않음).
  function frieren(text) {
    if (CFG.frieren === false) return;
    try { fetch(FRIEREN_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: String(text).slice(0, 500) }).catch(function () {}); } catch (e) {}
  }
  function speak(text) {
    if (CFG.tts === false || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    try {
      var t = String(text).replace(/[\u{1F000}-\u{1FFFF}\u2600-\u27BF\uFE0F]/gu, '').replace(/https?:\/\/\S+/g, '').replace(/\s*\n\s*/g, '. ');
      var u = new SpeechSynthesisUtterance(t); u.lang = 'ko-KR'; u.rate = 1;
      var vs = speechSynthesis.getVoices().filter(function (v) { return /^ko/i.test(v.lang); }); if (vs.length) u.voice = vs[0];
      speechSynthesis.speak(u);
    } catch (e) {}
  }
  // 울린 기록 → 해당 종목·봉·선으로 이동
  function goTo(g) {
    try {
      if (window.__alarm && J.alarmChart) J.alarmChart();
      var p = J.active(); if (!p) return;
      if (g.sym) p.setSymbol(g.sym);
      if (g.tf) p.setTf(g.tf);
      if (g.did) {
        var d = (J.Draw.map[g.sym] || []).filter(function (x) { return x.id === g.did; })[0];
        if (d) {
          J.selectDraw(g.sym, g.did);
          var ts = d.pts.map(function (q) { return q.t; }), ps = d.pts.map(function (q) { return q.p; });
          setTimeout(function () {
            try {
              var sc = p.chart.timeScale(), lo = Math.min.apply(null, ts), hi = Math.max.apply(null, ts), iv = p.ivl() || 60;
              var last = p.data.length ? p.data[p.data.length - 1].time : hi;
              if (d.type === 'hline') sc.setVisibleRange({ from: last - iv * 120, to: last + iv * 10 });
              else sc.setVisibleRange({ from: Math.min(lo, last - iv * 40) - iv * 10, to: last + iv * 10 });
            } catch (e) {}
          }, 1500);
        } else toast('안내', '그 선은 이미 지워졌어요. 종목·봉만 이동했어요.');
      }
    } catch (e) {}
  }
  function pctSay(v, ref) {
    if (!isFinite(v) || !isFinite(ref) || !ref) return '';
    var p = (v - ref) / ref * 100, a = Math.abs(p).toFixed(2);
    return ', 선 대비 ' + (p >= 0 ? '플러스 ' : '마이너스 ') + a + ' 퍼센트';
  }
  J.pctSay = pctSay;
  function noPrice(t) { return String(t).replace(/\s*\([^)]*\)/g, '').replace(/ — .*$/, ''); }
  function fire(a, text, say) {
    var go = { sym: a.sym, tf: a.tf, aid: a.id };
    var now = Date.now(); a.last = now;
    LOG.unshift({ t: now, text: text, go: go }); LOG = LOG.slice(0, 30); J.store('juno.alertlog', LOG);
    if (a.once) a.on = false;
    save(); if (!a.on) stop(a.id);
    toast('🔔 알림', text);
    if (CFG.sound) beep();
    speak(say != null ? say : text);
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Juno Chart', { body: text }); } catch (e) {}
    telegram('Juno Chart\n' + text); frieren(text);
    if (!shown) { unread++; J.side.badge('alerts', unread); }
    render();
  }

  // 다른 기능(이변 감시 등)이 같은 알림(토스트·소리·브라우저 알림·텔레그램·기록)을 쓰도록 연다
  J.alertPush = function (text, title, say, go) {
    var now = Date.now(); LOG.unshift({ t: now, text: text, go: go || null }); LOG = LOG.slice(0, 30); J.store('juno.alertlog', LOG);
    toast(title || '🔔 알림', text); if (CFG.sound) beep(); speak(say != null ? say : text);
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Juno Chart', { body: text }); } catch (e) {}
    telegram('Juno Chart\n' + text); frieren(text);
    if (!shown) { unread++; J.side.badge('alerts', unread); }
    render();
  };

  // ---------- 감시 ----------
  function stop(id) { var r = rt[id]; if (r && r.un) r.un(); delete rt[id]; }
  function start(a) {
    stop(a.id); if (!a.on) return;
    var r = rt[a.id] = { prev: null, side: null, closedSide: null, key: null, un: null, gen: 0 };
    if (a.type === 'price') { J.T.watch(a.sym); return; }
    var gen = ++r.gen, url = J.REST + '/kline?category=linear&symbol=' + a.sym + '&interval=' + a.tf + '&limit=500';
    J.Api.get(url).then(function (j) {
      if (rt[a.id] !== r || j.retCode !== 0) return;
      var rows = j.result.list.slice().reverse();
      r.t = rows.map(function (x) { return Math.floor(+x[0] / 1000); }); r.o = rows.map(function (x) { return +x[1]; });
      r.v = rows.map(function (x) { return +x[5]; }); r.h = rows.map(function (x) { return +x[2]; }); r.l = rows.map(function (x) { return +x[3]; }); r.c = rows.map(function (x) { return +x[4]; });
      r.forming = true;
      var ma = lineArr(a, r), n = r.c.length - 1;
      if (ma[n] != null) r.side = r.c[n] > ma[n] ? 1 : -1;
      if (n >= 1 && ma[n - 1] != null) r.closedSide = r.c[n - 1] > ma[n - 1] ? 1 : -1;
      r.ready = true;
      r.un = J.Feed.sub('kline.' + a.tf + '.' + a.sym, function (m) { onKline(a, r, m); });
    }).catch(function () { setTimeout(function () { if (rt[a.id] === r) start(a); }, 15000); });
  }
  function onKline(a, r, m) {
    if (!r.ready || rt[a.id] !== r) return;
    var closedNow = false;
    m.data.forEach(function (k) {
      var t = Math.floor(k.start / 1000), n = r.t.length - 1;
      if (t === r.t[n]) { r.o[n] = +k.open; r.h[n] = +k.high; r.l[n] = +k.low; r.c[n] = +k.close; r.v[n] = +k.volume; }
      else if (t > r.t[n]) { r.t.push(t); r.o.push(+k.open); r.h.push(+k.high); r.l.push(+k.low); r.c.push(+k.close); r.v.push(+k.volume); if (r.t.length > 600) { ['t', 'o', 'h', 'l', 'c', 'v'].forEach(function (x) { r[x].shift(); }); } }
      else return;
      if (k.confirm) closedNow = true;
    });
    var ma = lineArr(a, r), n = r.c.length - 1; if (ma[n] == null) return;
    var price = r.c[n], msgTail = ' (' + (a.type === 'custom' ? '지표선 ' : '이평선 ') + J.fmtPrice(a.sym, ma[n]) + ', 현재 ' + J.fmtPrice(a.sym, price) + ')';
    var base = J.baseOf(a.sym) + ' ' + tfLabel(a.tf) + '봉 종가가 ' + lineName(a) + ' ';
    var gap = a.once ? 0 : 60000;
    if (a.dir === 'touch') {
      if (a.closeOnly && !closedNow) return;
      if (r.key === r.t[n]) return;
      if (r.l[n] <= ma[n] && ma[n] <= r.h[n] && Date.now() - (a.last || 0) > gap) { r.key = r.t[n]; fire(a, J.baseOf(a.sym) + ' ' + tfLabel(a.tf) + '봉이 ' + lineName(a) + '에 닿음' + msgTail, noPrice(J.baseOf(a.sym) + ' ' + tfLabel(a.tf) + '봉이 ' + lineName(a) + '에 닿음') + pctSay(price, ma[n])); }
      return;
    }
    var side = price > ma[n] ? 1 : -1;
    if (a.closeOnly) {
      if (!closedNow) return;
      var prev = r.closedSide; r.closedSide = side;
      if (prev != null && prev !== side && ((a.dir === 'up' && side > 0) || (a.dir === 'down' && side < 0))) fire(a, base + condLabel(a.dir) + msgTail, noPrice(base + condLabel(a.dir)) + pctSay(price, ma[n]));
    } else {
      var p = r.side; r.side = side;
      if (p != null && p !== side && ((a.dir === 'up' && side > 0) || (a.dir === 'down' && side < 0)) && Date.now() - (a.last || 0) > gap) fire(a, base + condLabel(a.dir) + msgTail, noPrice(base + condLabel(a.dir)) + pctSay(price, ma[n]));
    }
  }
  function onTicker() {
    A.forEach(function (a) {
      if (!a.on || a.type !== 'price') return;
      var r = rt[a.id], m = J.T.map[a.sym]; if (!r || !m || !isFinite(m.last)) return;
      var cur = m.last, p = r.prev; r.prev = cur;
      if (p == null) return;
      var hit = a.dir === 'up' ? (p < a.value && cur >= a.value) : (p > a.value && cur <= a.value);
      if (hit) fire(a, J.baseOf(a.sym) + ' 가격이 ' + J.fmtPrice(a.sym, a.value) + ' ' + condLabel(a.dir) + ' (현재 ' + J.fmtPrice(a.sym, cur) + ')', J.baseOf(a.sym) + ' 가격 알림' + pctSay(cur, a.value));
    });
  }
  J.T.on(onTicker);
  A.forEach(start);

  // ---------- 화면 ----------
  function ago(t) { var s = Math.round((Date.now() - t) / 1000); return s < 60 ? s + '초 전' : s < 3600 ? Math.round(s / 60) + '분 전' : s < 86400 ? Math.round(s / 3600) + '시간 전' : Math.round(s / 86400) + '일 전'; }
  function render() {
    if (!listEl) return;
    listEl.innerHTML = '';
    if (!A.length) listEl.appendChild(el('div', 'muted', '아직 알림이 없습니다. 위에서 만들어 보세요.'));
    A.forEach(function (a) {
      var row = el('div', 'ai' + (a.on ? '' : ' off')), cb = el('input'); cb.type = 'checkbox'; cb.checked = a.on; cb.title = '켜기 / 끄기';
      cb.onchange = function () { a.on = cb.checked; save(); if (a.on) start(a); else stop(a.id); render(); };
      var tx = el('div', 'tx'), t1 = el('div'); t1.textContent = describe(a);
      var t2 = el('small'); t2.textContent = (a.once ? '한 번만' : '계속') + ' · ' + (a.on ? '감시 중' : '꺼짐') + (a.last ? ' · 마지막 ' + ago(a.last) : '');
      tx.appendChild(t1); tx.appendChild(t2);
      var del = el('button', 'sbtn', '✕'); del.type = 'button'; del.title = '삭제';
      del.onclick = function () { stop(a.id); A = A.filter(function (x) { return x !== a; }); save(); render(); };
      row.appendChild(cb); row.appendChild(tx); row.appendChild(del); listEl.appendChild(row);
    });
    logEl.innerHTML = '';
    if (!LOG.length) logEl.appendChild(el('div', '', '울린 기록이 여기에 쌓입니다.'));
    LOG.slice(0, 15).forEach(function (l) {
      var d = el('div'); d.textContent = ago(l.t) + ' · ' + l.text;
      if (l.go && l.go.sym && !window.__alarm) {      // 알람 화면에는 차트가 없어서 '보기'를 숨긴다
        var gb = el('button', 'sbtn', '보기'); gb.type = 'button'; gb.style.marginLeft = '6px'; gb.title = '이 알림을 만든 선·지표가 있는 차트로 이동';
        gb.onclick = function () { goTo(l.go); }; d.appendChild(gb);
      }
      logEl.appendChild(d);
    });
  }
  function lab(t, e) { var l = el('label', '', t + ' '); l.appendChild(e); return l; }
  function sel(opts, val) { var s = el('select', 'ssel'); opts.forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; s.appendChild(op); }); s.value = val; return s; }

  function mount(c) {
    var sc = el('div', 'dscroll'); c.appendChild(sc);

    var mk = el('div', 'sec'); mk.appendChild(el('h4', '', '새 알림 만들기'));
    var fS = el('div', 'frm'), sym = el('input', 'sinp'); sym.type = 'text'; sym.setAttribute('list', 'alertsyms'); sym.style.width = '150px';
    var dl = el('datalist'); dl.id = 'alertsyms';
    function fillSyms() { dl.innerHTML = ''; J.symbols().slice(0, 1500).forEach(function (s) { var o = document.createElement('option'); o.value = s; dl.appendChild(o); }); }
    fillSyms(); J.on('symbols', fillSyms);
    var cur = el('button', 'sbtn', '현재 차트 종목'); cur.type = 'button'; cur.onclick = function () { var a = J.active(); if (a) { sym.value = a.cfg.s; } };
    var a0 = J.active(); sym.value = a0 ? a0.cfg.s : 'BTCUSDT';
    fS.appendChild(lab('종목', sym)); fS.appendChild(cur); fS.appendChild(dl);
    var type = sel([['price', '가격'], ['ma', '이평선'], ['custom', '내 지표']], 'ma'); fS.appendChild(lab('종류', type));
    var fP = el('div', 'frm'), pdir = sel([['up', '위로 돌파'], ['down', '아래로 돌파']], 'up'), pval = el('input', 'sinp n'); pval.type = 'number'; pval.step = 'any'; pval.style.width = '110px';
    fP.appendChild(lab('조건', pdir)); fP.appendChild(lab('가격', pval));
    var fM = el('div', 'frm'), tf = sel(J.TFS.filter(function (t) { return t[1] !== 'Y' && t[1] !== '10s'; }).map(function (t) { return [t[1], t[0]]; }), '60'),
      kind = sel(Object.keys(J.MA_NAMES).map(function (k) { return [k, J.MA_NAMES[k]]; }), 'ema'), len = el('input', 'sinp n'),
      mdir = sel([['up', '종가가 위로 돌파'], ['down', '종가가 아래로 돌파'], ['touch', '캔들이 이평선에 닿음']], 'up'), cl = el('input');
    len.type = 'number'; len.value = 200; cl.type = 'checkbox';
    fM.appendChild(lab('시간봉', tf)); fM.appendChild(lab('종류', kind)); fM.appendChild(lab('기간', len)); fM.appendChild(lab('조건', mdir));
    var lcl = el('label', '', ''); lcl.appendChild(cl); lcl.appendChild(document.createTextNode(' 봉이 마감됐을 때만 확인'));
    fM.appendChild(lcl);
    var fC = el('div', 'frm'), cKey = sel([], ''), cLine = sel([], ''), cTf = sel(J.TFS.filter(function (t) { return t[1] !== 'Y' && t[1] !== '10s'; }).map(function (t) { return [t[1], t[0]]; }), '60'),
      cDir = sel([['up', '종가가 위로 돌파'], ['down', '종가가 아래로 돌파'], ['touch', '캔들이 지표선에 닿음']], 'up'), cCl = el('input');
    cCl.type = 'checkbox';
    function fillCustom() {
      var list = J.Custom ? J.Custom.specs() : [], old = cKey.value; cKey.innerHTML = '';
      list.forEach(function (s) { var o = el('option', '', s.name); o.value = s.key; cKey.appendChild(o); });
      if (old) cKey.value = old; fillLines();
    }
    function fillLines() {
      var m = cKey.value && J.Custom ? J.Custom.meta(cKey.value) : null; cLine.innerHTML = '';
      (m ? m.plots : []).forEach(function (p, i) { var o = el('option', '', p.name); o.value = i; cLine.appendChild(o); });
    }
    cKey.onchange = fillLines; fillCustom(); J.on('custom', fillCustom);
    var cNote = el('div', 'muted', '"내 지표"가 없으면 지표 탭에서 먼저 만들어 주세요. (지표 탭 → 인기 지표 추가 → 새 내 지표 만들기)');
    var lcc = el('label', '', ''); lcc.appendChild(cCl); lcc.appendChild(document.createTextNode(' 봉이 마감됐을 때만 확인'));
    fC.appendChild(lab('지표', cKey)); fC.appendChild(lab('선', cLine)); fC.appendChild(lab('시간봉', cTf)); fC.appendChild(lab('조건', cDir)); fC.appendChild(lcc); fC.appendChild(cNote);
    var fR = el('div', 'frm'), rep = sel([['once', '한 번만 울림'], ['repeat', '계속 울림 (1분 간격 이상)']], 'once'); fR.appendChild(lab('반복', rep));
    var add = el('button', 'sbtn pri', '알림 추가'); add.type = 'button'; var msg = el('div', 'muted', '');
    function toggleType() { fP.style.display = type.value === 'price' ? 'flex' : 'none'; fM.style.display = type.value === 'ma' ? 'flex' : 'none'; fC.style.display = type.value === 'custom' ? 'flex' : 'none'; }
    type.onchange = toggleType; toggleType();
    add.onclick = function () {
      var s = sym.value.trim().toUpperCase();
      if (!/USDT$/.test(s)) { msg.textContent = '종목 이름을 확인해 주세요. (예: BTCUSDT)'; return; }
      var a = { id: nid(), sym: s, type: type.value, on: true, once: rep.value === 'once' };
      if (a.type === 'price') {
        a.dir = pdir.value; a.value = +pval.value;
        if (!isFinite(a.value) || pval.value === '') { msg.textContent = '가격을 입력해 주세요.'; return; }
      } else if (a.type === 'custom') {
        if (!cKey.value) { msg.textContent = '먼저 지표 탭에서 내 지표를 만들어 주세요.'; return; }
        a.key = cKey.value; a.line = +cLine.value || 0; a.tf = cTf.value; a.dir = cDir.value; a.closeOnly = cCl.checked;
      } else {
        a.tf = tf.value; a.kind = kind.value; a.len = Math.max(1, Math.round(+len.value) || 1); a.dir = mdir.value; a.closeOnly = cl.checked;
      }
      A.push(a); save(); start(a); render(); msg.textContent = '추가했습니다.';
    };
    mk.appendChild(fS); mk.appendChild(fP); mk.appendChild(fM); mk.appendChild(fC); mk.appendChild(fR); mk.appendChild(add); mk.appendChild(msg);
    sc.appendChild(mk);

    var ls = el('div', 'sec'); ls.appendChild(el('h4', '', '내 알림')); listEl = el('div'); ls.appendChild(listEl); sc.appendChild(ls);
    if (J.touchList) J.touchList(sc);

    var nt = el('div', 'sec'); nt.appendChild(el('h4', '', '알림 받는 방법'));
    var sd = el('label', 'chk'), sdc = el('input'); sdc.type = 'checkbox'; sdc.checked = !!CFG.sound; sdc.onchange = function () { CFG.sound = sdc.checked; saveCfg(); };
    sd.appendChild(sdc); sd.appendChild(document.createTextNode('소리'));
    var tl = el('label', 'chk'), tlc = el('input'); tlc.type = 'checkbox'; tlc.checked = CFG.tts !== false; tlc.onchange = function () { CFG.tts = tlc.checked; saveCfg(); if (tlc.checked) speak('음성 알림을 켰어요'); };
    tl.appendChild(tlc); tl.appendChild(document.createTextNode('음성으로 읽어주기 (TTS)'));
    var fr = el('label', 'chk'), frc = el('input'); frc.type = 'checkbox'; frc.checked = CFG.frieren !== false; frc.onchange = function () { CFG.frieren = frc.checked; saveCfg(); };
    fr.appendChild(frc); fr.appendChild(document.createTextNode('프리렌에게도 알리기 (내 PC의 프리렌 앱이 켜져 있을 때)'));
    var bn = el('div', 'frm'), bb = el('button', 'sbtn', '브라우저 알림 허용'); bb.type = 'button';
    var bs = el('span', 'muted', 'Notification' in window ? (Notification.permission === 'granted' ? '허용됨' : Notification.permission === 'denied' ? '차단됨 (브라우저 설정에서 허용해야 합니다)' : '아직 허용 안 함') : '이 브라우저는 지원하지 않습니다');
    bb.onclick = function () { if (!('Notification' in window)) return; Notification.requestPermission().then(function (p) { bs.textContent = p === 'granted' ? '허용됨' : '허용되지 않았습니다'; }); };
    bn.appendChild(bb); bn.appendChild(bs);
    var tt = el('div', 'frm'), tbtn = el('button', 'sbtn', '테스트 알림 울리기'); tbtn.type = 'button';
    tbtn.title = '소리·화면 알림·텔레그램·프리렌까지 켜 둔 방법으로 모두 울립니다';
    tbtn.onclick = function () { J.alertPush('테스트 알림입니다. 알림이 잘 울리는지 확인하는 중이에요.', '🔔 테스트'); };
    tt.appendChild(tbtn); tt.appendChild(el('span', 'muted', '켜 둔 방법(소리·브라우저 알림·텔레그램·프리렌)으로 모두 울립니다.'));
    var tg = el('div', 'frm'), tok = el('input', 'sinp'), chat = el('input', 'sinp'), tb = el('button', 'sbtn', '테스트 전송'), ts = el('span', 'muted', '');
    tok.type = 'password'; tok.placeholder = '텔레그램 봇 토큰'; tok.value = CFG.tgToken || ''; chat.type = 'text'; chat.placeholder = '채팅 ID (숫자)'; chat.value = CFG.tgChat || '';
    tok.onchange = function () { CFG.tgToken = tok.value.trim(); saveCfg(); }; chat.onchange = function () { CFG.tgChat = chat.value.trim(); saveCfg(); };
    tb.type = 'button'; tb.onclick = function () {
      CFG.tgToken = tok.value.trim(); CFG.tgChat = chat.value.trim(); saveCfg(); ts.textContent = '보내는 중…';
      telegram('Juno Chart 테스트 알림입니다.').then(function (ok) { ts.textContent = ok ? '전송됐습니다. 텔레그램을 확인하세요.' : '전송하지 못했습니다. 토큰과 채팅 ID를 확인하세요.'; });
    };
    tg.appendChild(tok); tg.appendChild(chat); tg.appendChild(tb); tg.appendChild(ts);
    var note = el('div', 'muted', '텔레그램 토큰은 이 브라우저에만 저장되고, 서버나 저장소에는 올라가지 않습니다. 남과 공유하는 기기에서는 입력하지 마세요.');
    nt.appendChild(sd); nt.appendChild(tl); nt.appendChild(fr); nt.appendChild(bn); nt.appendChild(tt); nt.appendChild(tg); nt.appendChild(note); sc.appendChild(nt);

    if (J.touchUI) J.touchUI(sc);
    var lg = el('div', 'sec'); lg.appendChild(el('h4', '', '울린 기록')); logEl = el('div', 'lg'); lg.appendChild(logEl); sc.appendChild(lg);
    sc.appendChild(el('div', 'muted', '알림은 이 페이지가 열려 있는 동안만 작동합니다. 폰에서는 화면이 꺼지거나 다른 앱으로 가면 멈출 수 있습니다.'));
    render();
  }
  J.side.register('alerts', {
    label: '알림', title: '알림', icon: 'bell', order: 40, mount: mount,
    onShow: function () { shown = true; unread = 0; J.side.badge('alerts', 0); render(); },
    onHide: function () { shown = false; }
  });
  setInterval(function () { if (shown) render(); }, 30000);
})();
