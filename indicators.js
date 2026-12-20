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

  // ---------- 거래량 가중 밴드 (원작: Uptrick "Volume Weighted Bands", CC BY-SA 4.0 · © Uptrick 의 Pine 스크립트를 옮긴 것) ----------
  function vwmaA(c, v, p) {
    var n = c.length, o = nul(n), sv = 0, scv = 0;
    for (var i = 0; i < n; i++) { sv += v[i]; scv += c[i] * v[i]; if (i >= p) { sv -= v[i - p]; scv -= c[i - p] * v[i - p]; } if (i >= p - 1 && sv > 0) o[i] = scv / sv; }
    return o;
  }
  function stdevA(a, p) {
    var n = a.length, o = nul(n);
    for (var i = p - 1; i < n; i++) {
      var m = 0, ok = true, j;
      for (j = i - p + 1; j <= i; j++) { if (a[j] == null) { ok = false; break; } m += a[j]; }
      if (!ok) continue; m /= p; var q = 0;
      for (j = i - p + 1; j <= i; j++) q += (a[j] - m) * (a[j] - m);
      o[i] = Math.sqrt(q / p);
    }
    return o;
  }
  // ---------- 지그제그 (ATR 기반 추세 전환 + 중간값 EMA 선) ----------
  function zigzag(d, P) {
    return memo(d, 'zz' + [P.len, P.mult, P.sm].join('_'), function () {
      var n = d.c.length, a = atr(d, P.len), tr = new Array(n), LL = null, HH = null, trend = 1, i;
      for (i = 0; i < n; i++) {
        if (LL == null) LL = d.l[i]; if (HH == null) HH = d.h[i];
        if (a[i] != null) {
          if (trend > 0) { if (d.h[i] >= HH) HH = d.h[i]; else if (d.l[i] < HH - a[i] * P.mult) { trend = -1; LL = d.l[i]; } }
          else { if (d.l[i] <= LL) LL = d.l[i]; else if (d.h[i] > LL + a[i] * P.mult) { trend = 1; HH = d.h[i]; } }
        }
        tr[i] = trend;
      }
      var hl = d.h.map(function (h, k) { return (h + d.l[k]) / 2; }), line = ema(hl, P.sm);
      return { tr: tr, line: line, cols: tr.map(function (t) { return t === 1 ? '#00ff84' : '#ff0000'; }) };
    });
  }
  function vwb(d, P) {
    return memo(d, 'vwb' + [P.len, P.smooth, P.mult, P.atrLen, P.tp, P.tpz, P.bb, P.bbc, P.sig].join('_'), function () {
      var n = d.c.length, i, vw = vwmaA(d.c, d.v, P.len), em = ema(d.c, P.len), raw = nul(n);
      for (i = 0; i < n; i++) if (vw[i] != null && em[i] != null) raw[i] = (vw[i] + em[i]) / 2;
      var tl = onValid(raw, function (x) { return ema(x, P.smooth); }), a = atr(d, P.atrLen), up = nul(n), lo = nul(n), st = new Array(n), cur = 0;
      for (i = 0; i < n; i++) {
        if (tl[i] != null && a[i] != null) { up[i] = tl[i] + a[i] * P.mult; lo[i] = tl[i] - a[i] * P.mult; if (d.c[i] > up[i]) cur = 1; else if (d.c[i] < lo[i]) cur = -1; }
        st[i] = cur;
      }
      var mk = [], mode = 0;
      if (P.sig) {
        for (i = 1; i < n; i++) {
          if (up[i] == null || up[i - 1] == null) continue;
          if (d.c[i] > up[i] && d.c[i - 1] <= up[i - 1] && mode !== 1) { mode = 1; mk.push({ i: i, pos: 'below', shape: 'arrowUp', color: BULL, text: '상승' }); }
          if (d.c[i] < lo[i] && d.c[i - 1] >= lo[i - 1] && mode !== -1) { mode = -1; mk.push({ i: i, pos: 'above', shape: 'arrowDown', color: BEAR, text: '하락' }); }
        }
      }
      if (P.tp) {
        var dist = nul(n); for (i = 0; i < n; i++) if (tl[i] != null) dist[i] = d.c[i] - tl[i];
        var mean = onValid(dist, function (x) { return sma(x, P.len); }), sd = onValid(dist, function (x) { return stdevA(x, P.len); });
        var rs = onValid(rsi(d.c, 14), function (x) { return ema(x, 7); }), canBear = true, canBull = true;
        for (i = 1; i < n; i++) {
          if (rs[i] == null || rs[i - 1] == null || mean[i] == null || !sd[i]) continue;
          var z = (dist[i] - mean[i]) / sd[i], slope = rs[i] - rs[i - 1];
          if (st[i] === 1 && z > P.tpz && rs[i] > 70 && slope < 0 && canBear) { mk.push({ i: i, pos: 'above', shape: 'circle', color: BEAR, text: 'X' }); canBear = false; }
          if (st[i] === -1 && z < -P.tpz && rs[i] < 30 && slope > 0 && canBull) { mk.push({ i: i, pos: 'below', shape: 'circle', color: BULL, text: 'X' }); canBull = false; }
          if (rs[i] < 70) canBear = true;
          if (rs[i] > 30) canBull = true;
        }
      }
      if (P.bb) {
        var last = -1e9;
        for (i = 0; i < n; i++) {
          if (up[i] == null) continue;
          var can = i - last > P.bbc;
          if (can && st[i] === 1 && d.l[i] <= lo[i] && d.c[i] > lo[i]) { mk.push({ i: i, pos: 'below', shape: 'arrowUp', color: BULL, text: '↑' }); last = i; }
          if (can && st[i] === -1 && d.h[i] >= up[i] && d.c[i] < up[i]) { mk.push({ i: i, pos: 'above', shape: 'arrowDown', color: BEAR, text: '↓' }); last = i; }
        }
      }
      mk.sort(function (x, y) { return x.i - y.i; });
      return { tl: tl, up: up, lo: lo, st: st, mk: mk };
    });
  }
  var BULL = '#5cf0d7', BEAR = '#b32ac3', NEUT = 'rgba(128,128,128,0.55)';
  function stColor(st, alpha) {
    return st === 1 ? 'rgba(92,240,215,' + alpha + ')' : st === -1 ? 'rgba(179,42,195,' + alpha + ')' : 'rgba(128,128,128,' + (alpha * 0.6).toFixed(2) + ')';
  }
  function vwbLine(d, P, arrName, alpha) {
    var r = vwb(d, P), arr = r[arrName];
    return { v: arr, c: arr.map(function (x, i) { return x == null ? null : stColor(r.st[i], alpha); }) };
  }

  // ---------- 헐 이동평균 밴드 ----------
  function wma(v, p) {
    var n = v.length, o = nul(n), den = p * (p + 1) / 2;
    for (var i = p - 1; i < n; i++) { var s = 0; for (var j = 0; j < p; j++) s += v[i - j] * (p - j); o[i] = s / den; }
    return o;
  }
  function hma(v, p) {
    var h = Math.max(1, Math.floor(p / 2)), sq = Math.max(1, Math.round(Math.sqrt(p))), a = wma(v, h), b = wma(v, p), n = v.length, raw = nul(n);
    for (var i = 0; i < n; i++) if (a[i] != null && b[i] != null) raw[i] = 2 * a[i] - b[i];
    return onValid(raw, function (x) { return wma(x, sq); });
  }
  var HB_UP = '#7bc86c', HB_DN = '#e06c6c';
  function hullBand(d, P) {
    return memo(d, 'hb' + [P.type, P.len, P.shift].join('_'), function () {
      var n = d.c.length, ma = P.type === 1 ? ema(d.c, P.len) : P.type === 2 ? wma(d.c, P.len) : P.type === 3 ? sma(d.c, P.len) : hma(d.c, P.len), sh = nul(n), dir = new Array(n), i, cur = 0;
      for (i = 0; i < n; i++) { if (i >= P.shift) sh[i] = ma[i - P.shift]; if (ma[i] != null && sh[i] != null) { if (ma[i] > sh[i]) cur = 1; else if (ma[i] < sh[i]) cur = -1; } dir[i] = (ma[i] != null && sh[i] != null) ? cur : 0; }
      var mk = [];
      for (i = 1; i < n; i++) if (dir[i] && dir[i - 1] && dir[i] !== dir[i - 1] && P.sig) mk.push(dir[i] > 0 ? { i: i, pos: 'below', shape: 'circle', color: HB_UP, text: '' } : { i: i, pos: 'above', shape: 'circle', color: HB_DN, text: '' });
      return { ma: ma, sh: sh, dir: dir, mk: mk };
    });
  }
  function hbLine(d, P, k) { var r = hullBand(d, P); return { v: r[k], c: r[k].map(function (x, i) { return x == null ? null : r.dir[i] > 0 ? HB_UP : r.dir[i] < 0 ? HB_DN : null; }) }; }


  // 적응형 구름대: 종가가 한 방향으로 곧게 움직일수록 빨리, 흔들릴수록 느리게 따라가는 평균 (고저 평균 ± 평균 봉 폭의 절반)
  // 4시간·1시간 선만 사용. 값은 실제 차트 비교로 맞춘 근사치이며 원본 공식과 같다고 확인된 것은 아님.
  var AD_CFG = { 240: { mode: 'erp3', n: 20, fast: 12, slow: 1200, wl: 100, m: 1.0, need: 1600 }, 60: { mode: 'kama', n: 60, fast: 6, slow: 200, wl: 100, m: 0.8, need: 800 } };
  function adaptBand(hb, c) {
    var N = hb.length, up = new Array(N), lo = new Array(N), i, y = null, a, er, dsum, cs = [0], w = null, aw = 2 / (c.wl + 1);
    var f = 2 / (c.fast + 1), s = 2 / (c.slow + 1);
    for (i = 1; i < N; i++) cs.push(cs[i - 1] + Math.abs(hb[i].c - hb[i - 1].c));
    for (i = 0; i < N; i++) {
      var x = (hb[i].h + hb[i].l) / 2, rg = hb[i].h - hb[i].l;
      if (y == null) { y = x; w = rg; } else {
        w += aw * (rg - w);
        er = 0; if (i >= c.n) { dsum = cs[i] - cs[i - c.n]; er = dsum > 0 ? Math.abs(hb[i].c - hb[i - c.n].c) / dsum : 0; }
        a = c.mode === 'kama' ? Math.pow(er * (f - s) + s, 2) : s + (f - s) * er * er * er;
        y += a * (x - y);
      }
      up[i] = y + c.m * w / 2; lo[i] = y - c.m * w / 2;
    }
    return { h: up, l: lo };
  }

  // 다른 시간대(5분·15분·1시간·4시간) 봉을 거래소에서 따로 받아 둔다 (차트의 봉이 더 길어도 구름대가 끝까지 그려지도록)
  var HTF = { ver: 0, m: {}, keep: {} };
  var BYB = [1, 3, 5, 15, 30, 60, 120, 240, 360, 720, 1440, 10080];
  function htfGet(sym, mins, d, len) {
    var b = 1, i;
    if (BYB.indexOf(mins) >= 0) return htfRaw(sym, mins, d, len);
    for (i = BYB.length - 1; i >= 0; i--) if (BYB[i] < mins && mins % BYB[i] === 0) { b = BYB[i]; break; }
    var raw = htfRaw(sym, b, d, Math.ceil(len * mins / b));
    if (!raw) return null;
    var key = sym + '|' + mins + '|agg', c = HTF.m[key];
    if (c && c.n === raw.length && c.last === raw[raw.length - 1].t && c.l0 === raw[0].t && c.h === raw[raw.length - 1].h) return c.bars;
    var out = [], tf = mins * 60, cur = null;
    raw.forEach(function (r) {
      var k = Math.floor(r.t / tf) * tf;
      if (!cur || cur.t !== k) { cur = { t: k, h: r.h, l: r.l, c: r.c }; out.push(cur); } else { if (r.h > cur.h) cur.h = r.h; if (r.l < cur.l) cur.l = r.l; cur.c = r.c; }
    });
    HTF.m[key] = { n: raw.length, last: raw[raw.length - 1].t, l0: raw[0].t, h: raw[raw.length - 1].h, bars: out };
    return out;
  }
  function htfRaw(sym, mins, d, len) {
    var J = window.Juno; if (!J || !J.Api || !sym) return null;
    var key = sym + '|' + mins, st = HTF.m[key] || (HTF.m[key] = { bars: [], busy: false, done: false, pages: 0, at: 0 });
    var need = d.t[0] - len * mins * 60 * 1.3, now = Date.now();
    function page(end) {
      st.busy = true;
      var url = J.REST + '/kline?category=linear&symbol=' + sym + '&interval=' + (mins === 1440 ? 'D' : mins === 10080 ? 'W' : mins) + '&limit=1000' + (end ? '&end=' + end : '');
      J.Api.get(url, end ? 0 : 20000).then(function (j) {
        var arr = (j.retCode === 0 ? j.result.list : []).map(function (r) { return { t: Math.floor(+r[0] / 1000), h: +r[2], l: +r[3], c: +r[4] }; }).reverse();
        if (!arr.length || arr.length < 1000) st.done = true;
        if (end) st.bars = arr.filter(function (b) { return !st.bars.length || b.t < st.bars[0].t; }).concat(st.bars); else if (!st.bars.length) st.bars = arr; else { var lt = arr.length ? arr[0].t : 0; st.bars = st.bars.filter(function (b) { return b.t < lt; }).concat(arr); }
        st.pages++; st.busy = false; st.at = Date.now(); HTF.ver++; if (window.JunoInd.refresh) window.JunoInd.refresh();
      }).catch(function () { st.busy = false; st.at = Date.now(); st.fail = (st.fail || 0) + 1; });
    }
    if (st.fail >= 3 && now - st.at > 30000) st.fail = 0;
    if (!st.busy && (st.fail || 0) < 3) {
      if (!st.bars.length) page(0);
      else if (st.bars[0].t > need && !st.done && st.pages < 16) page(st.bars[0].t * 1000 - 1);
      else if (now - st.at > 60000) { page(0); }
    }
    return st.bars.length ? st.bars : null;
  }

  // ---------- ATH BASE (구름대 + 고래 표시) ----------
  // 구름대 = 5분·15분·1시간·4시간 봉의 고가 평균선·저가 평균선을 지금 차트 위에 겹쳐 그린 것 (고가·저가의 지수 이동평균 한 쌍, 직접 설계)
  var AB_COL = ['#43d17a', '#f0a030', '#3fb7e8', '#c05be0', '#ffffff'];
  function athBase(d, P) {
    return memo(d, 'ab' + [d.sym, HTF.ver, P.m1, P.m2, P.m3, P.m4, P.l1, P.l2, P.l3, P.l4, P.ad, P.wc, P.wl, P.smo, P.hold, P.vl, P.vm, P.sig, P.wh].join('_'), function () {
      var n = d.c.length, i, j, mins = [P.m1, P.m2, P.m3, P.m4], sec = Infinity;
      for (i = Math.max(1, n - 8); i < n; i++) sec = Math.min(sec, d.t[i] - d.t[i - 1]);
      if (!isFinite(sec)) sec = 60;
      var A = [], B = [], mid = [];
      mins.forEach(function (m) {
        var tf = m * 60, a = nul(n), b = nul(n), md = nul(n);
        var LN = [P.l1, P.l2, P.l3, P.l4][mins.indexOf(m)] || 20, ac = (P.ad == null || P.ad) ? AD_CFG[m] : null, hb = htfGet(d.sym, m, d, ac ? ac.need : LN), kp = d.sym + '|k' + mins.indexOf(m);
        if (hb) HTF.keep[kp] = hb; else hb = HTF.keep[kp] || null;
        if (hb) {
          var ab = ac ? adaptBand(hb, ac) : null;
          var h2 = ab ? ab.h : ema(hb.map(function (r) { return r.h; }), LN), l2 = ab ? ab.l : ema(hb.map(function (r) { return r.l; }), LN), q = 0;
          for (i = 0; i < n; i++) {
            while (q + 1 < hb.length && hb[q + 1].t <= d.t[i]) q++;
            if (hb[q].t > d.t[i]) continue;
            if (P.smo) {
              if (q < 2 || h2[q - 2] == null || l2[q - 2] == null || h2[q - 1] == null || l2[q - 1] == null) continue;
              var f = Math.min(1, Math.max(0, (d.t[i] - hb[q].t) / (m * 60)));
              a[i] = h2[q - 2] + (h2[q - 1] - h2[q - 2]) * f; b[i] = l2[q - 2] + (l2[q - 1] - l2[q - 2]) * f; md[i] = (a[i] + b[i]) / 2;
            } else if (h2[q] != null && l2[q] != null) { a[i] = h2[q]; b[i] = l2[q]; md[i] = (a[i] + b[i]) / 2; }
          }
        } else if (tf >= sec - 1) {
          var idx = new Array(n), H = [], L = [], C = [], key = null, di = -1;
          for (i = 0; i < n; i++) {
            var kk = Math.floor(d.t[i] / tf);
            if (tf <= sec + 1) { di = i; H.push(d.h[i]); L.push(d.l[i]); C.push(d.c[i]); }
            else if (kk !== key) { key = kk; di++; H.push(d.h[i]); L.push(d.l[i]); C.push(d.c[i]); }
            else { if (d.h[i] > H[di]) H[di] = d.h[i]; if (d.l[i] < L[di]) L[di] = d.l[i]; C[di] = d.c[i]; }
            idx[i] = di;
          }
          var hh = ema(H, LN), ll = ema(L, LN);
          for (i = 0; i < n; i++) {
            j = idx[i];
            if (hh[j] != null && ll[j] != null) { a[i] = hh[j]; b[i] = ll[j]; md[i] = (a[i] + b[i]) / 2; }
          }
        }
        A.push(a); B.push(b); mid.push(md);
      });
      var st = new Array(n), mk = [], cur = null, cand = 0, cnt = 0, hold = Math.max(1, P.hold || 1);
      for (i = 0; i < n; i++) {
        var m = [mid[0][i], mid[1][i], mid[2][i], mid[3][i]];
        if (m.some(function (x) { return x == null; })) { st[i] = 0; continue; }
        var up = 0, dn = 0;
        for (var x1 = 0; x1 < 4; x1++) for (var x2 = x1 + 1; x2 < 4; x2++) { if (m[x1] > m[x2]) up++; else if (m[x1] < m[x2]) dn++; }
        var raw = up >= 5 ? 1 : dn >= 5 ? -1 : 0;
        if (cur == null) { cur = raw; cand = raw; cnt = 0; }
        else if (raw !== cur) { if (raw === cand) cnt++; else { cand = raw; cnt = 1; } if (cnt >= hold) { cur = raw; cnt = 0; } }
        else cnt = 0;
        st[i] = cur;
      }
      if (P.sig) {
        var prev = 0;
        for (i = 0; i < n; i++) {
          if (st[i] !== 0 && st[i] !== prev && prev !== 0) mk.push(st[i] > 0 ? { i: i, pos: 'below', shape: 'arrowUp', color: '#43d17a', text: '정배열' } : { i: i, pos: 'above', shape: 'arrowDown', color: '#e06c6c', text: '역배열' });
          if (st[i] !== 0) prev = st[i];
        }
      }
      if (P.wh) {
        var vm = sma(d.v, P.vl);
        for (i = P.vl; i < n; i++) if (vm[i - 1] != null && d.v[i] > vm[i - 1] * P.vm) mk.push(d.c[i] >= d.o[i] ? { i: i, pos: 'below', shape: 'square', color: '#43d17a', text: '' } : { i: i, pos: 'above', shape: 'square', color: '#ff4fd8', text: '' });
      }
      if (P.wc == null || P.wc) {   // 흰 구름대: 1분봉 고가·저가의 지수 이동평균 한 쌍 (시간봉은 추정, 정배열 판정에는 쓰지 않음)
        var wa = nul(n), wb = nul(n), wm = nul(n), WL = P.wl || 1000, w1 = htfGet(d.sym, 1, d, WL);
        if (w1) {
          var wh2 = ema(w1.map(function (r) { return r.h; }), WL), wl2 = ema(w1.map(function (r) { return r.l; }), WL), wq = 0;
          for (i = 0; i < n; i++) {
            while (wq + 1 < w1.length && w1[wq + 1].t <= d.t[i]) wq++;
            if (w1[wq].t > d.t[i]) continue;
            if (wh2[wq] != null && wl2[wq] != null) { wa[i] = wh2[wq]; wb[i] = wl2[wq]; wm[i] = (wa[i] + wb[i]) / 2; }
          }
        }
        A.push(wa); B.push(wb); mid.push(wm);
      }
      mk.sort(function (x, y) { return x.i - y.i; });
      return { A: A, B: B, M: mid, st: st, mk: mk };
    });
  }

  // ---------- 장세 비율 (Juno Bot 원 그래프를 시간순으로) ----------
  var RG_KEYS = ['panicSell', 'downOne', 'down', 'range', 'up', 'upOne', 'panicBuy'], RG_NAME = { panicSell: '패닉셀', downOne: '하락 원웨이', down: '하락장', range: '횡보장', up: '상승장', upOne: '상승 원웨이', panicBuy: '패닉바이' }, rgCache = {};
  function regime(d) {                       // 엔진 계산은 무거워서(1700봉 ≈ 60ms) 같은 데이터면 4초 동안 재사용
    var B = window.JunoBot, n = d.c.length; if (!B || !B.analyse || n < 60) return null;
    var key = d.sym + '|' + d.tf + '|' + n + '|' + d.t[0], c = rgCache[key], now = Date.now();
    if (c && now - c.at < 4000) return c.r;
    var r = null; try { r = B.analyse({ t: d.t, o: d.o, h: d.h, l: d.l, c: d.c, v: d.v }, B.defaults()); } catch (e) { r = null; }
    var ks = Object.keys(rgCache); if (ks.length > 8) rgCache = {};
    rgCache[key] = { at: now, r: r }; return r;
  }
  function rgStack(d, k) {                   // k번째까지 누적한 비율(%) — 아래부터 쌓아 올리면 원 그래프를 펼친 모양
    return memo(d, 'rgs', function () {
      var r = regime(d), n = d.c.length, out = [], i, j, s; for (j = 0; j <= RG_KEYS.length; j++) out.push(nul(n));
      if (!r) return out;
      for (i = 0; i < n; i++) { s = 0; out[0][i] = 0; for (j = 0; j < RG_KEYS.length; j++) { var w = r.W[RG_KEYS[j]][i]; s += (w > 0 ? w : 0) * 100; out[j + 1][i] = s; } }
      return out;
    })[k];
  }
  function rgShare(d, key) { var r = regime(d), n = d.c.length, o = nul(n); if (!r) return o; for (var i = 0; i < n; i++) { var w = r.W[key][i]; o[i] = w > 0 ? w * 100 : 0; } return o; }
  function rgTop(d) {                         // 가장 큰 조각(지금 장세)의 비율과 그 색
    return memo(d, 'rgt', function () {
      var r = regime(d), n = d.c.length, v = nul(n), c = nul(n), B = window.JunoBot; if (!r) return { v: v, c: c };
      for (var i = 0; i < n; i++) { var best = null, bw = 0; for (var j = 0; j < RG_KEYS.length; j++) { var w = r.W[RG_KEYS[j]][i]; if (w > bw) { bw = w; best = RG_KEYS[j]; } } if (best) { v[i] = bw * 100; c[i] = B.LABELS[best].color; } }
      return { v: v, c: c };
    });
  }
  // 상단 차트 위에 그리는 원 그래프 + 지금 장세 글자 (그리는 곳: index.html drawIndWidgets)
  function rgPie(ctx, pl, ind, P) {
    var B = window.JunoBot, data = P.data, n = data ? data.length : 0, i, p = ind.p || {}; if (!B || n < 60) return;
    var D = { t: new Array(n), o: new Array(n), h: new Array(n), l: new Array(n), c: new Array(n), v: new Array(n), tf: P.cfg.tf, sym: P.cfg.s };
    for (i = 0; i < n; i++) { D.t[i] = data[i].time; D.o[i] = data[i].open; D.h[i] = data[i].high; D.l[i] = data[i].low; D.c[i] = data[i].close; D.v[i] = data[i].volume; }
    var r = regime(D); if (!r) return;
    i = n - 1; var hov = false;
    if (p.hover !== 0 && (P.mouse || P.hovT != null)) { try { var t = P.mouse ? P.chart.timeScale().coordinateToTime(P.mouse.x) : P.hovT; if (t != null) { var lo = 0, hi = n - 1; while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (D.t[mid] <= t) lo = mid; else hi = mid - 1; } if (D.t[lo] <= t) { i = lo; hov = i !== n - 1; } } } catch (e) {} }
    var size = Math.max(50, Math.min(220, p.size || 96)), R = size / 2, cx, cy, M = 14, top = 58, pos = p.pos || 0, a = -Math.PI / 2, lab = r.labels[i], k, w;
    cx = (pos === 1 || pos === 3) ? M + R : pl.w - M - R; cy = (pos === 2 || pos === 3) ? pl.h - 70 - R : top + R;
    var bg = (getComputedStyle(document.documentElement).getPropertyValue('--bg') || '#111').trim() || '#111';
    ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    ctx.lineWidth = R * 0.44; ctx.lineCap = 'butt';
    for (k = 0; k < RG_KEYS.length; k++) { w = r.W[RG_KEYS[k]][i]; if (!(w > 0)) continue; ctx.beginPath(); ctx.strokeStyle = rgColor(RG_KEYS[k]); ctx.arc(cx, cy, R * 0.78, a, a + w * Math.PI * 2); ctx.stroke(); a += w * Math.PI * 2; }
    var nm = lab && B.LABELS[lab] ? B.LABELS[lab].name : '판정 없음', pc = lab && r.W[lab] ? Math.round(r.W[lab][i] * 100) : null, col = lab && B.LABELS[lab] ? rgColor(lab) : '#888';
    var dt = new Date(D.t[i] * 1000), head = hov ? (dt.getMonth() + 1) + '/' + dt.getDate() + ' ' + ('0' + dt.getHours()).slice(-2) + ':' + ('0' + dt.getMinutes()).slice(-2) + ' 장세' : '지금 장세';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.strokeStyle = bg; ctx.lineWidth = 4;
    ctx.font = '11px sans-serif'; ctx.fillStyle = (getComputedStyle(document.documentElement).getPropertyValue('--pastel').trim() === '2') ? '#A8DADC' : '#7E8A97'; ctx.strokeText(head, cx, cy + R + 14); ctx.fillText(head, cx, cy + R + 14);
    ctx.font = 'bold 14px sans-serif'; ctx.fillStyle = col; var tx = nm + (pc != null ? ' ' + pc + '%' : ''); ctx.strokeText(tx, cx, cy + R + 32); ctx.fillText(tx, cx, cy + R + 32);
    ctx.restore();
  }
  // ---------- 1시간 RSI 과매도·과매수 말풍선 (어떤 분봉에서도 같은 1시간 RSI 기준) ----------
  var R1 = {}, R1_BASE = [15, 30, 60, 240], R1_NAME = ['15분', '30분', '1시간', '4시간'];   // 종목·기준 봉별 저장소 { bars:[{time,high,low,close}], at, busy, ep, epKey }
  function r1Load(sym, bm, full) {
    var J = window.Juno, st = R1[sym + '|' + bm] || (R1[sym + '|' + bm] = { bars: [], at: 0, busy: false }); if (!J || !J.Api || st.busy) return;
    st.busy = true;
    var pages = full ? 4 : 1, got = [], end = null;
    (function next(k) {
      var url = J.REST + '/kline?category=linear&symbol=' + sym + '&interval=' + bm + '&limit=' + (full ? 1000 : 200) + (end ? '&end=' + end : '');
      J.Api.get(url, 0).then(function (j) {
        if (j.retCode !== 0 || !j.result || !j.result.list || !j.result.list.length) throw new Error('x');
        j.result.list.forEach(function (r) { got.push({ time: Math.floor(+r[0] / 1000), high: +r[2], low: +r[3], close: +r[4] }); });
        end = +j.result.list[j.result.list.length - 1][0] - 1;
        if (k + 1 < pages) next(k + 1); else done();
      }).catch(function () { done(); });
    })(0);
    function done() {
      var m = {}, i; st.bars.forEach(function (b) { m[b.time] = b; }); got.forEach(function (b) { m[b.time] = b; });
      st.bars = Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return a.time - b.time; });
      st.at = Date.now(); st.busy = false; st.epKey = ''; st.full = st.full || full; if (J.Draw) J.Draw.ver++;
    }
  }
  function r1Episodes(st, p, lastT, lastC) {   // 연속으로 기준을 넘은 시간들을 한 덩어리(에피소드)로 묶고, 가장 깊은 값을 대표로 쓴다
    var key = [st.bars.length, st.at, lastT, lastC, p.len, p.lo, p.hi].join('|'); if (st.epKey === key) return st.ep;
    var cl = st.bars.map(function (b) { return b.close; }), i, ep = [];
    if (lastT != null && st.bars.length && lastT >= st.bars[st.bars.length - 1].time) cl[cl.length - 1] = lastC;   // 진행 중인 시간봉은 차트의 최신 종가로
    var rs = rsi(cl, p.len), run = null;
    function flush() { if (run) { ep.push({ ty: run.ty, t: st.bars[run.i].time, v: Math.round(run.v) }); run = null; } }
    for (i = 0; i < rs.length; i++) {
      var r = rs[i], ty = r == null ? null : r <= p.lo ? 'os' : r >= p.hi ? 'ob' : null;
      if (!ty) { flush(); continue; }
      if (run && run.ty !== ty) flush();
      if (!run) run = { ty: ty, i: i, v: r }; else if (ty === 'os' ? r < run.v : r > run.v) { run.i = i; run.v = r; }
    }
    flush(); st.ep = ep; st.epKey = key; return ep;
  }
  // 실시간 방식(리페인트 없음): 각 캔들이 닫힌 그 순간의 "그 시간 RSI"를 계산해, 기준선 안으로 처음 들어온 캔들에 말풍선을 붙인다.
  // 이후에 더 깊어져도 말풍선은 움직이지 않고, 값은 처음 들어온 순간의 RSI다.
  function r1Live(st, p, data, ivl, liveClose, BS) {
    BS = BS || 3600;
    var bars = st.bars, m = bars.length, cl = bars.map(function (b) { return b.close; }), len = p.len, n = data.length, i, k, idx = {}, out = [];
    if (liveClose != null) cl[m - 1] = liveClose;
    bars.forEach(function (b, j) { idx[b.time] = j; });
    var g = nul(m), l = nul(m), sg = 0, sl = 0, x;               // 시간마다 마감 후 평균 상승·하락(와일더)
    if (m <= len) return out;
    for (i = 1; i <= len; i++) { x = cl[i] - cl[i - 1]; if (x > 0) sg += x; else sl -= x; }
    g[len] = sg / len; l[len] = sl / len;
    for (i = len + 1; i < m; i++) { x = cl[i] - cl[i - 1]; g[i] = (g[i - 1] * (len - 1) + (x > 0 ? x : 0)) / len; l[i] = (l[i - 1] * (len - 1) + (x < 0 ? -x : 0)) / len; }
    function r(gg, ll) { return ll === 0 ? 100 : 100 - 100 / (1 + gg / ll); }
    var S = [];                                                    // {k, r}: 캔들 위치와 그 순간의 1시간 RSI
    if (ivl <= BS) {
      for (k = 0; k < n; k++) {
        var h = idx[Math.floor(data[k].time / BS) * BS]; if (h == null || h < len + 1) continue;
        var ch = data[k].close - cl[h - 1];
        S.push({ k: k, r: r((g[h - 1] * (len - 1) + (ch > 0 ? ch : 0)) / len, (l[h - 1] * (len - 1) + (ch < 0 ? -ch : 0)) / len) });
      }
    } else {
      var lo = 0;
      for (i = len; i < m; i++) {
        var t = bars[i].time; while (lo < n && data[lo].time + ivl <= t) lo++; if (lo >= n) break; if (data[lo].time > t) continue;
        S.push({ k: lo, r: r(g[i], l[i]) });
      }
    }
    var inOs = false, inOb = false, last = {};
    S.forEach(function (q) {
      if (q.r <= p.lo) { if (!inOs) { inOs = true; if (!last['os' + q.k]) { last['os' + q.k] = 1; out.push({ idx: q.k, ty: 'os', v: Math.round(q.r) }); } } } else inOs = false;
      if (q.r >= p.hi) { if (!inOb) { inOb = true; if (!last['ob' + q.k]) { last['ob' + q.k] = 1; out.push({ idx: q.k, ty: 'ob', v: Math.round(q.r) }); } } } else inOb = false;
    });
    return out;
  }
  // 다이버전스: 기준 봉 RSI의 피벗(좌우 L봉 중 가장 낮은/높은 점)이 확정된 뒤(오른쪽 L봉이 닫힌 뒤) 직전 피벗과 비교한다.
  // 상승: 가격 저점은 더 낮아졌는데 RSI 저점은 더 높음 / 하락: 가격 고점은 더 높아졌는데 RSI 고점은 더 낮음.
  // 마감된 봉만 쓰므로(진행 중인 봉 제외) 한 번 뜬 신호는 사라지거나 옮겨 가지 않는다. 대신 피벗이 확정되는 L봉 뒤에야 보인다.
  function r1Div(st, p) {
    var key = [st.bars.length, st.at, p.len, p.dl, p.dg, p.dd].join('|'); if (st.dvKey === key) return st.dv;
    var bars = st.bars, m = bars.length - 1, out = [], L = p.dl, i, j;    // 마지막(진행 중) 봉은 뺀다
    st.dvKey = key; st.dv = out; if (m < p.len + 2 * L + 2) return out;
    var cl = []; for (i = 0; i < m; i++) cl.push(bars[i].close);
    var rs = rsi(cl, p.len), pl = null, ph = null;
    for (i = p.len + L; i < m - L; i++) {
      var lowP = true, highP = true; if (rs[i] == null) continue;
      for (j = i - L; j <= i + L; j++) { if (j === i || rs[j] == null) continue; if (j < i ? rs[j] <= rs[i] : rs[j] < rs[i]) lowP = false; if (j < i ? rs[j] >= rs[i] : rs[j] > rs[i]) highP = false; }
      if (lowP) { if (pl && i - pl.i <= p.dg && bars[i].low < bars[pl.i].low && rs[i] - rs[pl.i] >= p.dd) out.push({ ty: 'bull', a: pl.i, b: i, pa: bars[pl.i].low, pb: bars[i].low, va: Math.round(rs[pl.i]), vb: Math.round(rs[i]), conf: bars[i + L].time + (bars[1].time - bars[0].time) }); pl = { i: i }; }
      if (highP) { if (ph && i - ph.i <= p.dg && bars[i].high > bars[ph.i].high && rs[ph.i] - rs[i] >= p.dd) out.push({ ty: 'bear', a: ph.i, b: i, pa: bars[ph.i].high, pb: bars[i].high, va: Math.round(rs[ph.i]), vb: Math.round(rs[i]), conf: bars[i + L].time + (bars[1].time - bars[0].time) }); ph = { i: i }; }
    }
    return out;
  }
  function r1Draw(ctx, pl, ind, P) {
    var p = { len: ind.p.len || 14, lo: ind.p.lo == null ? 20 : ind.p.lo, hi: ind.p.hi == null ? 80 : ind.p.hi }, sym = P.cfg.s, data = P.data, n = data ? data.length : 0; if (!n) return;
    var bi = ind.p.base == null ? 2 : Math.max(0, Math.min(3, ind.p.base)), bm = R1_BASE[bi], BS = bm * 60, tag = bi === 2 ? '' : '(' + R1_NAME[bi] + ')';
    var st = R1[sym + '|' + bm] || (R1[sym + '|' + bm] = { bars: [], at: 0, busy: false });
    if (!st.bars.length || (!st.full && !st.busy)) { r1Load(sym, bm, true); if (!st.bars.length) return; }
    else if (Date.now() - st.at > 30000) r1Load(sym, bm, false);
    var lastBar = st.bars[st.bars.length - 1], hourOfLast = Math.floor(data[n - 1].time / BS) * BS, ivl = P.ivl(), out = [];
    if ((ind.p.mode || 0) === 0) out = r1Live(st, p, data, ivl, hourOfLast === lastBar.time ? data[n - 1].close : null, BS);
    else {
      var eps = r1Episodes(st, p, hourOfLast === lastBar.time ? lastBar.time : null, data[n - 1].close), placed = {};
      eps.forEach(function (e) {
        var idx = -1, lo = 0, hi = n - 1, k;
        while (lo < hi) { var mid = (lo + hi) >> 1; if (data[mid].time < e.t) lo = mid + 1; else hi = mid; }
        if (ivl < BS) { var best = -1; for (k = lo; k < n && data[k].time < e.t + BS; k++) { if (best < 0 || (e.ty === 'os' ? data[k].low < data[best].low : data[k].high > data[best].high)) best = k; } idx = best; }
        else { idx = data[lo] && data[lo].time === e.t ? lo : (lo > 0 && data[lo - 1].time <= e.t && e.t < data[lo - 1].time + ivl ? lo - 1 : -1); }
        if (idx < 0) return;
        var key = idx + e.ty, q = placed[key]; if (q) { if (e.ty === 'os' ? e.v < q.v : e.v > q.v) q.v = e.v; return; }
        placed[key] = { idx: idx, ty: e.ty, v: e.v }; out.push(placed[key]);
      });
    }
    ctx.save(); ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    out.forEach(function (o) {
      var b = data[o.idx], x = P.timeToX(b.time); if (x == null || x < -70 || x > pl.w + 70) return;
      var y = P.pToY(o.ty === 'os' ? b.low : b.high); if (y == null) return;
      var txt = 'RSI' + tag + ' ' + (o.ty === 'os' ? '과매도 ' : '과매수 ') + o.v, w = ctx.measureText(txt).width + 14, h = 20, gap = 7, col = o.ty === 'os' ? '#089981' : '#f23645';
      var by = o.ty === 'os' ? y + gap : y - gap - h, bx = Math.max(2, Math.min(pl.w - w - 2, x - w / 2));
      ctx.fillStyle = col; ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, w, h, 6); else ctx.rect(bx, by, w, h);
      ctx.fill();
      ctx.beginPath();   // 말풍선 꼬리(캔들 쪽을 가리킴)
      if (o.ty === 'os') { ctx.moveTo(x - 5, by); ctx.lineTo(x + 5, by); ctx.lineTo(x, by - 6); } else { ctx.moveTo(x - 5, by + h); ctx.lineTo(x + 5, by + h); ctx.lineTo(x, by + h + 6); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(txt, bx + w / 2, by + h / 2 + 0.5);
    });
    // 다이버전스 (상승·하락을 따로 켜고 끔)
    var dvU = ind.p.dvu == null ? 1 : ind.p.dvu, dvD = ind.p.dvd == null ? 1 : ind.p.dvd;
    if (dvU || dvD) {
      var dp = { len: p.len, dl: ind.p.dl || 5, dg: ind.p.dg || 40, dd: ind.p.dd == null ? 2 : ind.p.dd }, dvs = r1Div(st, dp), half = BS / 2;
      dvs.forEach(function (d) {
        if (d.ty === 'bull' ? !dvU : !dvD) return;
        var bu = d.ty === 'bull', col = bu ? '#2962ff' : '#ff9800', x1 = P.timeToX(st.bars[d.a].time + half), x2 = P.timeToX(st.bars[d.b].time + half), y1 = P.pToY(d.pa), y2 = P.pToY(d.pb);
        if (x1 == null || x2 == null || y1 == null || y2 == null || x2 < -90 || x1 > pl.w + 90) return;
        ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.6; ctx.setLineDash([5, 3]);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(x1, y1, 3, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(x2, y2, 3, 0, 7); ctx.fill();
        var txt = 'RSI' + tag + (bu ? ' 상승 다이버전스 ' : ' 하락 다이버전스 ') + d.va + '→' + d.vb, w = ctx.measureText(txt).width + 14, h = 20, bx = Math.max(2, Math.min(pl.w - w - 2, x2 - w / 2)), by = bu ? y2 + 32 : y2 - 32 - h;
        ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; w = ctx.measureText(txt).width + 14; bx = Math.max(2, Math.min(pl.w - w - 2, x2 - w / 2));
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, w, h, 6); else ctx.rect(bx, by, w, h); ctx.fill();
        ctx.beginPath(); if (bu) { ctx.moveTo(x2 - 5, by); ctx.lineTo(x2 + 5, by); ctx.lineTo(x2, by - 6); } else { ctx.moveTo(x2 - 5, by + h); ctx.lineTo(x2 + 5, by + h); ctx.lineTo(x2, by + h + 6); } ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(txt, bx + w / 2, by + h / 2 + 0.5); ctx.restore();
      });
    }
    ctx.restore();
  }
  var RG_MARINE = { panicSell: '#E63946', downOne: '#E63946', down: '#F08A92', range: '#457B9D', up: '#A8DADC', upOne: '#A8DADC', panicBuy: '#F1FAEE', none: '#2F5D7C' };
  var RG_PASTEL = { panicSell: '#B35254', downOne: '#D87F81', down: '#EAB595', range: '#ABB6C8', up: '#9FCAA3', upOne: '#6FAF7B', panicBuy: '#5D7599', none: '#C9C0B0' };
  function rgColor(k) {
    var pastel = ''; try { pastel = getComputedStyle(document.documentElement).getPropertyValue('--pastel').trim(); } catch (e) {}
    if (pastel === '2' && RG_MARINE[k]) return RG_MARINE[k];
    if (pastel === '1' && RG_PASTEL[k]) return RG_PASTEL[k];
    var B = window.JunoBot; return B && B.LABELS && B.LABELS[k] ? B.LABELS[k].color : '#888';
  }

  // ---------- 정의 ----------
  var _pst = ''; try { _pst = getComputedStyle(document.documentElement).getPropertyValue('--pastel').trim(); } catch (e) {}
  var UP = _pst === '2' ? '#A8DADC' : _pst === '1' ? '#9FCAA3' : '#26a69a', DN = _pst === '2' ? '#E63946' : _pst === '1' ? '#D87F81' : '#ef5350';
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
    ribbon: { label: '리본', group: 'overlay', color: '#ff5252',
      params: [P('a', '선1 (SMA)', 1, 1000, 1, 20), P('b', '선2 (SMA)', 1, 1000, 1, 50), P('c', '선3 (VWMA, 거래량 가중)', 1, 1000, 1, 100), P('e', '선4 (SMA)', 1, 1000, 1, 200)],
      name: function (i) { return '리본 SMA ' + i.p.a + ' SMA ' + i.p.b + ' VWMA ' + i.p.c + ' SMA ' + i.p.e; },
      lines: function (i) { var p = i.p; return [
        { color: '#ff5252', calc: function (d) { return sma(d.c, p.a); } },
        { color: '#ffb300', calc: function (d) { return sma(d.c, p.b); } },
        { color: '#26c6da', calc: function (d) { return vwmaA(d.c, d.v, p.c); } },
        { color: '#7e57c2', calc: function (d) { return sma(d.c, p.e); } }]; } },
    zigzag: { label: '지그제그', group: 'overlay', color: '#00ff84',
      params: [P('len', 'ATR 기간', 1, 200, 1, 14), P('mult', 'ATR 배수', 0.1, 50, 0.1, 5), P('sm', '선 부드러움 (EMA 길이)', 1, 500, 1, 50), P('barc', '캔들 색칠(1 켬,0 끔)', 0, 1, 1, 1)],
      name: function (i) { return '지그제그 ' + [i.p.len, i.p.mult, i.p.sm].join(' '); },
      barColors: function (ind, d) { return ind.p.barc ? zigzag(d, ind.p).cols : null; },
      lines: function (i) { var p = i.p; return [{ color: '#00ff84', w: 3, calc: function (d) { var r = zigzag(d, p); return { v: r.line, c: r.cols }; } }]; } },
    vwb: { label: '거래량 가중 밴드', group: 'overlay', color: '#5cf0d7',
      params: [P('len', '추세 길이', 1, 500, 1, 24), P('smooth', '추가 평활', 1, 200, 1, 14), P('mult', '밴드 폭(ATR 배수)', 0.1, 10, 0.1, 1.0), P('atrLen', 'ATR 기간', 1, 200, 1, 14),
        P('mode', '표시(0 밴드,1 단일,2 선만)', 0, 2, 1, 0), P('sig', '상승/하락 신호(1 켬,0 끔)', 0, 1, 1, 1), P('barc', '캔들 색칠(1 켬,0 끔)', 0, 1, 1, 1),
        P('tp', '익절 신호 X(1 켬,0 끔)', 0, 1, 1, 0), P('tpz', '익절 기준(Z값)', 0.1, 10, 0.1, 2.0), P('bb', '재진입 신호(1 켬,0 끔)', 0, 1, 1, 0), P('bbc', '재진입 대기 봉', 1, 100, 1, 5)],
      name: function (i) { return '거래량 가중 밴드 ' + [i.p.len, i.p.smooth, i.p.mult].join(' '); },
      barColors: function (ind, d) { if (!ind.p.barc) return null; var r = vwb(d, ind.p); return r.st.map(function (s) { return s === 1 ? BULL : s === -1 ? BEAR : null; }); },
      markers: function (ind, d) { return vwb(d, ind.p).mk; },
      lines: function (i) {
        var p = i.p, out = [];
        if (p.mode === 1) {
          return [{ color: BULL, calc: function (d) { var r = vwb(d, p); var v = r.st.map(function (s, k) { return s === 1 ? r.lo[k] : s === -1 ? r.up[k] : null; }); return { v: v, c: v.map(function (x, k) { return x == null ? null : stColor(r.st[k], 0.8); }) }; } }];
        }
        if (p.mode === 0) {
          out.push({ color: BULL, calc: function (d) { return vwbLine(d, p, 'up', 0.45); } });
          out.push({ color: BULL, calc: function (d) { return vwbLine(d, p, 'lo', 0.45); } });
        }
        out.push({ color: BULL, calc: function (d) { return vwbLine(d, p, 'tl', 1); } });
        return out;
      } },
    hullband: { label: '헐 이동평균 밴드 (오르면 초록·내리면 빨강)', group: 'overlay', color: '#7bc86c',
      params: [P('type', '이동평균 종류', 0, 3, 1, 0), P('len', '기간', 2, 1000, 1, 55), P('shift', '밴드 폭(몇 봉 전과 비교)', 1, 50, 1, 3), P('sig', '추세 전환 점 표시', 0, 1, 1, 1)],
      name: function (i) { return ['헐', 'EMA', 'WMA', 'SMA'][i.p.type] + ' 밴드 ' + i.p.len + ' ' + i.p.shift; },
      markers: function (ind, d) { return hullBand(d, ind.p).mk; },
      lines: function (i) { var p = i.p; return [{ color: HB_UP, calc: function (d) { return hbLine(d, p, 'ma'); } }, { color: HB_UP, calc: function (d) { return hbLine(d, p, 'sh'); } }]; } },
    athbase: { label: '멀티 타임프레임 구름대 (5분·15분·1시간·4시간·흰색 + 고래 표시)', group: 'overlay', color: '#43d17a',
      params: [P('m1', '초록 구름대 (분봉)', 1, 1440, 1, 5), P('m2', '주황 구름대 (분봉)', 1, 1440, 1, 15), P('m3', '파랑 구름대 (분봉)', 1, 1440, 1, 60), P('m4', '보라 구름대 (분봉)', 1, 1440, 1, 240),
        P('l1', '초록 길이(5분봉 개수)', 2, 2000, 1, 1120), P('l2', '주황 길이(15분봉 개수)', 2, 2000, 1, 700), P('l3', '파랑 길이(1시간봉 개수, 적응형이 켜져 있으면 무시)', 2, 1000, 1, 366), P('l4', '보라 길이(4시간봉 개수, 적응형이 켜져 있으면 무시)', 2, 600, 1, 180), P('ad', '4시간·1시간 구름대를 적응형 평균으로 (끄면 이전 방식)', 0, 1, 1, 1), P('wc', '흰 구름대 (1분봉)', 0, 1, 1, 1), P('wl', '흰 구름대 길이(1분봉 개수)', 2, 3000, 1, 1000), P('smo', '부드럽게 보기 (계단을 이어 줌, 선이 한 봉 늦게 따라옴)', 0, 1, 1, 1), P('one', '중심선 1개만 보기 (끄면 위아래 띠)', 0, 1, 1, 0), P('hold', '정배열/역배열 인정까지 필요한 봉 수 (클수록 덜 흔들림)', 1, 100, 1, 6),
        P('sig', '정배열/역배열 전환 표시', 0, 1, 1, 1), P('wh', '고래(거래량 폭증) 표시', 0, 1, 1, 1), P('vl', '평균 거래량 기간', 2, 200, 1, 20), P('vm', '폭증 기준(평균의 몇 배)', 1, 20, 0.1, 5)],
      name: function (i) { return '구름대 ' + [i.p.m1, i.p.m2, i.p.m3, i.p.m4].join('/'); },
      markers: function (ind, d) { return athBase(d, ind.p).mk; },
      lines: function (i) {
        var p = i.p, out = [];
        [0, 1, 2, 3, 4].forEach(function (k) {
          if (k === 4 && p.wc != null && !p.wc) return;
          if (p.one) { out.push({ color: AB_COL[k], calc: function (d) { return athBase(d, p).M[k]; } }); return; }
          out.push({ color: AB_COL[k], calc: function (d) { return athBase(d, p).A[k]; } });
          out.push({ color: AB_COL[k], calc: function (d) { return athBase(d, p).B[k]; } });
        });
        return out;
      } },
    regime: { label: '장세 비율 (주노봇 원 그래프)', group: 'sub', range: [0, 100], levels: [50], color: '#ff7a59', params: [P('mode', '보기(0 쌓기,1 주도 장세 막대,2 7개 선)', 0, 2, 1, 0)],
      name: function (i) { return '장세 비율 ' + ['(쌓기)', '(주도 장세)', '(선)'][i.p.mode || 0]; },
      lines: function (i) {
        var m = i.p.mode || 0, out = [], k;
        if (m === 1) return [{ color: '#ff7a59', kind: 'hist', calc: function (d) { return rgTop(d); } }];
        if (m === 2) { RG_KEYS.forEach(function (key) { out.push({ color: rgColor(key), calc: function (d) { return rgShare(d, key); } }); }); return out; }
        for (k = 0; k <= RG_KEYS.length; k++) (function (kk) { out.push({ color: kk ? rgColor(RG_KEYS[kk - 1]) : '#555b6b', calc: function (d) { return rgStack(d, kk); } }); })(k);
        return out;
      } },
    regimepie: { label: '장세 원 그래프 (주노봇, 차트 위에 표시)', group: 'overlay', color: '#ff7a59', draw: rgPie,
      params: [P('size', '원 크기(px)', 50, 220, 2, 96), P('pos', '위치(0 오른쪽 위,1 왼쪽 위,2 오른쪽 아래,3 왼쪽 아래)', 0, 3, 1, 0), P('hover', '마우스 올린 봉의 장세 보기(1 켬,0 끔)', 0, 1, 1, 1)],
      name: function () { return '장세 원 그래프'; }, lines: function () { return []; } },
    rsimark: { label: 'RSI 과매도·과매수 말풍선 (15분·30분·1시간·4시간 RSI, 모든 분봉 공통)', group: 'overlay', color: '#089981', draw: r1Draw,
      params: [P('len', 'RSI 기간', 2, 100, 1, 14), P('lo', '과매도 기준(이하)', 1, 49, 1, 20), P('hi', '과매수 기준(이상)', 51, 99, 1, 80), P('mode', '방식(0 실시간·리페인트 없음, 1 극점으로 정리·사후)', 0, 1, 1, 0), P('base', 'RSI 기준 봉(0 15분,1 30분,2 1시간,3 4시간)', 0, 3, 1, 2), P('dvu', '상승 다이버전스 표시(1 켬,0 끔)', 0, 1, 1, 1), P('dvd', '하락 다이버전스 표시(1 켬,0 끔)', 0, 1, 1, 1), P('dl', '다이버전스 피벗 폭(좌우 몇 봉)', 2, 20, 1, 5), P('dg', '두 피벗 사이 최대 간격(봉)', 5, 200, 1, 40), P('dd', '두 RSI 최소 차이', 0, 30, 1, 2)],
      name: function (i) { return R1_NAME[i.p.base == null ? 2 : i.p.base] + ' RSI 말풍선·다이버전스 ' + i.p.len + ' ' + i.p.lo + '/' + i.p.hi; }, lines: function () { return []; } },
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
    obv: { label: 'OBV (누적 거래량)', group: 'sub', color: '#8bc34a', params: [P('m20', '이평선 20 표시', 0, 1, 1, 1), P('m200', '이평선 200 표시', 0, 1, 1, 1)],
      name: function () { return 'OBV'; },
      lines: function (i) {
        var o = [{ color: i.color, calc: obv }];
        if (i.p.m20) o.push({ color: '#ffb300', calc: function (d) { return sma(obv(d), 20); } });
        if (i.p.m200) o.push({ color: '#e040fb', calc: function (d) { return sma(obv(d), 200); } });
        return o;
      } }
  };

  // ---------- ICT: FVG(공정가치 갭) · OB(오더블록) 박스 ----------
  function ictBoxes(ind, d) {
    var p = ind.p, n = d.c.length, out = [], fv = [], i, j;
    var fvgMin = (p.fvgPct || 0) / 100, gapMin = (p.gapPct || 0) / 100, obMin = (p.obPct || 0) / 100;
    var BULL = UP, BEAR = DN;
    // 메워진 봉 찾기: kind 'f'는 갭을 완전히 지나갈 때, 'o'는 종가가 박스를 반대로 뚫을 때
    function endOf(start, lo, hi, bull, kind) {
      for (var q = start; q < n; q++) {
        if (kind === 'f') { if (bull ? d.l[q] <= lo : d.h[q] >= hi) return q; }
        else if (bull ? d.c[q] < lo : d.c[q] > hi) return q;
      }
      return null;
    }
    // 끝난 박스는 끝난 봉까지, 살아있는 박스는 가장 최근 봉까지
    function push(i0, lo, hi, bull, kind, label) {
      var e = endOf(i0 + 2, lo, hi, bull, kind);
      if (e != null && p.hide) return;
      out.push({ i0: i0, i1: e == null ? n - 1 : e, lo: lo, hi: hi, color: bull ? BULL : BEAR, label: (bull ? '상승 ' : '하락 ') + label });
    }
    for (i = 1; i < n; i++) {
      if (p.fvg && i >= 2) {
        var mid = i - 1, len = (d.h[mid] - d.l[mid]) / d.l[mid];
        if (len >= fvgMin) {
          if (d.l[i] > d.h[i - 2] && (d.l[i] - d.h[i - 2]) / d.h[i - 2] >= gapMin) fv.push({ i0: mid, lo: d.h[i - 2], hi: d.l[i], bull: true });
          else if (d.h[i] < d.l[i - 2] && (d.l[i - 2] - d.h[i]) / d.h[i] >= gapMin) fv.push({ i0: mid, lo: d.h[i], hi: d.l[i - 2], bull: false });
        }
      }
      if (p.ob) {
        j = i - 1;   // j: 오더블록 후보 봉, i: 급등락 봉
        var body = Math.abs(d.c[i] - d.o[i]) / Math.min(d.c[i], d.o[i]);
        if (body >= obMin) {
          if (d.c[i] > d.o[i] && d.c[j] < d.o[j] && d.c[i] > d.h[j]) push(j, d.l[j], d.h[j], true, 'o', 'OB');
          else if (d.c[i] < d.o[i] && d.c[j] > d.o[j] && d.c[i] < d.l[j]) push(j, d.l[j], d.h[j], false, 'o', 'OB');
        }
      }
    }
    // 짧은 시간 안에 같은 구간에 FVG가 여러 개면 하나(LV)로 묶는다: 첫 FVG부터 마지막 FVG 끝까지
    var lvB = p.lvBars || 0, tol = (p.lvGap || 0) / 100, groups = [], g;
    fv.forEach(function (f) {
      g = null; for (var gi = groups.length - 1; gi >= 0; gi--) if (groups[gi].bull === f.bull) { g = groups[gi]; break; }
      var ok = false, ge;
      if (lvB > 0 && g && g.bull === f.bull && f.i0 - g.last <= lvB && f.lo <= g.hi * (1 + tol) && f.hi >= g.lo * (1 - tol)) {
        ge = endOf(g.last + 2, g.lo, g.hi, g.bull, 'f'); ok = ge == null || ge >= f.i0;   // 앞 FVG가 이미 메워졌으면 묶지 않음
      }
      if (ok) {
        g.lo = Math.min(g.lo, f.lo); g.hi = Math.max(g.hi, f.hi); g.last = f.i0; g.cnt++;
      } else groups.push({ i0: f.i0, lo: f.lo, hi: f.hi, bull: f.bull, last: f.i0, cnt: 1 });
    });
    groups.forEach(function (g) { push(g.i0, g.lo, g.hi, g.bull, 'f', g.cnt > 1 ? 'LV' : 'FVG'); });
    out.sort(function (a, b) { return a.i0 - b.i0; });
    return out.slice(-(p.max || 20));
  }
  // ---------- 큰 청산 표시: 주노 차트가 받아 둔 청산 기록(liq.js)을 봉마다 합쳐, 큰 것만 캔들에 표시 ----------
  defs.liqmark = { label: '큰 청산 표시 (롱·숏 청산, 비트·이더만)', group: 'overlay', color: '#ef5350',
    params: [P('minK', '표시할 최소 청산 금액 (천 달러, 비트 기준·이더는 0.4배)', 10, 100000, 10, 500), P('txt', '금액 글자 표시', 0, 1, 1, 1), P('long', '롱 청산 표시', 0, 1, 1, 1), P('short', '숏 청산 표시', 0, 1, 1, 1)],
    name: function (i) { return '큰 청산 ' + (i.p.minK >= 1000 ? (i.p.minK / 1000) + 'M' : i.p.minK + 'K'); },
    lines: function () { return []; },
    markers: function (ind, d) {
      var J = window.Juno, n = d.c.length, out = [];
      if (!J || !J.liqEvents || !n) return out;
      if (J.liqStart) J.liqStart();
      var sym = d.sym; if (sym !== 'BTCUSDT' && sym !== 'ETHUSDT') return out;
      var thr = ind.p.minK * 1000 * (sym === 'ETHUSDT' ? 0.4 : 1), ivl = n > 1 ? d.t[n - 1] - d.t[n - 2] : 3600, agg = {}, ev = J.liqEvents(), i, k, a;
      for (k = 0; k < ev.length; k++) {
        var e = ev[k]; if (e.s !== sym) continue;
        var t = e.t / 1000; if (t < d.t[0]) continue;
        var lo = 0, hi = n - 1; while (lo < hi) { var m = (lo + hi + 1) >> 1; if (d.t[m] <= t) lo = m; else hi = m - 1; }
        if (t >= d.t[lo] + ivl) continue;   // 이 봉 구간 밖(차트에 없는 미래 등)
        a = agg[lo] = agg[lo] || { L: 0, S: 0 }; a[e.side] += e.v;
      }
      function usd(v) { return v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : Math.round(v / 1e3) + 'K'; }
      for (i in agg) {
        a = agg[i];
        if (ind.p.long && a.L >= thr) out.push({ i: +i, pos: 'below', shape: 'circle', color: '#ef5350', text: ind.p.txt ? '롱청산 ' + usd(a.L) : '' });
        if (ind.p.short && a.S >= thr) out.push({ i: +i, pos: 'above', shape: 'circle', color: '#26a69a', text: ind.p.txt ? '숏청산 ' + usd(a.S) : '' });
      }
      return out;
    } };
  // ---------- FBRSI (피보나치 밴드 + RSI 필터 신호): 트레이딩뷰 'FIB Band Signals with RSI Filter' 스크립트를 옮긴 것 ----------
  var FB_R = [0.236, 0.382, 0.5, 0.618, 0.764, 1];
  var FB_UC = ['#ffe6f2', '#ff80bd', '#ff1a88', '#b30056', '#4d0025', '#ff0000'], FB_LC = ['#e6fffa', '#80ffe5', '#1affd1', '#00b38f', '#004d3d', '#00c853'];
  function fbCalc(d, p) {
    return memo(d, 'fb' + p.len + '_' + p.mult, function () {
      var n = d.c.length, src = new Array(n), i;
      for (i = 0; i < n; i++) src[i] = (d.h[i] + d.l[i] + d.c[i]) / 3;
      var basis = null, vw = new Array(n), sv = 0, scv = 0, sd = stdevA(src, p.len), out = { b: nul(n), u: [], l: [] }, k;
      for (i = 0; i < n; i++) { sv += d.v[i]; scv += src[i] * d.v[i]; if (i >= p.len) { sv -= d.v[i - p.len]; scv -= src[i - p.len] * d.v[i - p.len]; } vw[i] = i >= p.len - 1 && sv > 0 ? scv / sv : null; }
      out.b = vw;
      for (k = 0; k < 6; k++) { out.u.push(nul(n)); out.l.push(nul(n)); }
      for (i = 0; i < n; i++) if (vw[i] != null && sd[i] != null) for (k = 0; k < 6; k++) { out.u[k][i] = vw[i] + FB_R[k] * p.mult * sd[i]; out.l[k][i] = vw[i] - FB_R[k] * p.mult * sd[i]; }
      return out;
    });
  }
  defs.fbrsi = { label: 'FBRSI (피보나치 밴드 + RSI 신호)', group: 'overlay', color: '#ff1a88',
    params: [P('len', '밴드 기간', 1, 1000, 1, 200), P('mult', '밴드 배수', 0.001, 50, 0.1, 3), P('rsiLen', 'RSI 기간', 2, 100, 1, 14), P('rsiHigh', 'RSI 높음 (이 값보다 크면 매도 신호 후보)', 1, 99, 1, 60), P('rsiLow', 'RSI 낮음 (이 값보다 작으면 매수 신호 후보)', 1, 99, 1, 32), P('sig', '신호 화살표 표시', 0, 1, 1, 1)],
    name: function (i) { return 'FBRSI ' + i.p.len + ' ' + i.p.mult; },
    lines: function (i) {
      var p = i.p, o = [{ color: '#9aa4b2', w: 2, calc: function (d) { return fbCalc(d, p).b; } }], k;
      for (k = 0; k < 6; k++) (function (k) { o.push({ color: FB_UC[k], w: k === 5 ? 2 : 1, calc: function (d) { return fbCalc(d, p).u[k]; } }); })(k);
      for (k = 0; k < 6; k++) (function (k) { o.push({ color: FB_LC[k], w: k === 5 ? 2 : 1, calc: function (d) { return fbCalc(d, p).l[k]; } }); })(k);
      return o;
    },
    markers: function (ind, d) {
      var p = ind.p, out = [], n = d.c.length; if (!p.sig || n < 2) return out;
      var f = fbCalc(d, p), r = rsi(d.c, p.rsiLen), c = d.c, i, k;
      var UP = ['#ccffcc', '#ccffcc', '#66ff66'], LOW = ['#ccffcc', '#ccffcc', '#66ff66', '#00ff00', '#009900', '#00ff00'];
      function over(x, i) { return x[i] != null && x[i - 1] != null && c[i] > x[i] && c[i - 1] <= x[i - 1]; }
      function under(x, i) { return x[i] != null && x[i - 1] != null && c[i] < x[i] && c[i - 1] >= x[i - 1]; }
      function dn(i, col) { out.push({ i: i, pos: 'above', shape: 'arrowDown', color: col, text: '' }); }
      function up(i, col) { out.push({ i: i, pos: 'below', shape: 'arrowUp', color: col, text: '' }); }
      for (i = 1; i < n; i++) {
        if (r[i] == null) continue;
        var buy = r[i] < p.rsiLow, sell = r[i] > p.rsiHigh;
        if (sell) { if (over(f.u[5], i)) dn(i, '#ff0000'); if (over(f.u[4], i)) dn(i, '#99003d'); if (over(f.u[3], i)) dn(i, '#ff0066'); }
        if (buy) {
          if (under(f.u[2], i)) up(i, '#66ff66'); if (under(f.u[1], i)) up(i, '#ccffcc'); if (under(f.u[0], i)) up(i, '#ccffcc');
          if (under(f.b, i)) up(i, '#ffffff');
          for (k = 0; k < 6; k++) if (under(f.l[k], i)) up(i, LOW[k]);
        }
      }
      return out;
    } };
  defs.fbrsi.fills = (function () {
    var o = [], k, al = [0.05, 0.15, 0.05, 0.15, 0.1], c1 = '#ff3399', c2 = '#ffcc00', l1 = '#00ffff', l2 = '#00cc66';
    for (k = 0; k < 5; k++) o.push({ a: 1 + k, b: 2 + k, name: '위 ' + (k + 1) + ' 채우기', color: k % 2 ? c2 : c1, alpha: al[k] });
    for (k = 0; k < 5; k++) o.push({ a: 7 + k, b: 8 + k, name: '아래 ' + (k + 1) + ' 채우기', color: k % 2 ? l2 : l1, alpha: [0.1, 0.15, 0.1, 0.15, 0.1][k] });
    return o;
  })();
  // ---------- TMA 오버레이: 트레이딩뷰 'TMA Overlay' 스크립트를 옮긴 것 (SMMA 4선 + 추세 채우기 + 3 Line Strike + 큰 장악 캔들 + 거래 시간대) ----------
  function smma(c, p) {
    var n = c.length, o = nul(n), s = 0, prev = null;
    for (var i = 0; i < n; i++) {
      if (i < p) s += c[i];
      if (i === p - 1) { prev = s / p; o[i] = prev; }
      else if (i >= p) { prev = (prev * (p - 1) + c[i]) / p; o[i] = prev; }
    }
    return o;
  }
  var TM_TZ = ['Asia/Sydney', 'Asia/Tokyo', 'Europe/Frankfurt', 'Europe/London', 'UTC', 'America/New_York', 'America/Chicago'];
  var TM_DOW = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 }, TM_CACHE = {};
  function tzInfo(tz, t) {   // 그 시간대의 (요일 0=월~6=일, 하루 중 몇 분째)
    var c = TM_CACHE[tz] || (TM_CACHE[tz] = { fmt: new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, weekday: 'short', hour: 'numeric', minute: 'numeric' }), m: {} });
    var v = c.m[t]; if (v) return v;
    var parts = c.fmt.formatToParts(new Date(t * 1000)), h = 0, mi = 0, w = 0;
    parts.forEach(function (q) { if (q.type === 'hour') h = +q.value % 24; else if (q.type === 'minute') mi = +q.value; else if (q.type === 'weekday') w = TM_DOW[q.value]; });
    return (c.m[t] = [w, h * 60 + mi]);
  }
  defs.tma = { label: 'TMA 오버레이 (SMMA 4선 + 3라인 스트라이크 + 장악 캔들 + 거래 시간대)', group: 'overlay', color: '#6aff00',
    params: [P('h100', '100선 표시', 0, 1, 1, 1), P('fill', '추세 채우기 (EMA2와 200선 사이)', 0, 1, 1, 1),
      P('bear3', '하락 3 라인 스트라이크 표시', 0, 1, 1, 1), P('bull3', '상승 3 라인 스트라이크 표시', 0, 1, 1, 1),
      P('bearE', '하락 큰 장악 캔들 표시', 0, 1, 1, 1), P('bullE', '상승 큰 장악 캔들 표시', 0, 1, 1, 1),
      P('ts', '거래 시간대 배경 표시', 0, 1, 1, 1), P('tz', '시간대', 0, 6, 1, 6),
      P('sh', '분석 시작 (시)', 0, 23, 1, 7), P('sm', '분석 시작 (분)', 0, 59, 1, 0), P('s2h', '세션 시작 (시)', 0, 23, 1, 8), P('s2m', '세션 시작 (분)', 0, 59, 1, 30),
      P('eh', '세션 끝 (시)', 0, 23, 1, 12), P('em', '세션 끝 (분)', 0, 59, 1, 0),
      P('d0', '월', 0, 1, 1, 1), P('d1', '화', 0, 1, 1, 1), P('d2', '수', 0, 1, 1, 1), P('d3', '목', 0, 1, 1, 1), P('d4', '금', 0, 1, 1, 1), P('d5', '토', 0, 1, 1, 0), P('d6', '일', 0, 1, 1, 0)],
    name: function () { return 'TMA 오버레이'; },
    lines: function (i) {
      var p = i.p, o = [
        { color: '#9aa4b2', w: 2, calc: function (d) { return memo(d, 'sm21', function () { return smma(d.c, 21); }); } },
        { color: '#6aff00', w: 2, calc: function (d) { return memo(d, 'sm50', function () { return smma(d.c, 50); }); } }];
      if (p.h100) o.push({ color: '#ffeb3b', w: 2, calc: function (d) { return memo(d, 'sm100', function () { return smma(d.c, 100); }); } });
      o.push({ color: '#ff0500', w: 2, calc: function (d) { return memo(d, 'sm200', function () { return smma(d.c, 200); }); } });
      o.push({ color: 'rgba(0,0,0,0)', w: 1, calc: function (d) { return memo(d, 'ema2c', function () { return ema(d.c, 2); }); } });   // 채우기용 (안 보임)
      return o;
    },
    markers: function (ind, d) {
      var p = ind.p, out = [], n = d.c.length, i, c = d.c, o = d.o;
      for (i = 3; i < n; i++) {
        if (p.bear3 && c[i - 3] > o[i - 3] && c[i - 2] > o[i - 2] && c[i - 1] > o[i - 1] && c[i] < o[i - 1]) out.push({ i: i, pos: 'above', shape: 'arrowDown', color: '#f23645', text: '3s-Bear' });
        if (p.bull3 && c[i - 3] < o[i - 3] && c[i - 2] < o[i - 2] && c[i - 1] < o[i - 1] && c[i] > o[i - 1]) out.push({ i: i, pos: 'below', shape: 'arrowUp', color: '#26a69a', text: '3s-Bull' });
      }
      for (i = 1; i < n; i++) {
        if (p.bullE && o[i] <= c[i - 1] && o[i] < o[i - 1] && c[i] > o[i - 1]) out.push({ i: i, pos: 'below', shape: 'arrowUp', color: '#26a69a', text: '' });
        if (p.bearE && o[i] >= c[i - 1] && o[i] > o[i - 1] && c[i] < o[i - 1]) out.push({ i: i, pos: 'above', shape: 'arrowDown', color: '#f23645', text: '' });
      }
      return out;
    },
    draw: function (ctx, pl, ind, panel) {
      var p = ind.p; if (!p.ts) return;
      var d = panel.data, n = d.length, vr = panel.chart.timeScale().getVisibleLogicalRange(); if (!n || !vr) return;
      var tz = TM_TZ[p.tz] || 'UTC', a0 = Math.max(0, Math.floor(vr.from) - 1), a1 = Math.min(n - 1, Math.ceil(vr.to) + 1), i, W = pl.w, H = pl.h;
      var s1 = p.sh * 60 + p.sm, s2 = p.s2h * 60 + p.s2m, e = p.eh * 60 + p.em;
      try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch (x) { return; }
      var run1 = null, run2 = null;
      function flush(r) {
        if (!r) return; ctx.fillStyle = 'rgba(25,118,210,0.12)'; ctx.fillRect(r.x0, 0, Math.max(1, r.x1 - r.x0), H);
      }
      for (i = a0; i <= a1; i++) {
        var inf = tzInfo(tz, d[i].time), on = p['d' + inf[0]], x = panel.timeToX(d[i].time), x2 = i < n - 1 ? panel.timeToX(d[i + 1].time) : (x != null ? x + (panel.timeToX(d[i].time) - panel.timeToX(d[Math.max(0, i - 1)].time)) : null);
        if (x == null || x2 == null) continue;
        var half = (x2 - x) / 2, xl = x - half, xr = x2 - half;
        [[s1, 'run1'], [s2, 'run2']].forEach(function (q) {
          var act = on && inf[1] >= q[0] && inf[1] <= e, r = q[1] === 'run1' ? run1 : run2;
          if (act) { if (r) r.x1 = xr; else r = { x0: xl, x1: xr }; }
          else if (r) { flush(r); r = null; }
          if (q[1] === 'run1') run1 = r; else run2 = r;
        });
      }
      flush(run1); flush(run2);
    } };
  defs.tma.fills = function (i) {
    if (!i.p.fill) return [];
    return [{ a: i.p.h100 ? 4 : 3, b: i.p.h100 ? 3 : 2, name: '추세 채우기', color: '#26a69a', color2: '#ef5350', alpha: 0.15, two: true }];
  };
  defs.tma.params.forEach(function (q) { if (q.k === 'tz') q.opts = ['시드니', '도쿄', '프랑크푸르트', '런던', 'UTC', '뉴욕', '시카고 (CME)']; });
  defs.ictfo = { label: 'ICT 박스 (FVG · 오더블록)', group: 'overlay', color: '#26a69a',
    params: [P('fvg', 'FVG 표시', 0, 1, 1, 1), P('fvgPct', 'FVG: 가운데 봉 길이 최소 (%)', 0, 50, 0.1, 1), P('gapPct', 'FVG: 갭 크기 최소 (%)', 0, 50, 0.05, 0),
      P('ob', '오더블록(OB) 표시', 0, 1, 1, 1), P('obPct', 'OB: 급등락 봉 몸통 최소 (%)', 0, 50, 0.1, 1),
      P('lvBars', 'LV 묶기: FVG 사이 최대 간격 (봉, 0이면 끔)', 0, 200, 1, 10), P('lvGap', 'LV 묶기: 구간이 떨어져도 묶을 허용폭 (%)', 0, 10, 0.05, 1),
      P('hide', '메워진(무효된) 박스 숨기기', 0, 1, 1, 1), P('max', '최대 표시 개수', 1, 200, 1, 20)],
    name: function (i) { return 'ICT ' + (i.p.fvg ? 'FVG ' + i.p.fvgPct + '%' : '') + (i.p.ob ? ' OB ' + i.p.obPct + '%' : ''); },
    lines: function () { return []; },
    boxes: ictBoxes };
  var order = ['bb', 'vwap', 'vwb', 'hullband', 'athbase', 'ribbon', 'zigzag', 'ichimoku', 'supertrend', 'psar', 'donchian', 'regime', 'tma', 'fbrsi', 'ictfo', 'liqmark', 'regimepie', 'rsimark', 'rsi', 'macd', 'stoch', 'cci', 'atr', 'obv'];
  // 선 이름 / 채우기(밴드 사이 색칠) 정보: 설정 창에서 선마다 켜고 끄고 색을 바꿀 때 쓴다
  var LNAMES = { bb: ['상단', '중심', '하단'], vwap: ['VWAP'], ichimoku: ['전환선', '기준선', '선행 A', '선행 B', '후행'], supertrend: ['슈퍼트렌드'], psar: ['SAR'],
    zigzag: ['추세선'], ribbon: ['SMA 선1', 'SMA 선2', 'VWMA 선3', 'SMA 선4'], donchian: ['상단', '중심', '하단'], rsi: ['RSI'], macd: ['히스토그램', 'MACD', '시그널'], stoch: ['%K', '%D'], cci: ['CCI'], atr: ['ATR'] };
  Object.keys(LNAMES).forEach(function (k) { defs[k].names = LNAMES[k]; });
  defs.obv.names = function (i) { var n = ['OBV']; if (i.p.m20) n.push('이평 20'); if (i.p.m200) n.push('이평 200'); return n; };
  defs.hullband.names = ['빠른선', '비교선(몇 봉 전)'];
  defs.tma.names = function (i) { var n = ['SMMA 21', 'SMMA 50']; if (i.p.h100) n.push('SMMA 100'); n.push('SMMA 200'); n.push('EMA 2 (채우기용)'); return n; };
  defs.fbrsi.names = ['중심(VWMA)', '위 0.236', '위 0.382', '위 0.5', '위 0.618', '위 0.764', '위 1', '아래 0.236', '아래 0.382', '아래 0.5', '아래 0.618', '아래 0.764', '아래 1'];
  defs.hullband.fills = [{ a: 0, b: 1, name: '밴드 채우기', color: HB_UP, color2: HB_DN, alpha: 0.5, two: true }];
  defs.athbase.names = function (i) { return i.p.one ? ['초록 중심', '주황 중심', '파랑 중심', '보라 중심'].concat(i.p.wc == null || i.p.wc ? ['흰 중심'] : []) : ['초록 위', '초록 아래', '주황 위', '주황 아래', '파랑 위', '파랑 아래', '보라 위', '보라 아래'].concat(i.p.wc == null || i.p.wc ? ['흰 위', '흰 아래'] : []); };
  defs.athbase.fills = function (i) { return i.p.one ? [] : AB_COL.slice(0, 4).map(function (c, k) { return { a: k * 2, b: k * 2 + 1, name: ['초록(5분)', '주황(15분)', '파랑(1시간)', '보라(4시간)'][k] + ' 채우기', color: c, alpha: 0.12 }; }); };
  defs.athbase.params.forEach(function (q) { if (q.k === 'smo') q.l = '부드럽게 보기 (계단을 이어 줌, 선이 한 봉 늦게 따라옴)'; if (q.k === 'sig') q.l = '정배열/역배열 전환 표시'; if (q.k === 'wh') q.l = '고래(거래량 폭증) 표시'; });
  defs.vwb.names = function (i) { return i.p.mode === 1 ? ['단일 밴드'] : i.p.mode === 2 ? ['추세선'] : ['상단', '하단', '추세선']; };
  defs.regime.names = function (i) { var m = i.p.mode || 0; return m === 1 ? ['주도 장세 비율'] : m === 2 ? RG_KEYS.map(function (k) { return RG_NAME[k]; }) : ['바닥'].concat(RG_KEYS.map(function (k) { return RG_NAME[k] + ' (누적)'; })); };
  defs.regime.fills = function (i) { if ((i.p.mode || 0) !== 0) return []; return RG_KEYS.map(function (k, j) { return { a: j, b: j + 1, name: RG_NAME[k], color: rgColor(k), alpha: 0.6 }; }); };
  defs.bb.fills = [{ a: 0, b: 2, name: '밴드 채우기', color: '#2196f3', alpha: 0.1 }];
  defs.donchian.fills = [{ a: 0, b: 2, name: '채널 채우기', color: '#03a9f4', alpha: 0.08 }];
  defs.ichimoku.fills = [{ a: 2, b: 3, name: '구름', color: UP, color2: DN, alpha: 0.15, two: true }];
  defs.vwb.fills = function (i) { return i.p.mode === 0 ? [{ a: 0, b: 1, name: '밴드 채우기', color: BULL, alpha: 0.25, byLine: true }] : []; };
  // 설정 창에서 0/1 값은 체크박스, 선택지가 있는 값은 목록으로 보인다
  defs.hullband.params.forEach(function (q) { if (q.k === 'type') { q.opts = ['헐 이동평균 (HMA)', '지수 (EMA)', '가중 (WMA)', '단순 (SMA)']; } if (q.k === 'sig') q.l = '추세 전환 점 표시'; });
  (function () {
    var m = defs.vwb.params;
    m.forEach(function (q) {
      if (q.k === 'mode') { q.l = '표시 방식'; q.opts = ['밴드 (상단·하단·추세선)', '단일 밴드', '추세선만']; }
      if (q.k === 'sig') q.l = '상승/하락 신호 표시';
      if (q.k === 'barc') q.l = '캔들 색칠';
      if (q.k === 'tp') q.l = '익절 신호 (X)';
      if (q.k === 'bb') q.l = '재진입 신호 (↑ ↓)';
    });
  })();
  defs.rsimark.params.forEach(function (q) { if (q.k === 'dvu') q.l = '상승 다이버전스 표시'; if (q.k === 'dvd') q.l = '하락 다이버전스 표시'; if (q.k === 'base') { q.l = 'RSI 기준 봉'; q.opts = ['15분봉 RSI', '30분봉 RSI', '1시간봉 RSI', '4시간봉 RSI']; } if (q.k === 'mode') { q.l = '방식'; q.opts = ['실시간 (리페인트 없음 · 처음 기준선 안에 들어온 캔들)', '극점으로 정리 (사후에 가장 깊은 곳으로 이동)']; } });
  window.JunoInd = { defs: defs, r1Div: r1Div, r1Live: r1Live, R1: R1, order: order, calc: { sma: sma, ema: ema, rsi: rsi, rollMax: rollMax, rollMin: rollMin, bb: bb, macd: macd, stoch: stoch, cci: cci, obv: obv, atr: atr, supertrend: supertrend, psar: psar, ichimoku: ichimoku, vwap: vwap, hullBand: hullBand, wma: wma, hma: hma, vwb: vwb, athBase: athBase } };
})();
