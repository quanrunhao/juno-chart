/* 인사이트 > 지표분석: 불·베어 기준이 있는 지표들이 시간대(5분·15분·1시간·4시간·일)마다 지금 어떤 상태인지를 한눈에 보여준다.
   마감된 봉만 쓴다(아직 진행 중인 봉은 뺀다). 파란 원 = 불(오름), 빨간 원 = 베어(내림), 회색 = 아직 모름/중립. */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, box, grid, scoreBox, stamp, busy = false, timer = null, shown = false;
  var TFROWS = [['5분', '5', 300], ['15분', '15', 900], ['1시간', '60', 3600], ['4시간', '240', 14400], ['일', 'D', 86400]];
  var S = J.store('juno.ta') || {}, CFG = { sym: S.sym || 'BTCUSDT' };
  function save() { J.store('juno.ta', CFG); }
  // 지표 목록: 새 지표는 여기에 하나 더 넣으면 된다. state(d) → 봉마다 +1(불) / -1(베어) / 0(모름·중립)
  var IND = [
    { id: 'vwb', label: '거래량 가중 밴드', state: function (d, C) { return C.vwb(d, { len: 24, smooth: 14, mult: 1, atrLen: 14, tp: 0, tpz: 2, bb: 0, bbc: 5, sig: 0 }).st; } },
    { id: 'hull', label: '헐 이동평균 밴드', state: function (d, C) { return C.hullBand(d, { type: 0, len: 55, shift: 3, sig: 0 }).dir; } },
    { id: 'st', label: '슈퍼트렌드', state: function (d, C) { return C.supertrend(d, 10, 3).c.map(function (c) { return c === '#26a69a' ? 1 : c === '#ef5350' ? -1 : 0; }); } },
    { id: 'sar', label: '파라볼릭 SAR', state: function (d, C) { return C.psar(d, 0.02, 0.2).c.map(function (c) { return c === '#26a69a' ? 1 : c === '#ef5350' ? -1 : 0; }); } },
    { id: 'ich', label: '일목 구름 (가격이 구름 위/아래)', state: function (d, C) { var ic = C.ichimoku(d, 9, 26, 52), n = d.c.length, o = new Array(n); for (var i = 0; i < n; i++) { var a = ic.a[i - 26], b = ic.b[i - 26]; if (i < 26 || a == null || b == null) { o[i] = 0; continue; } var hi = Math.max(a, b), lo = Math.min(a, b); o[i] = d.c[i] > hi ? 1 : d.c[i] < lo ? -1 : 0; } return o; } },
    { id: 'macd', label: 'MACD (히스토그램 +/-)', state: function (d, C) { return C.macd(d, 12, 26, 9).h.map(function (x) { return x == null ? 0 : x > 0 ? 1 : x < 0 ? -1 : 0; }); } }
  ];
  function bars(sym, tf, sec) {
    return J.Api.get(J.REST + '/kline?category=linear&symbol=' + sym + '&interval=' + tf + '&limit=1000', 20000).then(function (j) {
      if (j.retCode !== 0) throw new Error(j.retMsg || '받기 실패');
      var d = { t: [], o: [], h: [], l: [], c: [], v: [], tf: tf, sym: sym }, now = Date.now() / 1000;
      j.result.list.slice().reverse().forEach(function (r) { var t = Math.floor(+r[0] / 1000); if (t + sec > now) return; d.t.push(t); d.o.push(+r[1]); d.h.push(+r[2]); d.l.push(+r[3]); d.c.push(+r[4]); d.v.push(+r[5]); });
      return d;
    });
  }
  function dot(v, tip) {
    var s = el('span', 'tadot ' + (v > 0 ? 'bull' : v < 0 ? 'bear' : 'neu')); s.title = tip; return s;
  }
  function since(arr) { var n = arr.length - 1, v = arr[n], k = 0; if (!v) return 0; while (n - k >= 0 && arr[n - k] === v) k++; return k; }
  // ---------- 점수 ----------
  // 시간대가 클수록 영향이 크다: 5분 1 · 15분 2 · 1시간 3 · 4시간 5 · 일 8. 지표는 모두 같은 비중. 불 +, 베어 -, 중립 0 → 0~100점으로 환산(50 = 균형)
  var WT = { '5': 1, '15': 2, '60': 3, '240': 5, 'D': 8 };
  var BANDS = [
    [80, '강한 상승', 'up2', '큰 시간대까지 대부분 불이에요. 추세는 확실하지만 이미 많이 오른 구간일 수 있어서 추격 진입은 조심해야 해요.'],
    [60, '상승 우세', 'up1', '불이 많지만 일부 시간대는 쉬는 중이에요. 눌림이 나올 때 상승 방향으로 보는 구간이에요.'],
    [40, '혼조·중립', 'mid', '불과 베어가 섞여 방향이 없어요. 횡보하거나 방향이 바뀌는 중일 수 있어서 진입을 줄이는 구간이에요.'],
    [20, '하락 우세', 'dn1', '베어가 많아요. 반등이 나와도 짧게 끝날 수 있어요.'],
    [0, '강한 하락', 'dn2', '큰 시간대까지 대부분 베어예요. 추세는 확실하지만 과하게 빠진 뒤의 반등이 나올 수 있어요.']
  ];
  function band(sc) { for (var i = 0; i < BANDS.length; i++) if (sc >= BANDS[i][0]) return BANDS[i]; return BANDS[BANDS.length - 1]; }
  function score(res, keys) {
    var net = 0, max = 0;
    keys.forEach(function (k) { var r = res[k]; if (!r) return; IND.forEach(function (x) { var a = r.st[x.id]; if (!a) return; max += WT[k]; net += WT[k] * a[a.length - 1]; }); });
    return max ? 50 + 50 * net / max : null;
  }
  function buildScore(res) {
    scoreBox.innerHTML = '';
    var all = score(res, ['5', '15', '60', '240', 'D']); if (all == null) return;
    var sh = score(res, ['5', '15', '60']), lg = score(res, ['240', 'D']), b = band(all);
    var h = el('div', 'fhead'), t = el('h3'); t.textContent = '종합 점수'; h.appendChild(t); var sm = el('small'); sm.textContent = '시간대가 클수록 점수에 더 크게 반영돼요 (5분 1 · 15분 2 · 1시간 3 · 4시간 5 · 일 8)'; h.appendChild(sm); scoreBox.appendChild(h);
    var top = el('div', 'scrtop'), big = el('div', 'scrbig ' + b[2]); big.innerHTML = Math.round(all) + '<small>점</small>'; top.appendChild(big);
    var lab = el('div', 'scrlab'); lab.innerHTML = '<b>' + b[1] + '</b><span>' + b[3] + '</span>'; top.appendChild(lab); scoreBox.appendChild(top);
    var bar = el('div', 'scrbar'); BANDS.slice().reverse().forEach(function (x) { var seg = el('i', x[2]); bar.appendChild(seg); });
    var mk = el('em'); mk.style.left = Math.max(1, Math.min(99, all)) + '%'; bar.appendChild(mk); scoreBox.appendChild(bar);
    var sc = el('div', 'scrscale'); sc.innerHTML = '<span>0 강한 하락</span><span>50</span><span>100 강한 상승</span>'; scoreBox.appendChild(sc);
    var sub = el('div', 'scrsub');
    function chip(name, v) { var c = el('div', 'scrchip'), bb = v == null ? null : band(v); c.innerHTML = '<span>' + name + '</span><b' + (bb ? ' class="' + bb[2] + '"' : '') + '>' + (v == null ? '-' : Math.round(v) + '점') + '</b><small>' + (bb ? bb[1] : '') + '</small>'; return c; }
    [['5분', '5'], ['15분', '15'], ['1시간', '60'], ['4시간', '240'], ['일', 'D']].forEach(function (x) { sub.appendChild(chip(x[0], score(res, [x[1]]))); });
    scoreBox.appendChild(sub);
    var mix = el('div', 'scrmix'), msg;
    if (sh != null && lg != null) {
      if (sh >= 60 && lg <= 40) msg = '단기는 강세인데 장기는 약세예요. 하락 속의 반등일 가능성이 있어서 장기 방향이 바뀌었는지 확인이 필요해요.';
      else if (sh <= 40 && lg >= 60) msg = '장기는 강세인데 단기는 약세예요. 상승 속의 조정(눌림)일 수 있어요. 단기가 다시 불로 돌아서는지 보는 구간이에요.';
      else if (sh >= 60 && lg >= 60) msg = '단기와 장기가 모두 강세예요. 방향이 일치해서 추세가 가장 믿을 만한 구간이에요.';
      else if (sh <= 40 && lg <= 40) msg = '단기와 장기가 모두 약세예요. 방향이 일치해서 하락 추세가 가장 뚜렷한 구간이에요.';
      else msg = '단기와 장기의 방향이 뚜렷하게 갈리지 않아요. 한쪽으로 쏠릴 때까지 지켜보는 구간이에요.';
      mix.innerHTML = '<b>단기·장기 비교</b> 단기(5분·15분·1시간) ' + Math.round(sh) + '점 · 장기(4시간·일) ' + Math.round(lg) + '점<br>' + msg;
    }
    scoreBox.appendChild(mix);
    var nt = el('div', 'muted'); nt.textContent = '지금 추세가 어느 쪽인지를 보여주는 점수예요. 앞으로의 방향을 예측하지는 않고, 점수대별 설명은 일반적인 해석이에요. 지표가 모두 추세를 따라가는 종류라 서로 비슷하게 움직여요.'; scoreBox.appendChild(nt);
  }
  function build(res) {
    grid.innerHTML = '';
    var tb = el('table', 'tatab'), hd = el('tr'), th = el('th'); th.textContent = '시간대'; hd.appendChild(th);
    IND.forEach(function (x) { var h = el('th'); h.textContent = x.label; hd.appendChild(h); });
    var hs = el('th'); hs.textContent = '종합'; hd.appendChild(hs); tb.appendChild(hd);
    var tot = IND.map(function () { return [0, 0]; });
    TFROWS.forEach(function (r) {
      var tr = el('tr'), c0 = el('td', 'tatf'); c0.textContent = r[0]; tr.appendChild(c0);
      var up = 0, dn = 0, r1 = res[r[1]];
      IND.forEach(function (x, k) {
        var td = el('td');
        if (!r1 || !r1.st[x.id]) { td.appendChild(dot(0, '데이터가 없어요')); }
        else {
          var arr = r1.st[x.id], v = arr[arr.length - 1], n = since(arr);
          td.appendChild(dot(v, x.label + ' · ' + r[0] + '봉 · ' + (v > 0 ? '불(오름)' : v < 0 ? '베어(내림)' : '중립/판단 전') + (n ? ' · ' + n + '봉째' : '')));
          if (v > 0) { up++; tot[k][0]++; } else if (v < 0) { dn++; tot[k][1]++; }
        }
        tr.appendChild(td);
      });
      var ts = el('td', 'tasum'); ts.appendChild(dot(up > dn ? 1 : dn > up ? -1 : 0, '불 ' + up + ' · 베어 ' + dn));
      var cnt = el('small'); cnt.textContent = ' 불 ' + up + ' · 베어 ' + dn; ts.appendChild(cnt); tr.appendChild(ts); tb.appendChild(tr);
    });
    var fr = el('tr', 'tafoot'), f0 = el('td', 'tatf'); f0.textContent = '종합'; fr.appendChild(f0);
    tot.forEach(function (t) { var td = el('td'); td.appendChild(dot(t[0] > t[1] ? 1 : t[1] > t[0] ? -1 : 0, '불 ' + t[0] + ' · 베어 ' + t[1])); var s = el('small'); s.textContent = ' ' + t[0] + ':' + t[1]; td.appendChild(s); fr.appendChild(td); });
    fr.appendChild(el('td')); tb.appendChild(fr);
    var wrap = el('div', 'tawrap'); wrap.appendChild(tb); grid.appendChild(wrap);
    buildScore(res);
    stamp.textContent = CFG.sym + ' · 마감된 봉 기준 · ' + new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) + ' 갱신';
  }
  function run() {
    if (busy || !window.JunoInd) return; busy = true; stamp.textContent = '불러오는 중…';
    var C = window.JunoInd.calc, res = {}, sym = CFG.sym;
    TFROWS.reduce(function (p, r) {
      return p.then(function () {
        return bars(sym, r[1], r[2]).then(function (d) {
          if (d.c.length < 60) return;
          var st = {}; IND.forEach(function (x) { try { st[x.id] = x.state(d, C); } catch (e) { st[x.id] = null; } });
          res[r[1]] = { st: st };
        }).catch(function () {});
      });
    }, Promise.resolve()).then(function () {
      busy = false; if (!Object.keys(res).length) { stamp.textContent = '바이비트에서 데이터를 받지 못했어요. 잠시 뒤 다시 눌러 주세요.'; grid.innerHTML = ''; return; }
      build(res);
    });
  }
  function render() {
    box.innerHTML = '';
    var h = el('div', 'inshead'), t = el('h2'); t.textContent = '지표분석'; h.appendChild(t); box.appendChild(h);
    box.appendChild(Object.assign(el('div', 'muted'), { textContent: '불·베어 기준이 있는 지표들이 시간대마다 지금 어떤 상태인지 한눈에 보는 표예요. 초록 원은 불(오름), 빨간 원은 베어(내림), 회색은 중립이거나 아직 판단 전이에요. 원에 마우스를 올리면 몇 봉째 그 상태인지 나와요.' }));
    var card = el('section', 'fsec'), row = el('div', 'levrow'); card.appendChild(row);
    var sym = el('input'); sym.value = CFG.sym; sym.setAttribute('list', 'ta-syms');
    sym.onchange = function () { CFG.sym = sym.value.trim().toUpperCase() || 'BTCUSDT'; sym.value = CFG.sym; save(); run(); };
    var dl = document.createElement('datalist'); dl.id = 'ta-syms'; J.symbols().slice(0, 1500).forEach(function (s) { var o = document.createElement('option'); o.value = s; dl.appendChild(o); }); row.appendChild(dl);
    var f = el('label', 'levf'), a = el('span'); a.textContent = '종목'; f.appendChild(a); f.appendChild(sym); row.appendChild(f);
    var b = el('button', 'sdbtn'); b.type = 'button'; b.textContent = '↻ 새로고침'; b.onclick = run; row.appendChild(b);
    stamp = el('div', 'muted'); card.appendChild(stamp);
    grid = el('div'); card.appendChild(grid);
    var lg = el('div', 'muted'); lg.innerHTML = '<span class="tadot bull"></span> 불 &nbsp; <span class="tadot bear"></span> 베어 &nbsp; <span class="tadot neu"></span> 중립/판단 전 &nbsp;·&nbsp; 마감된 봉만 쓰고, 진행 중인 봉은 뺐어요. 지표 설정값은 차트 기본값과 같아요.';
    card.appendChild(lg); box.appendChild(card);
    scoreBox = el('section', 'fsec'); box.appendChild(scoreBox);
  }
  J.insight.register('ta', { label: '지표분석', order: 75, mount: function (c) { box = el('div', 'inswrap'); c.appendChild(box); render(); }, onShow: function () { shown = true; run(); if (!timer) timer = setInterval(function () { if (document.hidden) return; var p = box && box.offsetParent; if (p) run(); }, 60000); } });
})();
