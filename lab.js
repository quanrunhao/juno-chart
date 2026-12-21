/* 인사이트 > 실험실: 지표 하나로 과거 데이터에 기계적으로 가상매매를 돌려 승률·손익을 보여준다.
   신호는 봉이 마감된 뒤에 나오고, 체결은 다음 봉 시가로 한다(미래 가격을 미리 쓰지 않기 위해). 한 봉에서 손절과 익절이 같이 닿으면 손절이 먼저로 본다. */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, box, resBox, running = false, charts = [];
  var PERIODS = [['1개월', 30], ['3개월', 90], ['6개월', 180], ['1년', 365], ['2년', 730]];
  var TFL = J.TFS.filter(function (t) { return t[1] !== 'W' && t[1] !== 'M' && t[1] !== 'Y' && t[1] !== '10s'; });
  // 전략 목록: 새 지표는 여기에 하나 더 넣으면 된다. dir(d, p) → 봉마다 +1(오름·롱) / -1(내림·숏) / 0(아직 모름)
  var STR = {
    hull: { ind: 'hullband', label: '헐 이동평균 밴드 (초록이면 롱, 빨강이면 숏)', warm: 400,
      params: [['type', '이동평균 종류', 'sel', [['0', '헐 이동평균 (HMA)'], ['1', '지수 (EMA)'], ['2', '가중 (WMA)'], ['3', '단순 (SMA)']], 0], ['len', '기간', 'num', [2, 1000], 55], ['shift', '밴드 폭(몇 봉 전과 비교)', 'num', [1, 50], 3]],
      dir: function (d, p) { return window.JunoInd.calc.hullBand(d, { type: +p.type, len: +p.len, shift: +p.shift, sig: 0 }).dir; } }
    ,
    vwb: { ind: 'vwb', label: '거래량 가중 밴드 (밴드 위로 나가면 롱, 아래로 나가면 숏)', warm: 300,
      params: [['len', '추세 길이', 'num', [1, 500], 24], ['smooth', '추가 평활', 'num', [1, 200], 14], ['mult', '밴드 폭(ATR 배수)', 'num', [0.1, 10], 1], ['atrLen', 'ATR 기간', 'num', [1, 200], 14]],
      dir: function (d, p) { return window.JunoInd.calc.vwb(d, { len: +p.len, smooth: +p.smooth, mult: +p.mult, atrLen: +p.atrLen, tp: 0, tpz: 2, bb: 0, bbc: 5, sig: 0 }).st; } }
    ,
    tma: { ind: 'tma', label: 'TMA 오버레이 (21·50·200선이 위에서부터 차례로 늘어서면 롱, 거꾸로면 숏, 섞이면 쉼)', warm: 300, params: [],
      dir: function (d, p) {
        var L = window.JunoInd.defs.tma.lines({ p: { h100: 0 } }), a = L[0].calc(d), b = L[1].calc(d), c = L[2].calc(d), o = [];
        for (var i = 0; i < d.c.length; i++) o.push(a[i] == null || b[i] == null || c[i] == null ? 0 : a[i] > b[i] && b[i] > c[i] ? 1 : a[i] < b[i] && b[i] < c[i] ? -1 : 0);
        return o;
      } }
  };
  var S = J.store('juno.lab') || {};
  var CFG = Object.assign({ sym: 'BTCUSDT', tf: '60', per: 180, str: 'hull', side: 'both', fee: 0.055, lev: 1, wt: 100, sl: 0, tp: 0, p: {} }, S);
  if (!STR[CFG.str]) CFG.str = 'hull';   // 지워진 전략이 저장돼 있으면 처음 전략으로 되돌린다
  function save() { J.store('juno.lab', CFG); }
  function pc(v, d) { return v == null || !isFinite(v) ? '-' : (v >= 0 ? '+' : '') + v.toFixed(d == null ? 2 : d) + '%'; }
  function cls(v) { return v == null || !isFinite(v) ? '' : v >= 0 ? 'up' : 'dn'; }
  function tfSec() { return J.tfInfo(CFG.tf)[2]; }
  function stratParams() { var s = STR[CFG.str], o = {}; s.params.forEach(function (q) { o[q[0]] = CFG.p[CFG.str + '.' + q[0]] != null ? CFG.p[CFG.str + '.' + q[0]] : q[4]; }); return o; }

  // ---- 데이터 받기 (바이비트 선물 봉, 1000개씩 거슬러 올라가며) ----
  function fetchBars(sym, tf, need, onProg) {
    var rows = [], sec = J.tfInfo(tf)[2], end = Date.now();
    function page() {
      return J.Api.get(J.REST + '/kline?category=linear&symbol=' + sym + '&interval=' + tf + '&limit=1000&end=' + end).then(function (j) {
        if (j.retCode !== 0) throw new Error(j.retMsg || '받기 실패');
        var l = j.result.list; if (!l.length) return;
        rows = rows.concat(l); var oldest = +l[l.length - 1][0]; end = oldest - 1; onProg(rows.length, need);
        if (rows.length < need && l.length >= 1000 && rows.length < 30000) return page();
      });
    }
    return page().then(function () {
      var seen = {}, d = { t: [], o: [], h: [], l: [], c: [], v: [] };
      rows.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (r) { var t = Math.floor(+r[0] / 1000); if (seen[t]) return; seen[t] = 1; if (t + sec > Date.now() / 1000) return; d.t.push(t); d.o.push(+r[1]); d.h.push(+r[2]); d.l.push(+r[3]); d.c.push(+r[4]); d.v.push(+r[5]); });
      return d;
    });
  }

  // ---- 가상매매 ----
  function run(d, dir, startIdx) {
    var side = CFG.side, fee = CFG.fee / 100, lev = Math.max(1, +CFG.lev || 1), sl = (+CFG.sl || 0) / 100, tp = (+CFG.tp || 0) / 100, W = Math.min(1, Math.max(0.01, (+CFG.wt || 100) / 100));   // 비중: 거래마다 자산의 몇 %를 증거금으로 쓰는지
    var liq = 1 / lev, eff = sl > 0 ? Math.min(sl, liq) : (lev > 1 ? liq : 0);   // 손절이 없어도 레버리지가 크면 청산 거리에서 끝난다
    var eq = 1, pos = 0, ep = 0, ei = 0, blocked = 0, trades = [], curve = [], dead = false, mk = [];
    function want(i) { var x = dir[i]; if (!x) return 0; if (x === blocked) return 0; if (side === 'long' && x < 0) return 0; if (side === 'short' && x > 0) return 0; return x; }
    function closeAt(i, price, reason) {
      var ret = W * (pos * (price / ep - 1) * lev - 2 * fee * lev); if (reason === '청산') ret = -W;
      var before = eq; eq = Math.max(0, eq * (1 + ret));
      trades.push({ side: pos, ei: ei, xi: i, ep: ep, xp: price, pnl: ret * 100, reason: reason, eqAfter: eq });
      mk.push({ time: d.t[i], position: 'inBar', color: '#8791a8', shape: 'circle', text: reason === '신호' ? '' : reason });
      pos = 0; if (eq <= 0) dead = true; return before;
    }
    for (var i = startIdx; i < d.c.length; i++) {
      if (dead) { curve.push(0); continue; }
      if (blocked && dir[i - 1] !== blocked) blocked = 0;                               // 방향이 바뀌면 손절·익절 뒤 대기 해제
      // 1) 신호에 따른 진입·청산: 직전 봉 마감 기준, 이번 봉 시가에 체결
      if (i > startIdx) {
        var w = want(i - 1);
        if (w !== pos) {
          if (pos) closeAt(i, d.o[i], '신호'); if (dead) { curve.push(0); continue; }
          if (w) { pos = w; ep = d.o[i]; ei = i; mk.push({ time: d.t[i], position: w > 0 ? 'belowBar' : 'aboveBar', color: w > 0 ? '#26a69a' : '#ef5350', shape: w > 0 ? 'arrowUp' : 'arrowDown', text: w > 0 ? '롱' : '숏' }); }
        }
      }
      // 2) 그 다음 이번 봉 안에서 손절·익절·청산
      if (pos) {
        var hitSL = false, hitTP = false, price = 0;
        if (pos > 0) { if (eff && d.l[i] <= ep * (1 - eff)) { hitSL = true; price = Math.min(d.o[i], ep * (1 - eff)); } else if (tp && d.h[i] >= ep * (1 + tp)) { hitTP = true; price = Math.max(d.o[i], ep * (1 + tp)); } }
        else { if (eff && d.h[i] >= ep * (1 + eff)) { hitSL = true; price = Math.max(d.o[i], ep * (1 + eff)); } else if (tp && d.l[i] <= ep * (1 - tp)) { hitTP = true; price = Math.min(d.o[i], ep * (1 - tp)); } }
        if (hitSL || hitTP) { var wasLiq = hitSL && (!sl || sl >= liq) && lev > 1; blocked = dir[i - 1] || blocked; closeAt(i, price, hitTP ? '익절' : wasLiq ? '청산' : '손절'); if (dead) { curve.push(0); continue; } }
      }
      curve.push(pos ? eq * (1 + W * pos * (d.c[i] / ep - 1) * lev) : eq);
    }
    if (pos && !dead) { closeAt(d.c.length - 1, d.c[d.c.length - 1], '미청산(마지막 가격)'); curve[curve.length - 1] = eq; }
    return { trades: trades, curve: curve, eq: eq, mk: mk, dead: dead };
  }
  function stats(d, r, startIdx) {
    var t = r.trades, w = t.filter(function (x) { return x.pnl > 0; }), l = t.filter(function (x) { return x.pnl <= 0; }), sw = 0, sl = 0, mdd = 0, peak = 0;
    w.forEach(function (x) { sw += x.pnl; }); l.forEach(function (x) { sl += -x.pnl; });
    r.curve.forEach(function (v) { if (v > peak) peak = v; var dd = peak ? (v / peak - 1) * 100 : 0; if (dd < mdd) mdd = dd; });
    var half = Math.floor((d.c.length + startIdx) / 2), a = 1, b = 1; t.forEach(function (x) { if (x.xi < half) a *= 1 + x.pnl / 100; else b *= 1 + x.pnl / 100; });
    return { n: t.length, win: t.length ? w.length / t.length * 100 : null, ret: (r.eq - 1) * 100, avgW: w.length ? sw / w.length : null, avgL: l.length ? -sl / l.length : null, pf: sl ? sw / sl : (sw ? Infinity : null), mdd: mdd, bh: (d.c[d.c.length - 1] / d.o[startIdx] - 1) * 100,
      long: t.filter(function (x) { return x.side > 0; }).length, short: t.filter(function (x) { return x.side < 0; }).length, hold: t.length ? t.reduce(function (s, x) { return s + (x.xi - x.ei); }, 0) / t.length : null, h1: (a - 1) * 100, h2: (b - 1) * 100 };
  }

  // ---- 화면 ----
  function mkChart(div, h) {
    var bg = J.css('--bg') || '#fff', fg = J.css('--fg') || '#111', ln = J.css('--line') || '#ddd';
    var c = LightweightCharts.createChart(div, { width: div.clientWidth || 800, height: h, layout: { background: { type: 'solid', color: bg }, textColor: fg, fontSize: 12 }, grid: { vertLines: { color: ln }, horzLines: { color: ln } }, rightPriceScale: { borderColor: ln }, timeScale: { borderColor: ln, timeVisible: true } });
    charts.push(c); return c;
  }
  function kill() { charts.forEach(function (c) { try { c.remove(); } catch (e) {} }); charts = []; }
  function field(label, node) { var d = el('label', 'levf'); var a = el('span'); a.textContent = label; d.appendChild(a); d.appendChild(node); return d; }
  function num(v, min, max, step, fn) { var i = el('input'); i.type = 'number'; i.min = min; i.max = max; i.step = step; i.value = v; i.onchange = function () { var x = parseFloat(i.value); if (!isFinite(x)) x = min; x = Math.max(min, Math.min(max, x)); i.value = x; fn(x); save(); }; return i; }
  function sel(opts, v, fn) { var s = el('select', 'sdsel'); opts.forEach(function (o) { var p = el('option', '', o[1]); p.value = o[0]; s.appendChild(p); }); s.value = String(v); s.onchange = function () { fn(s.value); save(); }; return s; }
  // ---- 차트 안에 띄울 지표 (상단에 선으로 그려지는 지표만. 기본 설정값으로 그린다) ----
  var NOSHOW = { athbase: '다른 시간대 자료가 필요해서', regime: '다른 시간대 자료가 필요해서', regimepie: '그림 판이 필요해서', rsimark: '다른 시간대 자료가 필요해서', ictfo: '박스를 그리는 지표라서' };
  function mkInd(k, def) { var o = { id: 'lab' + k, type: k, vis: true, w: 1, p: {}, color: def.color || '#2196f3' }; def.params.forEach(function (q) { o.p[q.k] = q.def; }); return o; }
  function indPicker() {
    var JI = window.JunoInd, box2 = el('div', 'levrow'); if (!JI) return box2;
    var st0 = STR[CFG.str];
    if (st0 && st0.ind) {
      var sl = el('label', 'levf'), sc = el('input'); sc.type = 'checkbox'; sc.checked = CFG.showStr !== false;
      sc.onchange = function () { CFG.showStr = sc.checked; save(); };
      var ss = el('span'); ss.textContent = '고른 전략의 지표를 위에서 정한 값 그대로 차트에 같이 띄우기 (추천)'; sl.appendChild(sc); sl.appendChild(ss); box2.appendChild(sl);
    }
    var lab = el('div', 'muted'); lab.textContent = '그 밖에 더 띄울 지표 (기본 설정값으로 그려요)'; box2.appendChild(lab);
    var wrap = el('div', 'levrow');
    JI.order.forEach(function (k) {
      var def = JI.defs[k]; if (!def || def.group !== 'overlay') return;
      var why = NOSHOW[k], l = el('label', 'levf'), cb = el('input'); cb.type = 'checkbox';
      cb.checked = !why && (CFG.ind || []).indexOf(k) >= 0; cb.disabled = !!why;
      cb.onchange = function () { var a = (CFG.ind || []).filter(function (x) { return x !== k; }); if (cb.checked) a.push(k); CFG.ind = a; save(); };
      var sp = el('span'); sp.textContent = (def.label || k).replace(/\s*\(.*$/, '') + (why ? ' (못 띄움: ' + why + ')' : ''); if (why) sp.style.opacity = '.5';
      l.appendChild(cb); l.appendChild(sp); wrap.appendChild(l);
    });
    box2.appendChild(wrap);
    var n = el('div', 'muted'); n.textContent = '지금은 선과 신호 표시만 띄워요. 선 사이를 색으로 채운 부분, 거래 시간대 배경, 박스는 못 띄우고, RSI·MACD 같은 아래 칸 지표도 아직 못 띄워요.'; box2.appendChild(n);
    return box2;
  }
  function drawInds(c2, cs, d, si) {
    var JI = window.JunoInd, mk = [], D = { c: d.c, v: d.v, h: d.h, l: d.l, o: d.o, t: d.t, sym: CFG.sym, tf: CFG.tf };
    if (!JI) return mk;
    var jobs = [], st = STR[CFG.str];
    if (st && st.ind && CFG.showStr !== false) jobs.push({ k: st.ind, strat: true });
    (CFG.ind || []).forEach(function (k) { if (!(st && st.ind === k && CFG.showStr !== false)) jobs.push({ k: k }); });
    jobs.forEach(function (job) {
      var k = job.k, def = JI.defs[k]; if (!def || NOSHOW[k] || def.group !== 'overlay') return;
      try {
        var ind = mkInd(k, def);
        if (job.strat) { var sp = stratParams(); Object.keys(sp).forEach(function (q) { ind.p[q] = +sp[q]; }); if ('sig' in ind.p) ind.p.sig = 0; if ('barc' in ind.p) ind.p.barc = 0; if (k === 'tma') { ind.p.bear3 = ind.p.bull3 = ind.p.bearE = ind.p.bullE = 0; ind.p.h100 = 0; } }
        def.lines(ind).forEach(function (ln) {
          var arr = ln.calc(D), off = ln.off || 0; if (arr && !Array.isArray(arr)) arr = arr.v; if (!arr) return;
          var pts = [], j;
          for (j = si; j < arr.length; j++) { var t = d.t[j + off], v = arr[j]; if (t == null || v == null || !isFinite(v)) continue; pts.push({ time: t, value: v }); }
          if (!pts.length) return;
          var ser = c2.addLineSeries({ color: ln.color, lineWidth: ln.w || 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, lineVisible: ln.kind !== 'points', pointMarkersVisible: ln.kind === 'points', pointMarkersRadius: 2 });
          ser.setData(pts);
        });
        if (def.markers) def.markers(ind, D).forEach(function (m) {
          if (m.i < si || d.t[m.i] == null) return;
          mk.push({ time: d.t[m.i], position: m.pos === 'above' ? 'aboveBar' : 'belowBar', color: m.color, shape: m.shape, text: m.text || '' });
        });
      } catch (e) { console.error('실험실 지표', k, e); }
    });
    return mk;
  }
  function render() {
    kill(); box.innerHTML = ''; var h = el('div', 'inshead'), t = el('h2'); t.textContent = '실험실'; h.appendChild(t); box.appendChild(h);
    box.appendChild(Object.assign(el('div', 'muted'), { textContent: '지표 하나로 과거 데이터에 기계적으로 가상매매를 해 보고, 승률과 손익이 어땠는지 확인하는 곳이에요. 실제 거래가 아니며 앞으로의 결과를 알려주지 않아요.' }));
    var card = el('section', 'fsec'), row = el('div', 'levrow'); card.appendChild(row);
    var sym = el('input'); sym.value = CFG.sym; sym.setAttribute('list', 'lab-syms'); sym.onchange = function () { CFG.sym = sym.value.trim().toUpperCase(); sym.value = CFG.sym; save(); };
    var dl = document.createElement('datalist'); dl.id = 'lab-syms'; J.symbols().slice(0, 1500).forEach(function (s) { var o = document.createElement('option'); o.value = s; dl.appendChild(o); }); row.appendChild(dl);
    row.appendChild(field('종목', sym)); row.appendChild(field('분봉', sel(TFL.map(function (x) { return [x[1], x[0] + '봉']; }), CFG.tf, function (v) { CFG.tf = v; })));
    row.appendChild(field('기간', sel(PERIODS.map(function (x) { return [x[1], x[0]]; }), CFG.per, function (v) { CFG.per = +v; })));
    var r2 = el('div', 'levrow'); card.appendChild(r2);
    r2.appendChild(field('지표(전략)', sel(Object.keys(STR).map(function (k) { return [k, STR[k].label]; }), CFG.str, function (v) { CFG.str = v; render(); })));
    STR[CFG.str].params.forEach(function (q) { var k = CFG.str + '.' + q[0], cur = CFG.p[k] != null ? CFG.p[k] : q[4]; r2.appendChild(field(q[1], q[2] === 'sel' ? sel(q[3], cur, function (v) { CFG.p[k] = v; }) : num(cur, q[3][0], q[3][1], 1, function (v) { CFG.p[k] = v; }))); });
    card.appendChild(indPicker());
    var r3 = el('div', 'levrow'); card.appendChild(r3);
    r3.appendChild(field('방향', sel([['both', '롱 + 숏'], ['long', '롱만'], ['short', '숏만']], CFG.side, function (v) { CFG.side = v; })));
    r3.appendChild(field('수수료 (한쪽, %)', num(CFG.fee, 0, 1, 0.005, function (v) { CFG.fee = v; })));
    r3.appendChild(field('비중 (자산의 %)', num(CFG.wt, 1, 100, 1, function (v) { CFG.wt = v; })));
    r3.appendChild(field('레버리지 (배)', num(CFG.lev, 1, 100, 1, function (v) { CFG.lev = v; })));
    r3.appendChild(field('손절 (%, 0=없음)', num(CFG.sl, 0, 100, 0.1, function (v) { CFG.sl = v; })));
    r3.appendChild(field('익절 (%, 0=없음)', num(CFG.tp, 0, 1000, 0.1, function (v) { CFG.tp = v; })));
    var go = el('button', 'shsave', '▶ 가상매매 실행'); go.type = 'button'; go.style.maxWidth = '220px'; go.onclick = start; card.appendChild(go);
    box.appendChild(card); resBox = el('div', 'levres'); box.appendChild(resBox);
    resBox.appendChild(el('div', 'muted', '위에서 설정하고 실행 버튼을 누르세요.'));
  }
  function start() {
    if (running) return; running = true; resBox.innerHTML = ''; var msg = el('div', 'muted', '봉 데이터를 받는 중...'); resBox.appendChild(msg); kill();
    var st = STR[CFG.str], sec = tfSec(), need = Math.ceil(CFG.per * 86400 / sec) + st.warm;
    if (need > 30000) { msg.textContent = '이 분봉으로는 기간이 너무 길어요. 기간을 줄이거나 분봉을 키워 주세요.'; running = false; return; }
    fetchBars(CFG.sym, CFG.tf, need, function (n, t) { msg.textContent = '봉 데이터를 받는 중... ' + Math.min(n, t).toLocaleString() + ' / ' + t.toLocaleString(); }).then(function (d) {
      if (d.c.length < st.warm + 20) throw new Error('받은 봉이 너무 적어요 (' + d.c.length + '개). 종목 이름을 확인하거나 기간을 줄여 보세요.');
      var cut = Math.max(0, d.c.length - Math.ceil(CFG.per * 86400 / sec) - st.warm), keep = {}; ['t', 'o', 'h', 'l', 'c', 'v'].forEach(function (k) { keep[k] = d[k].slice(cut); });
      var dir = st.dir(keep, stratParams()), startIdx = Math.min(st.warm, keep.c.length - 2);
      var r = run(keep, dir, startIdx), s = stats(keep, r, startIdx); show(keep, r, s, startIdx);
    }).catch(function (e) { resBox.innerHTML = ''; resBox.appendChild(el('div', 'muted', '실행하지 못했어요: ' + (e && e.message ? e.message : e))); }).then(function () { running = false; });
  }
  function show(d, r, s, si) {
    resBox.innerHTML = ''; var days = (d.t[d.t.length - 1] - d.t[si]) / 86400;
    var sum = el('div', 'imood'); sum.textContent = CFG.sym + ' ' + J.tfInfo(CFG.tf)[0] + '봉 · 약 ' + Math.round(days) + '일 동안 ' + s.n + '번 거래 · 승률 ' + (s.win == null ? '-' : s.win.toFixed(0) + '%') + ' · 총 손익 ' + pc(s.ret, 1) + ' (같은 기간 그냥 들고만 있었다면 ' + pc(s.bh, 1) + ')' + (r.dead ? ' · 중간에 청산되어 자산이 0이 됐어요' : ''); resBox.appendChild(sum);
    var cards = el('div', 'icards');
    function card(a, b, c, k) { var x = el('div', 'icard'); x.innerHTML = '<small></small><b></b><span></span>'; x.children[0].textContent = a; x.children[1].textContent = b; x.children[2].textContent = c || ''; if (k) x.children[2].className = k; cards.appendChild(x); }
    card('승률', s.win == null ? '-' : s.win.toFixed(1) + '%', s.n + '번 중 ' + Math.round((s.win || 0) / 100 * s.n) + '번 이익');
    card('총 손익', pc(s.ret, 2), '시작 자금 대비 (복리)', cls(s.ret));
    card('평균 이익 / 평균 손실', pc(s.avgW, 2) + ' / ' + pc(s.avgL, 2), '손익비(이익합÷손실합) ' + (s.pf == null ? '-' : s.pf === Infinity ? '∞' : s.pf.toFixed(2)));
    card('최대 낙폭 (MDD)', pc(s.mdd, 1), '중간에 가장 크게 떨어졌던 폭', 'dn');
    card('롱 / 숏 거래', s.long + ' / ' + s.short, '평균 보유 ' + (s.hold == null ? '-' : s.hold.toFixed(1)) + '봉');
    card('전반 / 후반 손익', pc(s.h1, 1) + ' / ' + pc(s.h2, 1), '기간을 반으로 나눠 본 손익', cls(Math.min(s.h1, s.h2)));
    resBox.appendChild(cards);
    var h1 = el('div', 'liqh'); h1.textContent = '자산 곡선 (시작 = 1.0)'; resBox.appendChild(h1);
    var cd = el('div', 'levchart'); cd.style.height = '300px'; resBox.appendChild(cd); var c1 = mkChart(cd, 300);
    var ls = c1.addLineSeries({ color: '#ff5a3c', lineWidth: 2, title: '가상매매' }), bh = c1.addLineSeries({ color: '#8791a8', lineWidth: 1, title: '보유만' });
    ls.setData(r.curve.map(function (v, k) { return { time: d.t[si + k], value: v }; })); var b0 = d.o[si]; bh.setData(r.curve.map(function (v, k) { return { time: d.t[si + k], value: d.c[si + k] / b0 }; })); c1.timeScale().fitContent();
    // 월별 수익률: 그 달 마지막 봉의 총자산 ÷ 전달 마지막 봉의 총자산 (첫 달은 시작 자금 1.0 기준)
    var hm = el('div', 'liqh'); hm.textContent = '월별 수익률 (총자산 기준)'; resBox.appendChild(hm);
    var mon = [], mi = {}, prev = 1;
    r.curve.forEach(function (v, k) {
      var dt = new Date(d.t[si + k] * 1000), key = dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2);
      if (!(key in mi)) { mi[key] = mon.length; mon.push({ key: key, start: prev, end: v, n: 0 }); }
      mon[mi[key]].end = v; prev = v;
    });
    r.trades.forEach(function (x) { var dt = new Date(d.t[x.xi] * 1000), key = dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2); if (key in mi) mon[mi[key]].n++; });
    var mt = el('table', 'itbl'), mh = el('tr'); ['월', '수익률', '월말 총자산 (시작=1.0)', '거래 수'].forEach(function (x) { var th = el('th'); th.textContent = x; mh.appendChild(th); }); mt.appendChild(mh);
    mon.forEach(function (m) {
      var ret = m.start > 0 ? (m.end / m.start - 1) * 100 : 0, tr = el('tr'), c = function (v, k) { var td = el('td', k || ''); td.textContent = v; tr.appendChild(td); };
      c(m.key); c((ret > 0 ? '+' : '') + ret.toFixed(2) + '%', ret > 0 ? 'up' : ret < 0 ? 'dn' : ''); c(m.end.toFixed(3)); c(m.n + '번'); mt.appendChild(tr);
    });
    var mw = el('div', 'itwrap'); mw.appendChild(mt); resBox.appendChild(mw);
    var mn = el('div', 'muted'); mn.textContent = '첫 달과 마지막 달은 기간이 짧을 수 있어요(첫 달은 지표 준비 구간 이후부터). 거래 수는 청산한 달 기준이에요.'; resBox.appendChild(mn);
    var h2 = el('div', 'liqh'); h2.textContent = '가격과 진입·청산 위치'; resBox.appendChild(h2);
    var pd = el('div', 'levchart'); pd.style.height = '360px'; resBox.appendChild(pd); var c2 = mkChart(pd, 360), cs = c2.addCandlestickSeries({ upColor: J.css('--up') || '#26a69a', downColor: J.css('--down') || '#ef5350', borderVisible: false, wickUpColor: J.css('--up') || '#26a69a', wickDownColor: J.css('--down') || '#ef5350' });
    cs.setData(d.t.map(function (t, k) { return { time: t, open: d.o[k], high: d.h[k], low: d.l[k], close: d.c[k] }; }).slice(si));
    var mk = r.mk.slice().sort(function (a, b) { return a.time - b.time; }); if (mk.length > 500) mk = mk.slice(mk.length - 500); mk = mk.concat(drawInds(c2, cs, d, si)).sort(function (a, b) { return a.time - b.time; }); if (mk.length > 800) mk = mk.slice(mk.length - 800); try { cs.setMarkers(mk); } catch (e) {} c2.timeScale().fitContent();
    var h3 = el('div', 'liqh'); h3.textContent = '거래 목록 (최근 40건)'; resBox.appendChild(h3);
    var tb = el('table', 'itbl'), hr = el('tr'); ['진입 시각', '방향', '진입가', '청산가', '손익', '이유'].forEach(function (x) { var th = el('th'); th.textContent = x; hr.appendChild(th); }); tb.appendChild(hr);
    r.trades.slice(-40).reverse().forEach(function (x) { var tr = el('tr'), c = function (v, k) { var td = el('td', k || ''); td.textContent = v; tr.appendChild(td); }; c(new Date(d.t[x.ei] * 1000).toLocaleString('ko-KR')); c(x.side > 0 ? '롱' : '숏', x.side > 0 ? 'up' : 'dn'); c(J.fmtPrice(CFG.sym, x.ep)); c(J.fmtPrice(CFG.sym, x.xp)); c(pc(x.pnl), cls(x.pnl)); c(x.reason); tb.appendChild(tr); });
    var wr = el('div', 'itwrap'); wr.appendChild(tb); resBox.appendChild(wr);
    var n = el('div', 'muted'); n.textContent = '가정: 신호는 봉 마감 뒤에 확인하고 다음 봉 시가로 체결해요. 수수료는 진입과 청산에 각각 적용돼요. 한 봉 안에서 손절과 익절이 같이 닿으면 손절이 먼저 난 것으로 봐요. 레버리지를 쓰면 손절이 없어도 (100÷배율)% 반대로 움직일 때 청산돼요. 슬리피지, 자금 조달비, 체결 지연은 반영하지 않아요. 과거에 잘 맞았다고 앞으로 맞는다는 보장은 없고, 설정을 여러 번 바꿔 가장 좋은 값만 고르면 과거에만 맞는 "과최적화"가 되기 쉬워요. 전반과 후반 손익이 크게 다르면 우연일 가능성이 커요.'; resBox.appendChild(n);
  }
  J.insight.register('lab', { label: '실험실', order: 70, mount: function (c) { box = el('div', 'inswrap'); c.appendChild(box); render(); }, onShow: function () { charts.forEach(function (ch) { try { ch.applyOptions({ width: ch.chartElement().parentNode.clientWidth }); } catch (e) {} }); } });
})();
