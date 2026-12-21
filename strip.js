/* 옆 봉 붙이기: 차트 오른쪽 끝에 다른 시간대(상위·하위)의 가장 최신 캔들 몇 개를 따로 붙여 보여 준다.
   차트 칸마다 설정(cfg.mt = { tf, n }), 머리글의 ▥ 버튼으로 켜고 끔. 가격 눈금은 본 차트와 같다. */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var CW = 9, GAP = 5, PADL = 10;
  function width(n) { return PADL + n * (CW + GAP) + 24; }
  function key(p) { var m = p.cfg.mt; return m ? p.cfg.s + '|' + m.tf + '|' + m.n : ''; }

  function load(p) {
    var m = p.cfg.mt, k = key(p), st = p._mt = { key: k, bars: [], un: null }; if (!m) return;
    var url = J.REST + '/kline?category=linear&symbol=' + p.cfg.s + '&interval=' + m.tf + '&limit=' + m.n;
    J.Api.get(url, 5000).then(function (j) {
      if (p._mt !== st || j.retCode !== 0) return;
      st.bars = j.result.list.map(function (r) { return { time: Math.floor(+r[0] / 1000), open: +r[1], high: +r[2], low: +r[3], close: +r[4] }; }).reverse();
      J.Draw.ver++;
    }).catch(function () {});
    st.un = J.Feed.sub('kline.' + m.tf + '.' + p.cfg.s, function (msg) {
      if (p._mt !== st || !st.bars.length) return;
      msg.data.forEach(function (x) {
        var b = { time: Math.floor(x.start / 1000), open: +x.open, high: +x.high, low: +x.low, close: +x.close }, last = st.bars[st.bars.length - 1];
        if (b.time === last.time) st.bars[st.bars.length - 1] = b; else if (b.time > last.time) { st.bars.push(b); if (st.bars.length > m.n) st.bars.shift(); }
      });
      J.Draw.ver++;
    });
  }
  function stop(p) { if (p._mt && p._mt.un) { try { p._mt.un(); } catch (e) {} } p._mt = null; }
  function reserve(p) {       // 붙인 봉 자리만큼 본 차트의 오른쪽을 비운다
    var m = p.cfg.mt, ts = p.chart.timeScale(), bs = ts.options().barSpacing || 6;
    try { ts.applyOptions({ rightOffset: m ? Math.ceil((width(m.n) + 8) / bs) : 6 }); } catch (e) {}
  }

  J.stripDraw = function (p, ctx, pl) {
    var m = p.cfg.mt; if (p.cfg._mini) return;
    if (!m) { if (p._mt) { stop(p); reserve(p); } return; }
    if (!p._mt || p._mt.key !== key(p)) { stop(p); load(p); reserve(p); }
    var bars = p._mt.bars, W = width(m.n), x0 = pl.w - W; if (!bars.length) return;
    var cs = getComputedStyle(document.documentElement), bg = (J.chartCfg && J.chartCfg().bg) || cs.getPropertyValue('--bg').trim() || '#fff';
    var up = cs.getPropertyValue('--cup').trim() || '#26a69a', dn = cs.getPropertyValue('--cdn').trim() || '#ef5350', line = cs.getPropertyValue('--line').trim() || '#888', muted = cs.getPropertyValue('--muted').trim() || '#888';
    ctx.save();
    ctx.globalAlpha = 0.94; ctx.fillStyle = bg; ctx.fillRect(x0, 0, W, pl.h); ctx.globalAlpha = 1;
    ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(x0 + 0.5, 0); ctx.lineTo(x0 + 0.5, pl.h); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = '11px sans-serif'; ctx.fillStyle = muted; ctx.textBaseline = 'top'; ctx.fillText(J.tfInfo(m.tf)[0] + ' 최신 ' + bars.length + '개', x0 + PADL, 4);
    bars.forEach(function (b, i) {
      var x = x0 + PADL + i * (CW + GAP), c = b.close >= b.open ? up : dn;
      var yo = p.pToY(b.open), yc = p.pToY(b.close), yh = p.pToY(b.high), yl = p.pToY(b.low); if (yo == null || yc == null || yh == null || yl == null) return;
      ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x + CW / 2, yh); ctx.lineTo(x + CW / 2, yl); ctx.stroke();
      ctx.fillRect(x, Math.min(yo, yc), CW, Math.max(1.5, Math.abs(yc - yo)));
    });
    ctx.restore();
  };

  // 머리글 버튼 → 작은 설정 창
  var pop = null;
  function close() { if (pop) { pop.remove(); pop = null; } }
  J.stripMenu = function (p, btn) {
    close(); var m = p.cfg.mt || null;
    pop = el('div', 'stpop'); var r = btn.getBoundingClientRect();
    pop.style.cssText = 'position:fixed;z-index:60;top:' + (r.bottom + 4) + 'px;left:' + Math.max(8, Math.min(innerWidth - 250, r.left - 160)) + 'px;width:240px;padding:10px;background:var(--panel);color:var(--fg);border:1px solid var(--line);border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.35);font-size:13px';
    pop.onclick = function (e) { e.stopPropagation(); };
    var on = el('label'), cb = el('input'); cb.type = 'checkbox'; cb.checked = !!m; on.appendChild(cb); on.appendChild(document.createTextNode(' 오른쪽에 다른 시간대 최신 봉 붙이기')); pop.appendChild(on);
    var tr = el('div'), ts = el('select'); tr.style.marginTop = '8px'; tr.appendChild(document.createTextNode('시간대 '));
    J.TFS.filter(function (t) { return t[1] !== 'Y' && t[1] !== '10s'; }).forEach(function (t) { var o = el('option'); o.value = t[1]; o.textContent = t[0]; ts.appendChild(o); });
    ts.value = m ? m.tf : (p.cfg.tf === '240' ? 'D' : p.cfg.tf === 'D' ? 'W' : '240'); tr.appendChild(ts); pop.appendChild(tr);
    var nr = el('div'), ni = el('input'); nr.style.marginTop = '8px'; nr.appendChild(document.createTextNode('개수 ')); ni.type = 'number'; ni.min = 1; ni.max = 12; ni.value = m ? m.n : 2; ni.style.width = '60px'; nr.appendChild(ni); nr.appendChild(document.createTextNode(' 개 (1~12)')); pop.appendChild(nr);
    var hint = el('div', 'muted'); hint.style.cssText = 'margin-top:8px;font-size:11px;color:var(--muted)'; hint.textContent = '지금 시간대보다 크거나 작은 것 모두 고를 수 있어요. 가격 눈금은 본 차트와 같아요.'; pop.appendChild(hint);
    function apply() {
      var n = Math.max(1, Math.min(12, Math.floor(+ni.value) || 2));
      p.cfg.mt = cb.checked ? { tf: ts.value, n: n } : null; J.saveState && J.saveState(); J.Draw.ver++; p.sig = '';
    }
    cb.onchange = ts.onchange = ni.onchange = apply; ni.oninput = function () { if (+ni.value >= 1) apply(); };
    document.body.appendChild(pop);
    setTimeout(function () { document.addEventListener('click', function f() { close(); document.removeEventListener('click', f); }); }, 0);
  };
})();
