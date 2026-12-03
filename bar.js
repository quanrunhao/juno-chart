/* 맨 아래 띠: 고정/즐겨찾기 종목 시세, 환율, 김프, 한국 시간 */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, fmt = J.fmt;
  var bar = el('div'); bar.id = 'bar';
  var marq = el('div'); marq.id = 'marq'; var trk = el('div', 'trk'); marq.appendChild(trk);
  var fx = el('div', 'fx'); var clock = el('span', '', ''); fx.appendChild(el('span', '', ''));
  bar.appendChild(marq); bar.appendChild(fx); bar.appendChild(clock); document.body.appendChild(bar);
  var fxEl = fx.firstChild, syms = '';

  function build() {
    var list = (J.lists ? J.lists() : ['BTCUSDT', 'ETHUSDT']).slice(0, 24);
    var key = list.join(',');
    if (key === syms) return; syms = key;
    var one = list.map(function (s) {
      J.T.watch(s);
      return '<a data-s="' + s + '"><b>' + J.baseOf(s) + '</b><span class="p"></span> <span class="c"></span></a>';
    }).join('');
    trk.innerHTML = one + one;            // 끊김 없이 흐르도록 두 번 이어 붙인다
    trk.style.animationDuration = Math.max(20, list.length * 6) + 's';
    update();
  }
  function update() {
    Array.prototype.forEach.call(trk.querySelectorAll('a'), function (a) {
      var m = J.T.map[a.dataset.s]; if (!m) return;
      a.querySelector('.p').textContent = J.fmtPrice(a.dataset.s, m.last);
      var c = a.querySelector('.c'); c.textContent = isFinite(m.pct) ? (m.pct >= 0 ? '+' : '') + m.pct.toFixed(2) + '%' : '';
      c.className = 'c ' + (m.pct >= 0 ? 'up' : 'down');
    });
  }
  trk.addEventListener('click', function (e) { var a = e.target.closest('a'); if (a) J.openSymbol(a.dataset.s); });
  J.on('lists', build);
  J.T.on(function () { build(); update(); });
  build();

  // 환율 · 김프 (업비트 원화 가격이 받아질 때만 보인다)
  var rate = null, krwBtc = null;
  function fxText() {
    var bt = J.T.map.BTCUSDT; if (!rate) { fxEl.textContent = ''; return; }
    var t = '환율 <b>₩' + fmt(rate, 0) + '</b>';
    if (krwBtc && bt && bt.last) { var k = (krwBtc / (rate * bt.last) - 1) * 100; t += ' · 김프 <b class="' + (k >= 0 ? 'up' : 'down') + '">' + (k >= 0 ? '+' : '') + k.toFixed(2) + '%</b>'; }
    fxEl.innerHTML = t;
  }
  function loadFx() {
    try {
      fetch('https://api.upbit.com/v1/ticker?markets=KRW-USDT,KRW-BTC').then(function (r) { return r.json(); }).then(function (a) {
        a.forEach(function (x) { if (x.market === 'KRW-USDT') rate = x.trade_price; if (x.market === 'KRW-BTC') krwBtc = x.trade_price; });
        fxText();
      }).catch(function () {});
    } catch (e) {}
  }
  loadFx(); setInterval(function () { if (!document.hidden) loadFx(); }, 20000); J.T.on(fxText);

  var fmtKst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  function tick() { clock.textContent = 'KST ' + fmtKst.format(new Date()); }
  tick(); setInterval(tick, 1000);
})();
