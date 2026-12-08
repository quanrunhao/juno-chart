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
        J.alertPush(J.baseOf(sym) + ' 가격이 ' + nm(d) + (lbl && lbl !== '기준선' ? '의 ' + lbl : '') + '에 닿음 (선 ' + J.fmtPrice(sym, v) + ', 현재 ' + J.fmtPrice(sym, cl) + ')', '🔔 닿음신호');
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
  var lastVer = -1;
  setInterval(function () { if (J.Draw.ver !== lastVer) { lastVer = J.Draw.ver; sync(); } }, 1500);
  setTimeout(sync, 2500);
})();
