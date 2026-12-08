/* 인사이트 > 지표분석: 불·베어 기준이 있는 지표들이 시간대(5분·15분·1시간·4시간·일)마다 지금 어떤 상태인지를 한눈에 보여준다.
   마감된 봉만 쓴다(아직 진행 중인 봉은 뺀다). 파란 원 = 불(오름), 빨간 원 = 베어(내림), 회색 = 아직 모름/중립. */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, box, grid, stamp, busy = false, timer = null, shown = false;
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
    box.appendChild(Object.assign(el('div', 'muted'), { textContent: '불·베어 기준이 있는 지표들이 시간대마다 지금 어떤 상태인지 한눈에 보는 표예요. 파란 원은 불(오름), 빨간 원은 베어(내림), 회색은 중립이거나 아직 판단 전이에요. 원에 마우스를 올리면 몇 봉째 그 상태인지 나와요.' }));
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
  }
  J.insight.register('ta', { label: '지표분석', order: 75, mount: function (c) { box = el('div', 'inswrap'); c.appendChild(box); render(); }, onShow: function () { shown = true; run(); if (!timer) timer = setInterval(function () { if (document.hidden) return; var p = box && box.offsetParent; if (p) run(); }, 60000); } });
})();
