/* 캔들 분석 메모: 도구 막대의 '분석 메모' 버튼을 누르면 "지금(가장 최근) 캔들"에만 분석글을 달 수 있다.
   캔들 위에는 큰 원으로만 보이고, 원을 누르면 펼쳐져서 글을 읽는다. 글은 localStorage('juno.cnote'), 백업에 포함됨 */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var N = J.store('juno.cnote') || [];     // [{ id, s: 종목, t: 캔들 시작(초), tf, x: 글, at: 만든 시각 }]
  var openId = null, editing = false;
  function save() { J.store('juno.cnote', N); }
  function uid() { return 'n' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
  function barIdx(d, t) { var lo = 0, hi = d.length - 1, r = -1; while (lo <= hi) { var m = (lo + hi) >> 1; if (d[m].time <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; }
  function fmtT(n) { var d = new Date(n.t * 1000), p = function (v) { return (v < 10 ? '0' : '') + v; }; return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ' · ' + J.tfInfo(n.tf)[0]; }
  function redraw() { J.Draw.ver++; }

  function close() { var n = N.filter(function (x) { return x.id === openId; })[0]; if (n && !(n.x || '').trim()) { N = N.filter(function (x) { return x !== n; }); save(); } openId = null; editing = false; redraw(); }

  // 현재 선택된 차트의 가장 최근 캔들에 새 메모
  J.cnoteAdd = function () {
    var p = J.active(); if (!p || !p.data.length) return;
    var last = p.data[p.data.length - 1], ex = N.filter(function (x) { return x.s === p.cfg.s && x.tf === p.cfg.tf && x.t === last.time; })[0];
    if (ex) { openId = ex.id; editing = true; redraw(); return; }       // 이 캔들에 이미 있으면 그걸 고친다
    var n = { id: uid(), s: p.cfg.s, t: last.time, tf: p.cfg.tf, x: '', at: Date.now() };
    N.push(n); save(); openId = n.id; editing = true; redraw();
  };

  function card(p, n, pl, cx, cy) {
    var c = el('div', 'cncard');
    var h = el('div', 'cnh'), tt = el('b'); tt.textContent = n.s + ' · ' + fmtT(n); h.appendChild(tt); c.appendChild(h);
    if (editing) {
      var ta = el('textarea'); ta.value = n.x; ta.rows = 5; ta.placeholder = '이 캔들에서 본 것, 근거, 앞으로의 대응…';
      ta.oninput = function () { n.x = ta.value; save(); }; c.appendChild(ta); setTimeout(function () { try { ta.focus(); } catch (e) {} }, 0);
      var r = el('div', 'cnb'), ok = el('button', '', '저장'); ok.type = 'button'; ok.onclick = function (e) { e.stopPropagation(); editing = false; if (!(n.x || '').trim()) close(); else redraw(); };
      r.appendChild(ok); c.appendChild(r);
    } else {
      var t = el('div', 'cnt'); t.textContent = n.x; c.appendChild(t);
      var r2 = el('div', 'cnb'), ed = el('button', '', '수정'), del = el('button', '', '삭제'), cl = el('button', '', '접기'); ed.type = del.type = cl.type = 'button';
      ed.onclick = function (e) { e.stopPropagation(); editing = true; redraw(); };
      del.onclick = function (e) { e.stopPropagation(); if (!confirm('이 분석 메모를 삭제할까요?')) return; N = N.filter(function (x) { return x !== n; }); save(); openId = null; redraw(); };
      cl.onclick = function (e) { e.stopPropagation(); close(); };
      r2.appendChild(ed); r2.appendChild(del); r2.appendChild(cl); c.appendChild(r2);
    }
    c.onclick = function (e) { e.stopPropagation(); };
    return c;
  }

  // 차트가 다시 그려질 때마다 원 위치를 맞춘다 (Panel.draw 에서 호출)
  J.cnoteDraw = function (p, ctx, pl) {
    if (p.cfg._mini) return;
    var host = p.ov && p.ov.parentNode; if (!host) return;
    var layer = p._cnl; if (!layer) { layer = p._cnl = el('div', 'cnl'); host.appendChild(layer); }
    var list = N.filter(function (n) { return n.s === p.cfg.s; });
    var sig = list.map(function (n) { return n.id + ':' + n.t + ':' + n.tf + ':' + (n.x || '').length; }).join('|') + '#' + openId + editing;
    var rebuild = sig !== p._cnSig; p._cnSig = sig;
    if (rebuild) layer.innerHTML = '';
    layer.style.width = pl.w + 'px'; layer.style.height = pl.h + 'px';
    var stack = {};
    list.forEach(function (n, k) {
      var i = barIdx(p.data, n.t); if (i < 0) return;
      var b = p.data[i], x = p.timeToX(b.time), y = p.pToY(b.high);
      var el1 = layer.querySelector('[data-id="' + n.id + '"]');
      if (!el1) {
        if (!rebuild) return;
        el1 = el('div', 'cndot'); el1.dataset.id = n.id; el1.title = '분석 메모 (누르면 펼쳐져요)';
        el1.onclick = function (e) { e.stopPropagation(); if (openId === n.id) close(); else { if (openId) close(); openId = n.id; editing = false; redraw(); } };
        layer.appendChild(el1);
      }
      var key = Math.round(x || -9999), off = (stack[key] = (stack[key] || 0) + 1) - 1;
      if (x == null || y == null || x < -20 || x > pl.w + 20) { el1.style.display = 'none'; return; }
      el1.style.display = ''; el1.style.left = x + 'px'; el1.style.top = Math.max(14, y - 20 - off * 26) + 'px';
      if (openId === n.id && rebuild) {
        var c = card(p, n, pl); c.dataset.card = n.id; layer.appendChild(c);
      }
      var cd = layer.querySelector('[data-card="' + n.id + '"]');
      if (cd) {
        var w = cd.offsetWidth || 240, left = x + 18 + w > pl.w ? Math.max(4, x - 18 - w) : x + 18;
        cd.style.left = left + 'px'; cd.style.top = Math.max(4, Math.min(pl.h - (cd.offsetHeight || 120) - 4, y - 30)) + 'px';
      }
    });
  };

  // 도구 막대 버튼 (그림 도구가 아니라 눌러서 바로 실행)
  function addBtn() {
    var box = document.getElementById('tools'); if (!box || box.querySelector('[data-cn]')) return;
    var b = el('button', 'tbtn', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><path d="M9 12h6M12 9v6"/></svg>'); b.type = 'button'; b.dataset.cn = '1'; b.title = '분석 메모: 지금(가장 최근) 캔들에 분석글 달기';
    b.onclick = function () { J.cnoteAdd(); };
    var sep = box.querySelector('.tsep'); box.insertBefore(b, sep || null);
  }
  addBtn(); setTimeout(addBtn, 300); setTimeout(addBtn, 1500);
  var css = document.createElement('style');
  css.textContent = '.cnl{position:absolute;left:0;top:0;z-index:5;pointer-events:none;overflow:hidden}' +
    '.cndot{position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:var(--accent);opacity:.88;border:2px solid var(--bg);box-shadow:0 1px 4px rgba(0,0,0,.35);cursor:pointer;pointer-events:auto}' +
    '.cndot:hover{opacity:1;transform:scale(1.12)}' +
    '.cncard{position:absolute;width:240px;max-width:80%;background:var(--panel);color:var(--fg);border:1px solid var(--line);border-radius:10px;padding:8px 10px;box-shadow:0 4px 16px rgba(0,0,0,.35);pointer-events:auto;font-size:12px}' +
    '.cncard .cnh{color:var(--muted);margin-bottom:5px;font-size:11px}.cncard .cnt{white-space:pre-wrap;line-height:1.5;max-height:240px;overflow:auto}' +
    '.cncard textarea{width:100%;resize:vertical;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:8px;padding:6px;font:inherit}' +
    '.cncard .cnb{display:flex;gap:6px;margin-top:6px;justify-content:flex-end}.cncard .cnb button{background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:2px 10px;cursor:pointer;color:var(--fg);font-size:12px}';
  document.head.appendChild(css);
})();
