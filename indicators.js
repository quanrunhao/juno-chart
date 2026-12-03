/* 지표 모음: 계산식과 설정 정의. index.html 의 지표 창이 이 목록을 읽어서 쓴다.
   각 정의: label, group('overlay' 차트 위에 겹침 | 'sub' 아래 별도 영역), params(설정 칸), color(선 색 선택 가능 여부),
   name(ind) 이름, lines(ind) 그릴 선 목록 { color, kind('line'|'hist'|'points'), off(이동), calc(D) } */
(function () {
  'use strict';
  function nul(n) { var a = new Array(n); for (var i = 0; i < n; i++) a[i] = null; return a; }
  function memo(d, key, fn) { var m = d._m || (d._m = {}); return m[key] || (m[key] = fn()); }

  // ---------- 기본 계산 ----------
  function sma(v, p) {
    var n = v.length, o = nul(n), s = 0;
    for (var i = 0; i < n; i++) { s += v[i]; if (i >= p) s -= v[i - p]; if (i >= p - 1) o[i] = s / p; }
    return o;
  }
  function ema(v, p, rma) {
    var n = v.length, o = nul(n), k = 2 / (p + 1), s = 0, prev = 0;
    for (var i = 0; i < n; i++) {
      if (i < p) { s += v[i]; if (i === p - 1) { prev = s / p; o[i] = prev; } }
      else { prev = rma ? (prev * (p - 1) + v[i]) / p : v[i] * k + prev * (1 - k); o[i] = prev; }
    }
    return o;
  }
  function onValid(arr, fn) {                 // 앞부분이 비어 있는 배열에서 값이 시작되는 곳부터 계산
    var n = arr.length, s = -1, i;
    for (i = 0; i < n; i++) if (arr[i] != null) { s = i; break; }
    var o = nul(n); if (s < 0) return o;
    var r = fn(arr.slice(s)); for (i = 0; i < r.length; i++) o[s + i] = r[i];
    return o;
  }
  function rollMax(a, p) { var n = a.length, o = nul(n); for (var i = p - 1; i < n; i++) { var m = -Infinity; for (var j = i - p + 1; j <= i; j++) if (a[j] > m) m = a[j]; o[i] = m; } return o; }
  function rollMin(a, p) { var n = a.length, o = nul(n); for (var i = p - 1; i < n; i++) { var m = Infinity; for (var j = i - p + 1; j <= i; j++) if (a[j] < m) m = a[j]; o[i] = m; } return o; }
  function tr(d) {
    return memo(d, 'tr', function () {
      var n = d.c.length, o = new Array(n);
      for (var i = 0; i < n; i++) o[i] = i ? Math.max(d.h[i] - d.l[i], Math.abs(d.h[i] - d.c[i - 1]), Math.abs(d.l[i] - d.c[i - 1])) : d.h[i] - d.l[i];
      return o;
    });
  }
  function atr(d, p) { return memo(d, 'atr' + p, function () { return ema(tr(d), p, true); }); }

  // ---------- 지표별 계산 ----------
  function bb(d, p, m) {
    return memo(d, 'bb' + p + '_' + m, function () {
      var c = d.c, n = c.length, mid = sma(c, p), up = nul(n), lo = nul(n), s = 0, s2 = 0;
      for (var i = 0; i < n; i++) {
        s += c[i]; s2 += c[i] * c[i];
        if (i >= p) { s -= c[i - p]; s2 -= c[i - p] * c[i - p]; }
        if (i >= p - 1) { var mean = s / p, sd = Math.sqrt(Math.max(0, s2 / p - mean * mean)); up[i] = mean + m * sd; lo[i] = mean - m * sd; }
      }
      return { u: up, m: mid, l: lo };
    });
  }
  function vwap(d) {
    var n = d.c.length, o = nul(n), cv = 0, cvv = 0, key = null, tf = d.tf;
    for (var i = 0; i < n; i++) {
      var t = d.t[i], dt = new Date(t * 1000);
      var k = (tf === 'W') ? dt.getUTCFullYear() : (tf === 'D') ? dt.getUTCFullYear() * 12 + dt.getUTCMonth() : Math.floor(t / 86400);
      if (k !== key) { key = k; cv = 0; cvv = 0; }
      var tp = (d.h[i] + d.l[i] + d.c[i]) / 3; cv += d.v[i]; cvv += tp * d.v[i];
      o[i] = cv > 0 ? cvv / cv : tp;
    }
    return o;
  }
  function ichimoku(d, t, k, s) {
    return memo(d, 'ichi' + t + '_' + k + '_' + s, function () {
      var n = d.c.length, ht = rollMax(d.h, t), lt = rollMin(d.l, t), hk = rollMax(d.h, k), lk = rollMin(d.l, k), hs = rollMax(d.h, s), ls = rollMin(d.l, s);
      var ten = nul(n), kij = nul(n), a = nul(n), b = nul(n);
      for (var i = 0; i < n; i++) {
        if (ht[i] != null) ten[i] = (ht[i] + lt[i]) / 2;
        if (hk[i] != null) kij[i] = (hk[i] + lk[i]) / 2;
        if (ten[i] != null && kij[i] != null) a[i] = (ten[i] + kij[i]) / 2;
        if (hs[i] != null) b[i] = (hs[i] + ls[i]) / 2;
      }
      return { ten: ten, kij: kij, a: a, b: b };
    });
  }
  function supertrend(d, p, m) {
    return memo(d, 'st' + p + '_' + m, function () {
      var n = d.c.length, a = atr(d, p), v = nul(n), col = nul(n), fub = 0, flb = 0, dir = 1, started = false;
      for (var i = 0; i < n; i++) {
        if (a[i] == null) continue;
        var hl = (d.h[i] + d.l[i]) / 2, ub = hl + m * a[i], lb = hl - m * a[i];
        if (!started) { fub = ub; flb = lb; dir = d.c[i] >= hl ? 1 : -1; started = true; }
        else {
          var pc = d.c[i - 1];
          fub = (ub < fub || pc > fub) ? ub : fub;
          flb = (lb > flb || pc < flb) ? lb : flb;
          if (dir === 1 && d.c[i] < flb) dir = -1; else if (dir === -1 && d.c[i] > fub) dir = 1;
        }
        v[i] = dir === 1 ? flb : fub; col[i] = dir === 1 ? '#26a69a' : '#ef5350';
      }
      return { v: v, c: col };
    });
  }
  function psar(d, step, max) {
    return memo(d, 'sar' + step + '_' + max, function () {
      var n = d.c.length, v = nul(n), col = nul(n);
      if (n < 3) return { v: v, c: col };
      var up = d.c[1] >= d.c[0], sar = up ? d.l[0] : d.h[0], ep = up ? d.h[1] : d.l[1], af = step;
      for (var i = 2; i < n; i++) {
        sar = sar + af * (ep - sar);
        if (up) {
          sar = Math.min(sar, d.l[i - 1], d.l[i - 2]);
          if (d.l[i] < sar) { up = false; sar = ep; ep = d.l[i]; af = step; }
          else if (d.h[i] > ep) { ep = d.h[i]; af = Math.min(af + step, max); }
        } else {
          sar = Math.max(sar, d.h[i - 1], d.h[i - 2]);
          if (d.h[i] > sar) { up = true; sar = ep; ep = d.h[i]; af = step; }
          else if (d.l[i] < ep) { ep = d.l[i]; af = Math.min(af + step, max); }
        }
        v[i] = sar; col[i] = up ? '#26a69a' : '#ef5350';
      }
      return { v: v, c: col };
    });
  }
  function rsi(c, p) {
    var n = c.length, o = nul(n); if (n <= p) return o;
    var g = 0, l = 0, i, x;
    for (i = 1; i <= p; i++) { x = c[i] - c[i - 1]; if (x > 0) g += x; else l -= x; }
    g /= p; l /= p; o[p] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
    for (i = p + 1; i < n; i++) {
      x = c[i] - c[i - 1]; g = (g * (p - 1) + (x > 0 ? x : 0)) / p; l = (l * (p - 1) + (x < 0 ? -x : 0)) / p;
      o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
    }
    return o;
  }
  function macd(d, f, s, g) {
    return memo(d, 'macd' + f + '_' + s + '_' + g, function () {
      var n = d.c.length, ef = ema(d.c, f), es = ema(d.c, s), m = nul(n), i;
      for (i = 0; i < n; i++) if (ef[i] != null && es[i] != null) m[i] = ef[i] - es[i];
      var sg = onValid(m, function (x) { return ema(x, g); }), h = nul(n);
      for (i = 0; i < n; i++) if (m[i] != null && sg[i] != null) h[i] = m[i] - sg[i];
      return { m: m, s: sg, h: h };
    });
  }
  function stoch(d, k, sk, sd) {
    return memo(d, 'sto' + k + '_' + sk + '_' + sd, function () {
      var n = d.c.length, hh = rollMax(d.h, k), ll = rollMin(d.l, k), raw = nul(n);
      for (var i = 0; i < n; i++) if (hh[i] != null) raw[i] = hh[i] === ll[i] ? 50 : 100 * (d.c[i] - ll[i]) / (hh[i] - ll[i]);
      var K = onValid(raw, function (x) { return sma(x, sk); }), D = onValid(K, function (x) { return sma(x, sd); });
      return { k: K, d: D };
    });
  }
  function cci(d, p) {
    var n = d.c.length, tp = new Array(n), o = nul(n), i, j;
    for (i = 0; i < n; i++) tp[i] = (d.h[i] + d.l[i] + d.c[i]) / 3;
    var ma = sma(tp, p);
    for (i = p - 1; i < n; i++) { var md = 0; for (j = i - p + 1; j <= i; j++) md += Math.abs(tp[j] - ma[i]); md /= p; o[i] = md === 0 ? 0 : (tp[i] - ma[i]) / (0.015 * md); }
    return o;
  }
  function obv(d) {
    var n = d.c.length, o = new Array(n), s = 0;
    for (var i = 0; i < n; i++) { if (i) s += d.c[i] > d.c[i - 1] ? d.v[i] : d.c[i] < d.c[i - 1] ? -d.v[i] : 0; o[i] = s; }
    return o;
  }

  // ---------- 정의 ----------
  var UP = '#26a69a', DN = '#ef5350';
  function P(k, l, min, max, step, def) { return { k: k, l: l, min: min, max: max, step: step, def: def }; }
  var defs = {
    bb: { label: '볼린저 밴드', group: 'overlay', color: '#2196f3', params: [P('len', '기간', 2, 500, 1, 20), P('mult', '배수', 0.1, 10, 0.1, 2)],
      name: function (i) { return '볼린저밴드 ' + i.p.len + ' ' + i.p.mult; },
      lines: function (i) { var p = i.p; return [
        { color: i.color, calc: function (d) { return bb(d, p.len, p.mult).u; } },
        { color: '#f5a623', calc: function (d) { return bb(d, p.len, p.mult).m; } },
        { color: i.color, calc: function (d) { return bb(d, p.len, p.mult).l; } }]; } },
    vwap: { label: 'VWAP (거래량 가중 평균가)', group: 'overlay', color: '#00bcd4', params: [],
      name: function () { return 'VWAP'; }, lines: function (i) { return [{ color: i.color, calc: vwap }]; } },
    ichimoku: { label: '일목균형표', group: 'overlay', params: [P('t', '전환선', 1, 200, 1, 9), P('k', '기준선', 1, 200, 1, 26), P('s', '선행B', 1, 400, 1, 52), P('d', '이동', 0, 100, 1, 26)],
      name: function (i) { return '일목균형표 ' + [i.p.t, i.p.k, i.p.s, i.p.d].join(' '); },
      lines: function (i) { var p = i.p; return [
        { color: '#2962ff', calc: function (d) { return ichimoku(d, p.t, p.k, p.s).ten; } },
        { color: '#e91e63', calc: function (d) { return ichimoku(d, p.t, p.k, p.s).kij; } },
        { color: UP, off: p.d, calc: function (d) { return ichimoku(d, p.t, p.k, p.s).a; } },
        { color: DN, off: p.d, calc: function (d) { return ichimoku(d, p.t, p.k, p.s).b; } },
        { color: '#9c27b0', off: -p.d, calc: function (d) { return d.c; } }]; } },
    supertrend: { label: '슈퍼트렌드', group: 'overlay', params: [P('len', 'ATR 기간', 1, 200, 1, 10), P('mult', '배수', 0.1, 20, 0.1, 3)],
      name: function (i) { return '슈퍼트렌드 ' + i.p.len + ' ' + i.p.mult; },
      lines: function (i) { var p = i.p; return [{ color: UP, calc: function (d) { return supertrend(d, p.len, p.mult); } }]; } },
    psar: { label: '파라볼릭 SAR', group: 'overlay', params: [P('step', '시작', 0.001, 1, 0.01, 0.02), P('max', '최대', 0.01, 1, 0.01, 0.2)],
      name: function (i) { return '파라볼릭SAR ' + i.p.step + ' ' + i.p.max; },
      lines: function (i) { var p = i.p; return [{ color: UP, kind: 'points', calc: function (d) { return psar(d, p.step, p.max); } }]; } },
    donchian: { label: '돈치안 채널', group: 'overlay', color: '#03a9f4', params: [P('len', '기간', 2, 500, 1, 20)],
      name: function (i) { return '돈치안채널 ' + i.p.len; },
      lines: function (i) { var p = i.p; return [
        { color: i.color, calc: function (d) { return rollMax(d.h, p.len); } },
        { color: '#f5a623', calc: function (d) { var u = rollMax(d.h, p.len), l = rollMin(d.l, p.len); return u.map(function (x, k) { return x == null ? null : (x + l[k]) / 2; }); } },
        { color: i.color, calc: function (d) { return rollMin(d.l, p.len); } }]; } },
    rsi: { label: 'RSI', group: 'sub', color: '#9c27b0', params: [P('len', '기간', 2, 200, 1, 14)], levels: [30, 70], range: [0, 100],
      name: function (i) { return 'RSI ' + i.p.len; }, lines: function (i) { var p = i.p; return [{ color: i.color, calc: function (d) { return rsi(d.c, p.len); } }]; } },
    macd: { label: 'MACD', group: 'sub', params: [P('f', '단기', 1, 200, 1, 12), P('s', '장기', 2, 400, 1, 26), P('g', '시그널', 1, 100, 1, 9)], levels: [0],
      name: function (i) { return 'MACD ' + [i.p.f, i.p.s, i.p.g].join(' '); },
      lines: function (i) { var p = i.p; return [
        { color: UP, kind: 'hist', calc: function (d) { var h = macd(d, p.f, p.s, p.g).h; return { v: h, c: h.map(function (x, k) { return x == null ? null : (x >= 0 ? (k && h[k - 1] != null && x < h[k - 1] ? '#8fd3cb' : UP) : (k && h[k - 1] != null && x > h[k - 1] ? '#f5b1ae' : DN)); }) }; } },
        { color: '#2962ff', calc: function (d) { return macd(d, p.f, p.s, p.g).m; } },
        { color: '#ff9800', calc: function (d) { return macd(d, p.f, p.s, p.g).s; } }]; } },
    stoch: { label: '스토캐스틱', group: 'sub', params: [P('k', '%K 기간', 1, 200, 1, 14), P('sk', '%K 평활', 1, 50, 1, 3), P('sd', '%D 평활', 1, 50, 1, 3)], levels: [20, 80], range: [0, 100],
      name: function (i) { return '스토캐스틱 ' + [i.p.k, i.p.sk, i.p.sd].join(' '); },
      lines: function (i) { var p = i.p; return [
        { color: '#2962ff', calc: function (d) { return stoch(d, p.k, p.sk, p.sd).k; } },
        { color: '#ff9800', calc: function (d) { return stoch(d, p.k, p.sk, p.sd).d; } }]; } },
    cci: { label: 'CCI', group: 'sub', color: '#00bcd4', params: [P('len', '기간', 2, 300, 1, 20)], levels: [-100, 100],
      name: function (i) { return 'CCI ' + i.p.len; }, lines: function (i) { var p = i.p; return [{ color: i.color, calc: function (d) { return cci(d, p.len); } }]; } },
    atr: { label: 'ATR (평균 변동폭)', group: 'sub', color: '#ff5722', params: [P('len', '기간', 1, 200, 1, 14)],
      name: function (i) { return 'ATR ' + i.p.len; }, lines: function (i) { var p = i.p; return [{ color: i.color, calc: function (d) { return atr(d, p.len); } }]; } },
    obv: { label: 'OBV (누적 거래량)', group: 'sub', color: '#8bc34a', params: [],
      name: function () { return 'OBV'; }, lines: function (i) { return [{ color: i.color, calc: obv }]; } }
  };
  var order = ['bb', 'vwap', 'ichimoku', 'supertrend', 'psar', 'donchian', 'rsi', 'macd', 'stoch', 'cci', 'atr', 'obv'];
  window.JunoInd = { defs: defs, order: order, calc: { sma: sma, ema: ema, rsi: rsi, rollMax: rollMax, rollMin: rollMin, bb: bb, macd: macd, stoch: stoch, cci: cci, obv: obv, atr: atr, supertrend: supertrend, psar: psar, ichimoku: ichimoku, vwap: vwap } };
})();
