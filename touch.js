/* 닿음신호: 내가 그은 선(수평선·추세선·연장선·채널)에 가격이 닿으면 알린다.
   켜는 곳: 선을 누르면 뜨는 편집창의 "🔔 닿음신호" 또는 선 설정창. 알림은 기존 알림(소리·화면·텔레그램·기록)과 같다.
   페이지가 열려 있는 동안 1분봉 실시간 값으로 확인한다. */
(function () {
  'use strict';
  var J = window.Juno, W = {}, ST = {};     // W[sym] = { un }, ST[id|k] = { side, last }
  var KINDS = ['hline', 'trend', 'ray', 'channel'];
  J.TOUCH_KINDS = KINDS;
  function valuesAt(d, t) {       // 선(들)이 시각 t에서 갖는 가격 (추세선·연장선은 쭉 이어진 직선으로 본다)
    var a = d.pts[0], b = d.pts[1], base;
    if (d.type === 'hline' || !b || b.t === a.t) base = a.p; else base = a.p + (b.p - a.p) * (t - a.t) / (b.t - a.t);
    if (d.type !== 'channel') return [base];
    var n = d.n || 2, off = d.off || 0, o = [];
    for (var k = -n; k <= n; k++) o.push(base + k * off);
    return o;
  }
  // 선 종류: 0 일반선 · 1 알림선(뚫림·닿음) · 2 민감 알림선(+ S/R flip·지지/저항)
  J.LV_NAMES = ['일반선', '알림선', '민감 알림선'];
  J.lvGet = function (d) { if (d.lv != null) return d.lv; return (d.ta || (d.an && d.an.on)) ? 1 : 0; };
  J.lvSet = function (d, v) {
    var now = Math.floor(Date.now() / 1000); d.lv = v; d.ta = v >= 1;
    if (['hline', 'trend', 'ray'].indexOf(d.type) >= 0) {
      var an = d.an = d.an || { on: false, tf: '15', n: 2 };
      if (v >= 1 && !an.on) { an.base = null; an.proc = null; an.cnt = 0; an.since = now; }
      an.on = v >= 1;
      var sr = d.sr = d.sr || {};
      if (v >= 2 && !sr.on) { sr.base = null; sr.proc = null; sr.cnt = 0; sr.fl = null; sr.pt = false; sr.since = now; }
      sr.on = v >= 2;
    }
  };
  function nm(d) { return (d.txt ? '"' + d.txt + '" ' : '') + ({ hline: '수평선', trend: '추세선', ray: '연장선', channel: '채널' }[d.type] || '선'); }
  function onBar(sym, k) {
    var t = Math.floor(k.start / 1000), hi = +k.high, lo = +k.low, cl = +k.close, now = Date.now();
    (J.Draw.map[sym] || []).forEach(function (d) {
      if (!d.ta || KINDS.indexOf(d.type) < 0 || !d.pts || !d.pts.length) return;
      valuesAt(d, t).forEach(function (v, i) {
        var key = d.id + '|' + i, st = ST[key] || (ST[key] = { side: null, last: 0 });
        var side = lo > v ? 1 : hi < v ? -1 : 0;           // 1 선 위 · -1 선 아래 · 0 닿는 중
        var prev = st.side; st.side = side;
        if (prev == null || side !== 0 && !(prev !== 0 && prev !== side)) return;
        if (prev === 0 && side === 0) return;
        if (now - st.last < 60000) return;
        st.last = now;
        var lbl = d.type === 'channel' ? (i === (d.n || 2) ? '기준선' : '채널선') : '';
        var how = side === 0 ? (prev === 1 ? '에 위에서 닿음 (지지 시험)' : '에 아래에서 닿음 (저항 시험)') : (prev === 1 ? '을(를) 아래로 뚫음' : '을(를) 위로 뚫음');
        var sayHow = side === 0 ? (prev === 1 ? '위에서 닿음, 지지 시험' : '아래에서 닿음, 저항 시험') : (prev === 1 ? '아래로 뚫음' : '위로 뚫음');
        var nmT = nm(d) + (lbl && lbl !== '기준선' ? '의 ' + lbl : '');
        J.alertPush(J.baseOf(sym) + ' 가격이 ' + nmT + how + ' (선 ' + J.fmtPrice(sym, v) + ', 현재 ' + J.fmtPrice(sym, cl) + ')', side === 0 ? (prev === 1 ? '\uD83D\uDD14 닿음 · 지지 시험' : '\uD83D\uDD14 닿음 · 저항 시험') : '\uD83D\uDD14 닿음신호', J.baseOf(sym) + ' ' + sayHow + (J.pctSay ? J.pctSay(cl, v) : ''), { sym: sym, did: d.id });
      });
    });
  }
  function sync() {
    var need = {};
    Object.keys(J.Draw.map).forEach(function (s) { J.Draw.map[s].forEach(function (d) { if (d.ta && KINDS.indexOf(d.type) >= 0) need[s] = 1; }); });
    Object.keys(need).forEach(function (s) {
      if (W[s]) return;
      W[s] = { un: J.Feed.sub('kline.1.' + s, function (m) { m.data.forEach(function (k) { onBar(s, k); }); }) };
    });
    Object.keys(W).forEach(function (s) { if (!need[s]) { if (W[s].un) W[s].un(); delete W[s]; } });
    // 꺼졌거나 지워진 선의 기록 정리
    var ids = {}; Object.keys(J.Draw.map).forEach(function (s) { J.Draw.map[s].forEach(function (d) { if (d.ta) ids[d.id] = 1; }); });
    Object.keys(ST).forEach(function (k) { if (!ids[k.split('|')[0]]) delete ST[k]; });
  }
  // ---------- 서버 감시: 닿음신호 선을 저장소(data/touchwatch.json)에 올리면, GitHub가 5분마다 확인해 텔레그램으로 알린다 ----------
  var GH = J.store('juno.gh') || { token: '', on: false }, ghSt = '', ghLast = '', ghTimer = null, ghEl = null;   // juno.gh = GitHub 토큰 (백업에 넣지 않음)
  var REPO = 'quanrunhao/juno-chart', PATH = 'data/touchwatch.json';
  function ghSave() { J.store('juno.gh', GH); }
  function ghShow(t) { ghSt = t; if (ghEl) ghEl.textContent = t; }
  function watchLines() {
    var out = [];
    Object.keys(J.Draw.map).forEach(function (sy) {
      J.Draw.map[sy].forEach(function (d) {
        if (d.ta && KINDS.indexOf(d.type) >= 0 && d.pts && d.pts.length) out.push({ id: d.id, sym: sy, type: d.type, pts: d.pts.slice(0, 2).map(function (q) { return { t: Math.round(q.t), p: q.p }; }), off: d.off || 0, n: d.n || 2 });
      });
    });
    return out;
  }
  function b64(str) { return btoa(unescape(encodeURIComponent(str))); }
  function ghPush(force) {
    if (!GH.on || !GH.token) return Promise.resolve();
    var lines = watchLines(), body = JSON.stringify({ lines: lines }), api = 'https://api.github.com/repos/' + REPO + '/contents/' + PATH;
    if (!force && body === ghLast) return Promise.resolve();
    var hd = { Authorization: 'Bearer ' + GH.token, Accept: 'application/vnd.github+json' };
    ghShow('올리는 중…');
    return fetch(api, { headers: hd }).then(function (r) { return r.status === 404 ? null : r.json(); }).then(function (cur) {
      var put = { message: '닿음신호 감시 목록 갱신', content: b64(JSON.stringify({ lines: lines, updated: new Date().toISOString() }, null, 1)) };
      if (cur && cur.sha) put.sha = cur.sha;
      return fetch(api, { method: 'PUT', headers: hd, body: JSON.stringify(put) });
    }).then(function (r) {
      if (r.ok) { ghLast = body; ghShow('올렸어요 (' + lines.length + '개 선) · ' + new Date().toLocaleTimeString('ko-KR')); }
      else ghShow(r.status === 401 || r.status === 403 || r.status === 404 ? '올리지 못했어요: 토큰이 없거나 권한이 부족해요 (' + r.status + ')' : '올리지 못했어요 (' + r.status + ')');
    }).catch(function () { ghShow('올리지 못했어요: 네트워크 오류'); });
  }
  function ghSoon() { clearTimeout(ghTimer); ghTimer = setTimeout(function () { ghPush(false); }, 4000); }
  J.ghTok = function (v) { if (v === undefined) return GH.token || ''; GH.token = String(v).trim(); ghSave(); };   // 백업 창과 토큰을 같이 씀
  // 알림 창에 넣을 설정 칸
  J.touchUI = function (box) {
    var sec = J.el('div', 'sec'); sec.appendChild(J.el('h4', '', '닿음신호 서버 감시 (탭을 닫아도 알림)'));
    sec.appendChild(J.el('div', 'muted', '켜면 닿음신호를 켠 선이 저장소에 올라가고, GitHub가 5분마다 확인해 텔레그램으로 알려요. 저장소가 공개라 올린 선 가격은 누구나 볼 수 있어요. 최대 5~10분 늦을 수 있어요.'));
    var on = J.el('label', 'chk'), oc = document.createElement('input'); oc.type = 'checkbox'; oc.checked = !!GH.on;
    oc.onchange = function () { GH.on = oc.checked; ghSave(); if (GH.on) ghPush(true); else ghShow('꺼짐'); };
    on.appendChild(oc); on.appendChild(document.createTextNode('서버 감시 켜기'));
    var f = J.el('div', 'frm'), tk = J.el('input', 'sinp'); tk.type = 'password'; tk.placeholder = 'GitHub 토큰 (이 저장소 Contents 쓰기 권한만)'; tk.value = GH.token || '';
    tk.onchange = function () { GH.token = tk.value.trim(); ghSave(); if (GH.on) ghPush(true); };
    var nb = J.el('button', 'sbtn', '지금 올리기'); nb.type = 'button'; nb.onclick = function () { GH.token = tk.value.trim(); ghSave(); GH.on = true; oc.checked = true; ghPush(true); };
    f.appendChild(tk); f.appendChild(nb);
    ghEl = J.el('div', 'muted', ghSt); 
    sec.appendChild(on); sec.appendChild(f); sec.appendChild(ghEl);
    sec.appendChild(J.el('div', 'muted', '토큰은 이 브라우저에만 저장되고 백업에도 들어가지 않아요. 텔레그램 토큰·채팅 ID는 저장소 Settings → Secrets에 TG_TOKEN, TG_CHAT 이름으로 따로 넣어야 해요.'));
    box.appendChild(sec);
  };
  // ---------- "내 선 알림" 목록: 닿음신호·이변 감시를 켠 선들을 알림 창에서 한눈에 ----------
  function tfName(v) { var t = J.TFS || []; for (var i = 0; i < t.length; i++) if (t[i][1] === String(v)) return t[i][0]; return v + ''; }
  function hm(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); }
  function lineItems() {
    var out = [];
    Object.keys(J.Draw.map).forEach(function (sy) {
      J.Draw.map[sy].forEach(function (d) {
        if (!d.pts || !d.pts.length) return;
        var ta = d.ta && KINDS.indexOf(d.type) >= 0, an = d.an && d.an.on && ['hline', 'trend', 'ray'].indexOf(d.type) >= 0;
        if (ta || an) out.push({ s: sy, d: d, ta: ta, an: an });
      });
    });
    return out;
  }
  J.touchList = function (box) {
    var sec = J.el('div', 'sec'); sec.appendChild(J.el('h4', '', '내 선 알림 (알림선 · 민감 알림선)'));
    var body = J.el('div'); sec.appendChild(body); box.appendChild(sec);
    function paint() {
      var items = lineItems(), now = Math.floor(Date.now() / 1000), h = '';
      if (!items.length) { body.innerHTML = '<div class="muted">켜 둔 선이 없어요. 차트에서 선을 눌러 "선 종류"를 알림선이나 민감 알림선으로 바꾸면 여기에 나와요. 컴퓨터에서 만들었다면 백업 탭에서 "받기"를 하세요.</div>'; return; }
      items.forEach(function (it) {
        var d = it.d, v = valuesAt(d, now), tk = J.T && J.T.map[it.s], cur = tk && tk.last, base = J.baseOf ? J.baseOf(it.s) : it.s, line = v[Math.floor(v.length / 2)], tags = [];
        tags.push('[' + J.LV_NAMES[J.lvGet(d)] + ']'); if (it.ta) tags.push('🔔 닿음신호'); if (d.sr && d.sr.on) tags.push('🛡 S/R flip·지지/저항'); if (it.an) tags.push('⚡ 이변 감시 ' + tfName(d.an.tf || '15') + ' ' + (d.an.n || 2) + '개 연속');
        var gap = (cur && line) ? ((cur / line - 1) * 100) : null;
        h += '<div style="padding:6px 0;border-bottom:1px solid var(--line)"><b>' + base + '</b> ' + nm(d) + ' <span class="muted">' + tags.join(' · ') + '</span><br>' +
          '<span class="muted">선 가격 ' + (J.fmtPrice ? J.fmtPrice(it.s, line) : line) + ' · 현재가 ' + (cur ? (J.fmtPrice ? J.fmtPrice(it.s, cur) : cur) : '--') + (gap != null ? ' · 선까지 ' + (gap >= 0 ? '+' : '') + gap.toFixed(2) + '%' : '') + '</span>' +
          (it.an && d.an.last ? '<br><span class="muted">마지막 이변: ' + hm(d.an.last.t * 1000) + ' · ' + (d.an.last.dir > 0 ? '선 위로 이탈' : '선 아래로 이탈') + '</span>' : '') + '</div>';
      });
      body.innerHTML = h;
    }
    paint(); setInterval(function () { if (document.body.contains(sec)) { lineItems().forEach(function (it) { if (J.T && J.T.watch) J.T.watch(it.s); }); paint(); } }, 3000);
    lineItems().forEach(function (it) { if (J.T && J.T.watch) J.T.watch(it.s); });
  };
  var lastVer = -1;
  setInterval(function () { if (J.Draw.ver !== lastVer) { lastVer = J.Draw.ver; sync(); ghSoon(); } }, 1500);
  setTimeout(sync, 2500);
})();
