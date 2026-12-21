/* 스크리너: 시세 조건으로 거르기 + 이평선 조건 스캔 */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, fmt = J.fmt;
  var T = null, shown = false, out1 = null, out2 = null, prog = null, runBtn = null, stopFlag = false, running = false;
  var F = J.store('juno.screener') || { grp: 'all', min: '', max: '', vol: '', ord: 'pct', tf: '60', kind: 'ema', len: 200, cond: 'up', look: 3, top: 50, sgrp: 'crypto' };

  function save() { J.store('juno.screener', F); }
  function row(s, a, b) {
    var m = J.meta(s), btn = el('button'); btn.type = 'button';
    btn.innerHTML = '<span><b>' + m.base + '</b> <span class="muted">' + (m.tag || '') + '</span></span><span class="r">' + a + '</span><span class="r">' + b + '</span>';
    btn.onclick = function () { J.openSymbol(s); };
    return btn;
  }
  function sel(opts, val, on) {
    var s = el('select', 'ssel');
    opts.forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; s.appendChild(op); });
    s.value = val; s.onchange = function () { on(s.value); save(); }; return s;
  }
  function num(val, on, cls) {
    var i = el('input', 'sinp n'); i.type = 'number'; i.value = val; i.step = 'any';
    i.onchange = function () { on(i.value); save(); }; return i;
  }
  function lab(t, e) { var l = el('label', '', t + ' '); l.appendChild(e); return l; }
  function inGroup(s, g) { var c = J.meta(s).cls; return g === 'all' || (g === 'crypto' ? c === 'crypto' : c !== 'crypto'); }

  // ---- 1. 시세 필터 ----
  function filter() {
    if (!out1) return;
    var map = J.T.map, arr = Object.keys(map).filter(function (s) {
      var m = map[s]; if (!inGroup(s, F.grp)) return false;
      if (F.min !== '' && !(m.pct >= +F.min)) return false;
      if (F.max !== '' && !(m.pct <= +F.max)) return false;
      if (F.vol !== '' && !(m.turn >= +F.vol * 1e6)) return false;
      return true;
    });
    arr.sort(function (a, b) {
      return F.ord === 'turn' ? map[b].turn - map[a].turn : F.ord === 'pctAsc' ? map[a].pct - map[b].pct : map[b].pct - map[a].pct;
    });
    out1.innerHTML = '';
    var cnt = el('div', 'muted', arr.length + '개 종목' + (arr.length > 100 ? ' (위 100개만 표시)' : '')); out1.appendChild(cnt);
    var list = el('div', 'rl');
    arr.slice(0, 100).forEach(function (s) {
      var m = map[s]; list.appendChild(row(s, J.fmtPrice(s, m.last), '<span class="' + (m.pct >= 0 ? 'up' : 'down') + '">' + (m.pct >= 0 ? '+' : '') + m.pct.toFixed(2) + '%</span>'));
    });
    out1.appendChild(list);
  }

  // ---- 2. 이평선 스캔 ----
  function scan() {
    if (running) { stopFlag = true; return; }
    var map = J.T.map;
    var uni = Object.keys(map).filter(function (s) { return inGroup(s, F.sgrp) && isFinite(map[s].turn); })
      .sort(function (a, b) { return map[b].turn - map[a].turn; }).slice(0, +F.top);
    if (!uni.length) { prog.textContent = '시세를 먼저 불러오는 중입니다. 잠시 뒤 다시 눌러 주세요.'; return; }
    running = true; stopFlag = false; runBtn.textContent = '중단'; out2.innerHTML = '';
    var list = el('div', 'rl'); out2.appendChild(list);
    var found = 0, i = 0, len = Math.max(2, Math.round(+F.len) || 20), look = Math.max(1, Math.round(+F.look) || 1);
    function done(msg) { running = false; runBtn.textContent = '스캔 시작'; prog.textContent = msg; }
    function next() {
      if (stopFlag) return done('중단했습니다. ' + found + '개 찾음');
      if (i >= uni.length) return done('끝났습니다. ' + uni.length + '개 중 ' + found + '개 찾음');
      var s = uni[i++]; prog.textContent = '확인 중… ' + i + ' / ' + uni.length + ' (' + found + '개 찾음)';
      J.Api.get(J.REST + '/kline?category=linear&symbol=' + s + '&interval=' + F.tf + '&limit=500', 30000).then(function (j) {
        if (j.retCode !== 0) return;
        var c = j.result.list.map(function (r) { return +r[4]; }).reverse(), n = c.length;
        var ma = J.MA_FN[F.kind](c, len), k = n - 1; if (ma[k] == null) return;
        var ok = false, ago = 0;
        if (F.cond === 'above') ok = c[k] > ma[k];
        else if (F.cond === 'below') ok = c[k] < ma[k];
        else {
          for (var x = k; x > k - look && x >= 1; x--) {
            if (ma[x] == null || ma[x - 1] == null) continue;
            if (F.cond === 'up' ? (c[x - 1] <= ma[x - 1] && c[x] > ma[x]) : (c[x - 1] >= ma[x - 1] && c[x] < ma[x])) { ok = true; ago = k - x; break; }
          }
        }
        if (ok) {
          found++;
          var d = (c[k] / ma[k] - 1) * 100;
          list.appendChild(row(s, J.fmtPrice(s, c[k]), (F.cond === 'up' || F.cond === 'down' ? (ago === 0 ? '이번 봉' : ago + '봉 전') + ' · ' : '') + (d >= 0 ? '+' : '') + d.toFixed(2) + '%'));
        }
      }).catch(function () {}).then(function () { setTimeout(next, 0); });
    }
    next();
  }

  var lastF = 0;
  J.T.on(function () { if (shown && Date.now() - lastF > 4000) { lastF = Date.now(); filter(); } });
  function mount(c) {
    var sc = el('div', 'dscroll'); c.appendChild(sc);

    var s1 = el('div', 'sec'); s1.appendChild(el('h4', '', '시세로 거르기'));
    var f1 = el('div', 'frm');
    f1.appendChild(lab('대상', sel([['all', '전체'], ['crypto', '가상화폐'], ['stock', '주식·지수']], F.grp, function (v) { F.grp = v; filter(); })));
    f1.appendChild(lab('변동% 최소', num(F.min, function (v) { F.min = v; filter(); })));
    f1.appendChild(lab('최대', num(F.max, function (v) { F.max = v; filter(); })));
    f1.appendChild(lab('거래대금 최소(백만)', num(F.vol, function (v) { F.vol = v; filter(); })));
    f1.appendChild(lab('정렬', sel([['pct', '변동 높은 순'], ['pctAsc', '변동 낮은 순'], ['turn', '거래대금 순']], F.ord, function (v) { F.ord = v; filter(); })));
    out1 = el('div'); s1.appendChild(f1); s1.appendChild(out1); sc.appendChild(s1);

    var s2 = el('div', 'sec'); s2.appendChild(el('h4', '', '이평선 조건 스캔'));
    var f2 = el('div', 'frm');
    f2.appendChild(lab('시간봉', sel(J.TFS.filter(function (t) { return t[1] !== 'Y' && t[1] !== '10s'; }).map(function (t) { return [t[1], t[0]]; }), F.tf, function (v) { F.tf = v; })));
    f2.appendChild(lab('종류', sel(Object.keys(J.MA_NAMES).map(function (k) { return [k, J.MA_NAMES[k]]; }), F.kind, function (v) { F.kind = v; })));
    f2.appendChild(lab('기간', num(F.len, function (v) { F.len = v; })));
    f2.appendChild(lab('조건', sel([['up', '종가가 위로 돌파'], ['down', '종가가 아래로 돌파'], ['above', '위에 있음'], ['below', '아래에 있음']], F.cond, function (v) { F.cond = v; })));
    f2.appendChild(lab('최근 몇 봉 이내(돌파)', num(F.look, function (v) { F.look = v; })));
    f2.appendChild(lab('대상', sel([['crypto', '가상화폐'], ['stock', '주식·지수'], ['all', '전체']], F.sgrp, function (v) { F.sgrp = v; })));
    f2.appendChild(lab('거래대금 상위', sel([['20', '20개'], ['50', '50개'], ['100', '100개']], String(F.top), function (v) { F.top = +v; })));
    runBtn = el('button', 'sbtn pri', '스캔 시작'); runBtn.type = 'button'; runBtn.onclick = scan;
    prog = el('div', 'muted', '거래대금이 큰 종목부터 차례로 확인합니다. (종목마다 요청 1번)');
    out2 = el('div');
    s2.appendChild(f2); s2.appendChild(runBtn); s2.appendChild(prog); s2.appendChild(out2); sc.appendChild(s2);
  }
  J.side.register('screener', {
    label: '스크리너', title: '스크리너', icon: 'filter', order: 30, mount: mount,
    onShow: function () { shown = true; J.T.need('screener', true); filter(); },
    onHide: function () { shown = false; J.T.need('screener', false); }
  });
})();
