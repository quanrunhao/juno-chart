/* 트리: 거래대금은 크기, 24시간 등락은 색으로 보여주는 히트맵 */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var C = J.store('juno.tree') || { grp: 'crypto', n: 60 };
  var open = false, box, map, hdrInfo;

  function worst(row, sum, side) {
    var mx = -Infinity, mn = Infinity;
    row.forEach(function (r) { mx = Math.max(mx, r.a); mn = Math.min(mn, r.a); });
    var s2 = side * side, t2 = sum * sum; return Math.max(s2 * mx / t2, t2 / (s2 * mn));
  }
  function layout(items, x, y, w, h) {
    var out = [], i = 0;
    while (i < items.length) {
      var side = Math.min(w, h), row = [], sum = 0, wr = Infinity;
      while (i < items.length) {
        var nrow = row.concat([items[i]]), nsum = sum + items[i].a, nw = worst(nrow, nsum, side);
        if (row.length && nw > wr) break;
        row = nrow; sum = nsum; wr = nw; i++;
      }
      var th = sum / side;
      if (w >= h) { var cy = y; row.forEach(function (r) { var rh = r.a / th; out.push({ d: r.d, x: x, y: cy, w: th, h: rh }); cy += rh; }); x += th; w -= th; }
      else { var cx = x; row.forEach(function (r) { var rw = r.a / th; out.push({ d: r.d, x: cx, y: y, w: rw, h: th }); cx += rw; }); y += th; h -= th; }
    }
    return out;
  }
  function color(p) {
    var t = Math.min(1, Math.abs(p) / 6), a = p >= 0 ? [38, 166, 154] : [239, 83, 80], g = [66, 70, 80];
    return 'rgb(' + Math.round(g[0] + (a[0] - g[0]) * t) + ',' + Math.round(g[1] + (a[1] - g[1]) * t) + ',' + Math.round(g[2] + (a[2] - g[2]) * t) + ')';
  }
  function draw() {
    if (!open || !map) return;
    var W = map.clientWidth, H = map.clientHeight; if (W < 50 || H < 50) return;
    var all = J.T.map, syms = Object.keys(all).filter(function (s) {
      var c = J.meta(s).cls; return isFinite(all[s].turn) && all[s].turn > 0 && (C.grp === 'crypto' ? c === 'crypto' : c !== 'crypto');
    }).sort(function (a, b) { return all[b].turn - all[a].turn; }).slice(0, +C.n);
    if (!syms.length) { map.innerHTML = '<div class="wempty">표시할 종목이 없습니다. 시세를 불러오는 중이거나 이 종목군이 없습니다.</div>'; return; }
    var total = syms.reduce(function (t, s) { return t + all[s].turn; }, 0);
    var items = syms.map(function (s) { return { d: s, a: all[s].turn / total * W * H }; });
    var html = layout(items, 0, 0, W, H).map(function (r) {
      var m = all[r.d], b = J.meta(r.d).base, big = r.w > 70 && r.h > 44, fs = Math.max(10, Math.min(26, Math.sqrt(r.w * r.h) / 6));
      return '<a data-s="' + r.d + '" style="left:' + r.x + 'px;top:' + r.y + 'px;width:' + r.w + 'px;height:' + r.h + 'px;background:' + color(m.pct) + ';font-size:' + fs + 'px" title="' + b + ' ' + (m.pct >= 0 ? '+' : '') + m.pct.toFixed(2) + '%">' +
        (r.w > 36 && r.h > 22 ? '<b>' + b + '</b>' : '') + (big ? '<span>' + (m.pct >= 0 ? '+' : '') + m.pct.toFixed(2) + '%</span>' : '') + '</a>';
    }).join('');
    map.innerHTML = html;
  }

  function build() {
    box = el('div'); box.id = 'tree';
    var th = el('div', 'th'); th.appendChild(el('b', '', '히트맵'));
    var g = el('select', 'ssel'); [['crypto', '가상화폐'], ['stock', '주식·지수']].forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; g.appendChild(op); });
    g.value = C.grp; g.onchange = function () { C.grp = g.value; J.store('juno.tree', C); draw(); };
    var n = el('select', 'ssel'); [30, 60, 100, 150].forEach(function (v) { var op = el('option', '', v + '개'); op.value = v; n.appendChild(op); });
    n.value = C.n; n.onchange = function () { C.n = +n.value; J.store('juno.tree', C); draw(); };
    hdrInfo = el('span', 'muted', '크기: 24시간 거래대금 · 색: 24시간 등락 (초록 상승, 빨강 하락)');
    var x = el('button', 'sbtn', '닫기'); x.type = 'button'; x.onclick = toggle;
    th.appendChild(g); th.appendChild(n); th.appendChild(hdrInfo); th.appendChild(el('span', 'sp')); th.appendChild(x);
    map = el('div'); map.id = 'tmap';
    box.appendChild(th); box.appendChild(map); document.body.appendChild(box);
    map.addEventListener('click', function (e) { var a = e.target.closest('a'); if (a) { J.openSymbol(a.dataset.s); toggle(); } });
    new ResizeObserver(draw).observe(map);
  }
  function toggle() {
    if (!box) build();
    open = !open; box.classList.toggle('on', open); J.side.active('tree', open);
    J.T.need('tree', open); if (open) draw();
  }
  J.on('sidepick', function () { if (open) toggle(); });
  J.T.on(function () { if (open) draw(); });
  J.side.register('tree', { overlay: true, label: '트리', title: '히트맵 (거래대금 크기, 등락 색)', icon: 'tree', order: 70, onClick: toggle });
})();
