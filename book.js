/* 호가: 현재 선택한 차트 종목의 실시간 호가창 (바이비트 웹소켓 orderbook.50) */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, fmt = J.fmt;
  var ROWS = 14;
  var asks = {}, bids = {}, sym = null, unsub = null, shown = false, dirty = false, box = {}, timer = null;

  function stop() { if (unsub) { unsub(); unsub = null; } sym = null; asks = {}; bids = {}; }
  function start() {
    var a = J.active(); if (!a) return;
    if (sym === a.cfg.s && unsub) return;
    stop(); sym = a.cfg.s;
    var s = sym;
    unsub = J.Feed.sub('orderbook.50.' + s, function (m) {
      if (s !== sym) return;
      var d = m.data; if (!d) return;
      if (m.type === 'snapshot') { asks = {}; bids = {}; }
      (d.a || []).forEach(function (r) { if (+r[1] === 0) delete asks[r[0]]; else asks[r[0]] = +r[1]; });
      (d.b || []).forEach(function (r) { if (+r[1] === 0) delete bids[r[0]]; else bids[r[0]] = +r[1]; });
      dirty = true;
    });
    if (box.title) box.title.textContent = s;
    dirty = true;
  }
  function qty(q) { return q >= 1000 ? fmt(q, 0) : q >= 1 ? fmt(q, 2) : fmt(q, 4); }
  function side(map, ascending, cls) {
    var keys = Object.keys(map).sort(function (x, y) { return ascending ? x - y : y - x; }).slice(0, ROWS);
    var cum = 0, list = keys.map(function (k) { cum += map[k]; return { p: k, q: map[k], c: cum }; });
    return list;
  }
  function html(list, cls, max) {
    return list.map(function (r) {
      return '<div class="br ' + cls + '"><i style="width:' + Math.max(1, r.c / max * 100) + '%"></i><span>' + J.fmtPrice(sym, +r.p) + '</span><span>' + qty(r.q) + '</span><span>' + qty(r.c) + '</span></div>';
    }).join('');
  }
  function render() {
    if (!shown || !dirty || !box.asks) return;
    dirty = false;
    var a = side(asks, true), b = side(bids, false);
    var max = Math.max(a.length ? a[a.length - 1].c : 0, b.length ? b[b.length - 1].c : 0, 1e-9);
    box.asks.innerHTML = html(a.slice().reverse(), 'a', max);
    box.bids.innerHTML = html(b, 'b', max);
    var bestA = a.length ? +a[0].p : null, bestB = b.length ? +b[0].p : null;
    var t = J.T && J.T.map[sym], last = t && t.last != null ? t.last : (bestA != null && bestB != null ? (bestA + bestB) / 2 : null);
    box.last.textContent = last != null ? J.fmtPrice(sym, last) : '--';
    box.spread.textContent = bestA != null && bestB != null ? '스프레드 ' + J.fmtPrice(sym, bestA - bestB) + ' (' + ((bestA - bestB) / bestA * 100).toFixed(3) + '%)' : '';
  }

  function mount(c) {
    var wrap = el('div', 'bk');
    var title = el('b', '', ''); var mid = el('div', 'mid');
    var last = el('b', '', '--'), spread = el('span', 'muted', '');
    mid.appendChild(last); mid.appendChild(spread);
    var head = el('div', 'bh'); head.innerHTML = '<span>가격 (USDT)</span><span>수량</span><span>누적</span>';
    var top = el('div', 'sec'); top.style.margin = '8px 12px'; top.style.padding = '6px 10px'; top.appendChild(title);
    var ah = el('div', 'half asks'), bh = el('div', 'half');
    wrap.appendChild(top); wrap.appendChild(head); wrap.appendChild(ah); wrap.appendChild(mid); wrap.appendChild(bh);
    c.appendChild(wrap);
    box = { title: title, asks: ah, bids: bh, last: last, spread: spread };
    if (sym) title.textContent = sym;
  }
  J.on('chartchange', function () { if (shown) start(); });
  J.side.register('book', {
    label: '호가', title: '호가', icon: 'book', order: 20, mount: mount,
    onShow: function () { shown = true; start(); if (!timer) timer = setInterval(render, 200); },
    onHide: function () { shown = false; stop(); clearInterval(timer); timer = null; }
  });
})();
