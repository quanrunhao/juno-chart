/* 봇 거래 기록: juno-bot 사이트가 만든 최근 거래(백테스트)를 캔들 차트에 겹쳐 그림.
   진입(▼) · 처음 손절선(빨강 점선) · 익절선(초록 점선) · 청산(●, 손익) 표시. 데이터: juno-bot 의 trades_data.json */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var D = J.store('juno.bottrades') || {}; if (D.on == null) D.on = true;
  var URL = 'https://quanrunhao.github.io/juno-bot/trades_data.json', data = null, msg = '불러오는 중…', statEl, listEl;
  function save() { J.store('juno.bottrades', D); J.Draw.ver++; }
  function symKey(s) { return s === 'BTCUSDT' ? 'BTC-USDT-SWAP' : s === 'ETHUSDT' ? 'ETH-USDT-SWAP' : (s === 'QQQUSDT' || s === 'SOXXUSDT') ? s : null; }
  function shortName(k) { return k.indexOf('-') > 0 ? k.slice(0, 3) : k.replace('USDT', ''); }
  function load() {
    try {
      fetch(URL + '?t=' + Math.floor(Date.now() / 600000), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
        data = j; msg = ''; J.Draw.ver++; render();
      }).catch(function () { msg = '거래 기록을 불러오지 못했어요 (juno-bot 사이트 확인)'; render(); });
    } catch (e) { msg = '이 브라우저에서는 불러올 수 없어요'; render(); }
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ts(t) { var d = new Date(t * 1000); return pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function sg(n) { return (n >= 0 ? '+' : '') + n.toFixed(1) + '$'; }
  J.botDraw = function (p, ctx, pl) {
    if (!D.on || !data) return;
    var k = symKey(p.cfg.s), S = k && data.syms[k]; if (!S) return;
    S.trades.forEach(function (t) {
      var x0 = p.timeToX(t.t0), x1 = p.timeToX(t.t1); if (x0 == null || x1 == null) return;
      if (x1 < 0 || x0 > pl.w) return;
      var ye = p.pToY(t.e), ys = p.pToY(t.s), yt = p.pToY(t.tg), yx = p.pToY(t.x); if (ye == null || ys == null || yt == null || yx == null) return;
      var win = t.g > 0, col = win ? '#089981' : '#f23645', w = Math.max(x1 - x0, 2);
      ctx.save();
      ctx.globalAlpha = 0.08; ctx.fillStyle = '#089981'; ctx.fillRect(x0, Math.min(ye, yt), w, Math.abs(yt - ye));    // 목표 쪽 (이익 구간)
      ctx.fillStyle = '#f23645'; ctx.fillRect(x0, Math.min(ye, ys), w, Math.abs(ys - ye));                              // 손절 쪽 (손실 구간)
      ctx.globalAlpha = 0.9; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#f23645'; ctx.beginPath(); ctx.moveTo(x0, ys); ctx.lineTo(x1, ys); ctx.stroke();
      ctx.strokeStyle = '#089981'; ctx.beginPath(); ctx.moveTo(x0, yt); ctx.lineTo(x1, yt); ctx.stroke();
      ctx.setLineDash([]); ctx.strokeStyle = '#8a94a6'; ctx.beginPath(); ctx.moveTo(x0, ye); ctx.lineTo(x1, ye); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x0, ye); ctx.lineTo(x1, yx); ctx.stroke();    // 진입 → 청산
      ctx.fillStyle = '#e8eaf0'; ctx.beginPath(); ctx.moveTo(x0 - 5, ye - 9); ctx.lineTo(x0 + 5, ye - 9); ctx.lineTo(x0, ye - 1); ctx.closePath(); ctx.fill();   // 숏 진입 ▼
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x1, yx, 4, 0, 7); ctx.fill();
      ctx.font = 'bold 11px sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = x1 > pl.w - 90 ? 'right' : 'left';
      ctx.fillText(t.why + ' ' + sg(t.g), x1 + (ctx.textAlign === 'left' ? 7 : -7), yx - 10);
      ctx.restore();
    });
  };
  function render() {
    if (!listEl) return;
    listEl.innerHTML = '';
    if (!data) { var m = el('div', 'muted'); m.textContent = msg; listEl.appendChild(m); return; }
    var info = el('div', 'muted'); info.textContent = '규칙: ' + data.rule + ' (백테스트, 실제 주문 아님)'; listEl.appendChild(info);
    var all = [], k;
    for (k in data.syms) data.syms[k].trades.forEach(function (t) { all.push({ k: k, t: t }); });
    all.sort(function (a, b) { return b.t.t0 - a.t.t0; });
    var tot = 0; all.forEach(function (o) { tot += o.t.g; });
    var s = el('div', 'muted'); s.textContent = all.length + '번 · 합계 ' + sg(tot); listEl.appendChild(s);
    all.forEach(function (o) {
      var r = el('div', 'nwi'), t = o.t; r.style.cursor = 'pointer';
      r.textContent = shortName(o.k) + ' 숏 ' + ts(t.t0) + ' → ' + t.why + ' ' + sg(t.g); r.style.color = t.g > 0 ? '#089981' : '#f23645';
      r.onclick = function () { var p = J.active(), sym = o.k.indexOf('-') > 0 ? o.k.slice(0, 3) + 'USDT' : o.k; if (p && p.cfg.s !== sym) J.openSymbol(sym); };
      listEl.appendChild(r);
    });
  }
  J.side.register('bot', { label: '봇 거래', title: '봇 거래 기록 (최근 3개월)', icon: 'list', order: 64,
    mount: function (c) {
      statEl = el('div', 'sec');
      var row = el('div', 'frm'), lb = el('label'), cb = el('input'), rb = el('button', 'sbtn', '새로고침'); cb.type = 'checkbox'; cb.checked = D.on;
      cb.onchange = function () { D.on = cb.checked; save(); }; lb.appendChild(cb); lb.appendChild(document.createTextNode('차트에 진입·손절·익절 표시'));
      rb.type = 'button'; rb.onclick = function () { load(); }; row.appendChild(lb); row.appendChild(rb); statEl.appendChild(row);
      var sc = el('div', 'dscroll'); listEl = el('div', 'nwl'); sc.appendChild(listEl); c.appendChild(statEl); c.appendChild(sc); render();
    }, onShow: function () { render(); } });
  setTimeout(load, 2000);
})();
