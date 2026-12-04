/* 내 지표: 직접 짠 짧은 자바스크립트로 지표를 만든다. 저장된 지표는 기본 지표처럼 추가/알림에 쓸 수 있다.
   코드에서 쓰는 값: open high low close volume time hl2 hlc3 ohlc4 (배열) / 함수: sma ema rma wma hma rsi stdev highest lowest sum change shift tr atr add sub mul div abs crossover crossunder calc / 그리기: plot(배열, 이름, 색) hline(값) */
(function () {
  'use strict';
  var J = window.Juno, JI = window.JunoInd, el = J.el;
  var LS = 'juno.custom';
  var specs = J.store(LS) || []; if (!Array.isArray(specs)) specs = [];
  var PAL = ['#f5a623', '#2962ff', '#e91e63', '#00bcd4', '#9c27b0', '#8bc34a'];
  var metaCache = {};

  // ---------- 계산 도구 ----------
  function nul(n) { var a = new Array(n); for (var i = 0; i < n; i++) a[i] = null; return a; }
  function isArr(x) { return Array.isArray(x); }
  function bin(f) {
    return function (a, b) {
      var n = isArr(a) ? a.length : isArr(b) ? b.length : 0, o = new Array(n);
      for (var i = 0; i < n; i++) { var x = isArr(a) ? a[i] : a, y = isArr(b) ? b[i] : b; o[i] = (x == null || y == null) ? null : f(x, y); }
      return o;
    };
  }
  var add = bin(function (x, y) { return x + y; }), sub = bin(function (x, y) { return x - y; }), mul = bin(function (x, y) { return x * y; });
  var div = bin(function (x, y) { return y === 0 ? null : x / y; });
  function map1(a, f) { return a.map(function (x) { return x == null ? null : f(x); }); }
  function onValid(arr, fn) {
    var n = arr.length, s = -1, i; for (i = 0; i < n; i++) if (arr[i] != null) { s = i; break; }
    var o = nul(n); if (s < 0) return o; var r = fn(arr.slice(s)); for (i = 0; i < r.length; i++) o[s + i] = r[i]; return o;
  }
  function makeLib(D) {
    var n = D.c.length, lib = {};
    lib.sma = function (a, p) { return onValid(a, function (x) { return J.MA_FN.sma(x, p); }); };
    lib.ema = function (a, p) { return onValid(a, function (x) { return J.MA_FN.ema(x, p); }); };
    lib.rma = function (a, p) { return onValid(a, function (x) { return J.MA_FN.smma(x, p); }); };
    lib.wma = function (a, p) { return onValid(a, function (x) { return J.MA_FN.wma(x, p); }); };
    lib.hma = function (a, p) { return onValid(a, function (x) { return J.MA_FN.hma(x, p); }); };
    lib.rsi = function (a, p) { return onValid(a, function (x) { return JI.calc.rsi(x, p); }); };
    lib.highest = function (a, p) { return onValid(a, function (x) { return JI.calc.rollMax(x, p); }); };
    lib.lowest = function (a, p) { return onValid(a, function (x) { return JI.calc.rollMin(x, p); }); };
    lib.sum = function (a, p) { var o = nul(a.length), s = 0, c = 0; for (var i = 0; i < a.length; i++) { s += a[i] == null ? 0 : a[i]; c += a[i] == null ? 0 : 1; if (i >= p) { var q = a[i - p]; s -= q == null ? 0 : q; c -= q == null ? 0 : 1; } if (i >= p - 1 && c === p) o[i] = s; } return o; };
    lib.stdev = function (a, p) { var o = nul(a.length); for (var i = p - 1; i < a.length; i++) { var m = 0, ok = true, j; for (j = i - p + 1; j <= i; j++) { if (a[j] == null) { ok = false; break; } m += a[j]; } if (!ok) continue; m /= p; var v = 0; for (j = i - p + 1; j <= i; j++) v += (a[j] - m) * (a[j] - m); o[i] = Math.sqrt(v / p); } return o; };
    lib.change = function (a, p) { p = p || 1; var o = nul(a.length); for (var i = p; i < a.length; i++) if (a[i] != null && a[i - p] != null) o[i] = a[i] - a[i - p]; return o; };
    lib.shift = function (a, p) { var o = nul(a.length); for (var i = 0; i < a.length; i++) { var j = i - p; o[i] = j >= 0 && j < a.length ? a[j] : null; } return o; };
    lib.vwma = function (a, p) { var o = nul(n); for (var i = p - 1; i < n; i++) { var s = 0, v = 0; for (var j = i - p + 1; j <= i; j++) { s += a[j] * D.v[j]; v += D.v[j]; } o[i] = v > 0 ? s / v : null; } return o; };
    lib.tr = function () { return JI.calc.atr ? trArr(D) : nul(n); };
    lib.atr = function (p) { return lib.rma(trArr(D), p || 14); };
    lib.add = add; lib.sub = sub; lib.mul = mul; lib.div = div;
    lib.abs = function (a) { return map1(a, Math.abs); };
    lib.crossover = function (a, b) { var o = nul(n); for (var i = 1; i < n; i++) { var x = isArr(a) ? a[i] : a, y = isArr(b) ? b[i] : b, px = isArr(a) ? a[i - 1] : a, py = isArr(b) ? b[i - 1] : b; if (x != null && y != null && px != null && py != null) o[i] = (px <= py && x > y) ? 1 : 0; } return o; };
    lib.crossunder = function (a, b) { return lib.crossover(b, a); };
    lib.calc = function (fn) { var o = new Array(n); for (var i = 0; i < n; i++) { var v = fn(i); o[i] = (v == null || !isFinite(v)) ? null : v; } return o; };
    return lib;
  }
  function trArr(D) { var n = D.c.length, o = new Array(n); for (var i = 0; i < n; i++) o[i] = i ? Math.max(D.h[i] - D.l[i], Math.abs(D.h[i] - D.c[i - 1]), Math.abs(D.l[i] - D.c[i - 1])) : D.h[i] - D.l[i]; return o; }

  function normalize(code) {
    var c = String(code || '').trim();
    if (!c) return '';
    if (!/\bplot\s*\(/.test(c) && !/\breturn\b/.test(c)) c = 'return ' + c.replace(/;\s*$/, '');
    return c;
  }
  // 코드를 실행해서 { plots:[{v,name,color}], hlines:[...] } 를 돌려준다. 오류가 나면 throw
  function run(code, D) {
    var plots = [], hl = [], lib = makeLib(D), n = D.c.length, i;
    var hl2 = new Array(n), hlc3 = new Array(n), ohlc4 = new Array(n);
    for (i = 0; i < n; i++) { hl2[i] = (D.h[i] + D.l[i]) / 2; hlc3[i] = (D.h[i] + D.l[i] + D.c[i]) / 3; ohlc4[i] = (D.o[i] + D.h[i] + D.l[i] + D.c[i]) / 4; }
    function plot(v, name, color) {
      if (!isArr(v)) throw new Error('plot()에는 배열(예: sma(close, 20))을 넣어야 합니다.');
      if (v.length !== n) throw new Error('plot()에 넣은 배열의 길이가 맞지 않습니다.');
      plots.push({ v: v.map(function (x) { return x == null || !isFinite(x) ? null : x; }), name: name || ('선 ' + (plots.length + 1)), color: color || null });
    }
    function hline(v) { if (isFinite(v)) hl.push(+v); }
    var names = Object.keys(lib), args = ['open', 'high', 'low', 'close', 'volume', 'time', 'hl2', 'hlc3', 'ohlc4', 'plot', 'hline'].concat(names);
    var vals = [D.o, D.h, D.l, D.c, D.v, D.t, hl2, hlc3, ohlc4, plot, hline].concat(names.map(function (k) { return lib[k]; }));
    var f = new Function(args.join(','), '"use strict";\n' + normalize(code));
    var ret = f.apply(null, vals);
    if (!plots.length && isArr(ret)) plot(ret, '값');
    if (!plots.length) throw new Error('그릴 선이 없습니다. plot(sma(close, 20))처럼 plot()을 쓰거나, 배열을 return 하세요.');
    return { plots: plots, hlines: hl };
  }
  function fakeD() {
    var n = 160, c = [], h = [], l = [], o = [], v = [], t = [], px = 100;
    for (var i = 0; i < n; i++) { var op = px; px += Math.sin(i / 7) * 2 + Math.cos(i / 3); c.push(px); o.push(op); h.push(Math.max(op, px) + 1); l.push(Math.min(op, px) - 1); v.push(100 + (i * 37) % 50); t.push(1700000000 + i * 3600); }
    return { c: c, o: o, h: h, l: l, v: v, t: t, tf: '60' };
  }
  function metaOf(spec) {
    var ck = spec.key + '|' + spec.code;
    if (metaCache[ck]) return metaCache[ck];
    var m;
    try { var r = run(spec.code, fakeD()); m = { ok: true, plots: r.plots.map(function (p) { return { name: p.name, color: p.color }; }), hlines: r.hlines }; }
    catch (e) { m = { ok: false, err: e.message || String(e), plots: [{ name: '값', color: null }], hlines: [] }; }
    return (metaCache[ck] = m);
  }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
  function calcAll(spec, D) {
    var mk = 'cu' + spec.key + hash(spec.code), m = D._m || (D._m = {});
    if (m[mk]) return m[mk];
    var res;
    try { res = run(spec.code, D); } catch (e) { var n = D.c.length, z = []; for (var i = 0; i < n; i++) z.push(null); res = { plots: [{ v: z }], hlines: [], err: e.message }; }
    return (m[mk] = res);
  }

  // ---------- 지표 목록(JunoInd)에 등록 ----------
  function defOf(spec) {
    return {
      label: spec.name, group: spec.group === 'sub' ? 'sub' : 'overlay', color: spec.color || PAL[0], params: [], custom: true,
      get levels() { return metaOf(spec).hlines; },
      name: function () { return spec.name; },
      lines: function (ind) {
        var meta = metaOf(spec);
        return meta.plots.map(function (pl, i) {
          return { color: pl.color || (i === 0 ? (ind.color || spec.color || PAL[0]) : PAL[i % PAL.length]),
            calc: function (D) { var r = calcAll(spec, D); return r.plots[i] ? r.plots[i].v : r.plots[0].v; } };
        });
      }
    };
  }
  function register(spec) { if (JI) JI.defs[spec.key] = defOf(spec); }
  function persist() { J.store(LS, specs); }
  specs.forEach(register);

  function get(key) { for (var i = 0; i < specs.length; i++) if (specs[i].key === key) return specs[i]; return null; }
  function save(spec) {
    var old = get(spec.key);
    if (old) { old.name = spec.name; old.group = spec.group; old.code = spec.code; old.color = spec.color; spec = old; } else specs.push(spec);
    register(spec); persist(); J.emit('custom');
  }
  function remove(key) {
    specs = specs.filter(function (s) { return s.key !== key; }); if (JI) delete JI.defs[key]; persist();
    J.state.panels.forEach(function (p) { p.ind = (p.ind || []).filter(function (i) { return i.type !== key; }); });
    J.saveState(); J.emit('custom');
  }

  // ---------- 편집 화면 ----------
  var EXAMPLES = [
    ['선택해서 예시 불러오기…', null],
    ['이동평균 한 줄 (겹치기)', { group: 'overlay', code: "plot(sma(close, 50), '50선', '#f5a623')" }],
    ['이동평균 두 개 (겹치기)', { group: 'overlay', code: "plot(ema(close, 20), '20선', '#f5a623');\nplot(ema(close, 60), '60선', '#e91e63');" }],
    ['두 이동평균 차이 (아래 칸)', { group: 'sub', code: "plot(sub(ema(close, 12), ema(close, 26)), '차이', '#2962ff');\nhline(0);" }],
    ['거래량이 평균의 몇 배 (아래 칸)', { group: 'sub', code: "plot(div(volume, sma(volume, 20)), '거래량 배수', '#8bc34a');\nhline(1);\nhline(2);" }],
    ['한 줄로 계산해서 쓰는 방법', { group: 'sub', code: "// calc(i => ...) 로 봉마다 직접 계산할 수 있습니다. i는 몇 번째 봉인지입니다.\nplot(calc(i => (close[i] - open[i]) / open[i] * 100), '봉 등락 %', '#e91e63');\nhline(0);" }]
  ];
  var HELP = [
    '<b>값(배열)</b>: open(시가) high(고가) low(저가) close(종가) volume(거래량) time(시간) hl2 hlc3 ohlc4',
    '<b>이동평균 등</b>: sma(값, 기간) ema wma hma rma rsi stdev(표준편차) highest(기간 최고) lowest(기간 최저) sum change(변화량) shift(값, 몇 봉 뒤로) vwma(값, 기간) atr(기간) tr()',
    '<b>계산</b>: 배열끼리는 + - 대신 add(a, b) sub(a, b) mul(a, b) div(a, b)를 씁니다. 숫자와 섞어도 됩니다. 예) sub(close, sma(close, 20))',
    '<b>봉마다 직접 계산</b>: calc(i => close[i] * 2 - open[i])',
    '<b>돌파 신호</b>: crossover(a, b)는 a가 b를 위로 뚫은 봉에 1, 아니면 0. crossunder는 반대.',
    '<b>그리기</b>: plot(배열, \'이름\', \'#색\')을 여러 번 쓸 수 있습니다. 기준선은 hline(값)입니다. 맨 앞에 return 없이 식 하나만 써도 됩니다. 예) sma(close, 20)'
  ];
  function lab(t, e) { var l = el('label', '', t + ' '); l.appendChild(e); return l; }

  function edit(spec) {
    var box = J.$('ind'); box.innerHTML = '';
    var isNew = !spec; spec = spec || { key: 'cu_' + Date.now().toString(36), name: '', group: 'overlay', code: '', color: PAL[0] };
    var head = el('div', 'ih', isNew ? '내 지표 만들기' : '내 지표 고치기'); head.appendChild(el('span', 'sp'));
    var body = el('div', 'ib');
    var warn = el('div', 'muted', '직접 짠 코드나 믿을 수 있는 코드만 넣으세요. 코드는 이 사이트 안에서 그대로 실행됩니다.');
    var name = el('input', 'sinp'); name.type = 'text'; name.placeholder = '지표 이름 (예: 내 이동평균)'; name.value = spec.name; name.maxLength = 30;
    var grp = el('select', 'ssel'); [['overlay', '차트 위에 겹치기'], ['sub', '아래 별도 칸']].forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; grp.appendChild(op); }); grp.value = spec.group;
    var col = el('input'); col.type = 'color'; col.value = spec.color || PAL[0];
    var ex = el('select', 'ssel'); EXAMPLES.forEach(function (e, i) { var op = el('option', '', e[0]); op.value = i; ex.appendChild(op); });
    var ta = el('textarea', 'sinp'); ta.rows = 9; ta.spellcheck = false; ta.value = spec.code; ta.placeholder = "예) sma(close, 20)\n\n여러 줄도 됩니다.\nplot(sma(close, 20), '20선');";
    ta.style.cssText = 'width:100%;box-sizing:border-box;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px;line-height:1.45;tab-size:2';
    ta.addEventListener('keydown', function (e) { if (e.key === 'Tab') { e.preventDefault(); var s = ta.selectionStart; ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(ta.selectionEnd); ta.selectionStart = ta.selectionEnd = s + 2; } });
    ex.onchange = function () { var e = EXAMPLES[+ex.value][1]; if (!e) return; ta.value = e.code; grp.value = e.group; if (!name.value) name.value = EXAMPLES[+ex.value][0].replace(/\s*\(.*\)/, ''); ex.value = 0; };
    var help = el('details'); help.appendChild(el('summary', '', '쓸 수 있는 값과 함수 보기')); var hl = el('div', 'muted'); hl.innerHTML = HELP.join('<br><br>'); hl.style.lineHeight = '1.6'; help.appendChild(hl);
    var err = el('div'); err.style.cssText = 'color:var(--down);font-size:12.5px;white-space:pre-wrap';
    var row = el('div', 'frm'); row.appendChild(lab('위치', grp)); row.appendChild(lab('색', col));
    var btns = el('div', 'frm');
    var ok = el('button', 'sbtn pri', isNew ? '저장하고 차트에 추가' : '저장'); ok.type = 'button';
    var cancel = el('button', 'sbtn', '취소'); cancel.type = 'button';
    cancel.onclick = function () { J.renderInd(); };
    ok.onclick = function () {
      var nm = name.value.trim(); if (!nm) { err.textContent = '이름을 입력해 주세요.'; return; }
      var test = { key: spec.key, code: ta.value, name: nm, group: grp.value, color: col.value };
      if (!ta.value.trim()) { err.textContent = '코드를 입력해 주세요.'; return; }
      delete metaCache[test.key + '|' + test.code];
      var m = metaOf(test);
      if (!m.ok) { err.textContent = '코드에 문제가 있습니다.\n' + m.err; return; }
      save(test); J.refreshInd();
      if (isNew) J.addIndicator(test.key); else J.renderInd();
    };
    btns.appendChild(ok); btns.appendChild(cancel);
    if (!isNew) { var del = el('button', 'sbtn danger', '이 지표 삭제'); del.type = 'button'; del.onclick = function () { if (confirm('"' + spec.name + '" 지표를 삭제할까요? 차트에 넣어둔 것도 모두 사라집니다.')) { remove(spec.key); J.refreshInd(); } }; btns.appendChild(del); }
    [warn, lab('이름', name), row, lab('예시', ex), ta, help, err, btns].forEach(function (n) { body.appendChild(n); });
    box.appendChild(head); box.appendChild(body);
  }

  J.Custom = { specs: function () { return specs; }, get: get, edit: edit, meta: function (key) { var s = get(key); return s ? metaOf(s) : null; },
    // 알림용: 봉 데이터 D = {o,h,l,c,v,t,tf} → 선 배열들
    calc: function (key, D) { var s = get(key); return s ? calcAll(s, D).plots.map(function (p) { return p.v; }) : null; } };
  if (J.refreshInd) J.refreshInd();
})();
