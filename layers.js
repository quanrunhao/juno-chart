/* 레이어: 현재 차트의 지표와 그림(선, 도형, 텍스트)을 한눈에 보고 선택, 숨김, 삭제 */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var box, list, timer = null, lastSig = '';
  var NAMES = { trend: '추세선', ray: '연장선', hline: '수평선', vline: '수직선', rect: '사각형', fib: '피보나치', text: '텍스트', measure: '자', rr: '손익비 박스', callout: '말풍선', pin: '시간·가격 표시', brush: '브러시', channel: '평행 채널' };
  var EYE = '<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 6.1A9 9 0 0112 6c6 0 10 6 10 6a17 17 0 01-3.2 3.7M6.4 6.9C3.7 8.7 2 12 2 12s4 7 10 7c1.6 0 3-.4 4.2-1M9.9 9.9a3 3 0 004.2 4.2"/></svg>';

  function drawName(d) { return (NAMES[d.type] || d.type) + (d.txt ? ' · ' + d.txt : ''); }
  function sigOf() {
    var p = J.active(); if (!p) return '';
    var g = J.getSel();
    return [p.cfg.s, panelsIdx(p), (p.cfg.ind || []).map(function (i) { return i.id + J.indName(i) + (i.vis ? 1 : 0); }).join(','),
      J.Draw.list(p.cfg.s).map(function (d) { return d.id + (d.hid ? 1 : 0) + (d.lock ? 'L' : '') + (d.ghost ? 'G' : '') + (d.txt || '') + (d.col || ''); }).join(','),
      g.draw ? g.draw.id : '', g.ind ? g.ind.ind.id : '', J.hideAll('draw') ? 'D' : '', J.hideAll('ind') ? 'I' : ''].join('|');
  }
  function panelsIdx(p) { return J.panels().indexOf(p) + 1; }

  function row(label, color, hidden, selected, onSel, onEye, onDel, lock, ghost, onGear) {
    var r = el('div', 'lyr' + (selected ? ' sel' : '') + (hidden ? ' off' : ''));
    var dot = el('i'); if (color) dot.style.background = color; r.appendChild(dot);
    var nm = el('span', 'nm', ''); nm.textContent = label; r.appendChild(nm);
    var eye = el('button', 'eye', hidden ? EYE_OFF : EYE); eye.type = 'button'; eye.title = hidden ? '보이기' : '숨기기';
    eye.onclick = function (e) { e.stopPropagation(); onEye(); };
    var del = el('button', 'x', '✕'); del.type = 'button'; del.title = '삭제'; del.onclick = function (e) { e.stopPropagation(); onDel(); };
    if (onGear) { var gr = el('button', 'gearbtn', '⚙'); gr.type = 'button'; gr.title = '설정'; gr.onclick = function (e) { e.stopPropagation(); onGear(); }; r.appendChild(gr); }
    if (ghost) {
      var gh = el('button', 'gh', '👻'); gh.type = 'button'; gh.title = ghost.on ? '유령 풀기 (다시 선택/이동 가능)' : '유령으로 만들기 (보이지만 터치·이동 안 됨)';
      gh.style.opacity = ghost.on ? 1 : .35; gh.onclick = function (e) { e.stopPropagation(); ghost.fn(); }; r.appendChild(gh);
    }
    if (lock) {
      var lk = el('button', 'lk', lock.on ? '🔒' : '🔓'); lk.type = 'button'; lk.title = lock.on ? '고정 풀기' : '고정하기'; lk.style.opacity = lock.on ? 1 : .4;
      lk.onclick = function (e) { e.stopPropagation(); lock.fn(); }; r.appendChild(lk);
    }
    r.appendChild(eye); r.appendChild(del); r.onclick = onSel;
    return r;
  }
  function render() {
    if (!list) return;
    var p = J.active(); lastSig = sigOf(); list.innerHTML = '';
    if (!p) return;
    var g = J.getSel();
    function head(txt, key, what) {
      var h = el('h4', 'lyrhead'), sp = el('span'); sp.textContent = txt; h.appendChild(sp);
      var b = el('button', 'lyrall' + (J.hideAll(key) ? ' on' : ''), J.hideAll(key) ? what + ' 전체 보이기' : what + ' 전체 숨기기'); b.type = 'button';
      b.title = J.hideAll(key) ? '숨겨 둔 ' + what + '을(를) 다시 보입니다 (개별 숨김 설정은 그대로 유지돼요)' : what + ' 전체를 한 번에 숨깁니다 (개별 숨김 설정은 건드리지 않아요)';
      b.onclick = function () { J.hideAll(key, !J.hideAll(key)); render(); };
      h.appendChild(b); list.appendChild(h);
    }
    head('지표 · 차트 ' + panelsIdx(p) + ' (' + p.cfg.s + ')', 'ind', '지표');
    var inds = p.cfg.ind || [];
    if (!inds.length) list.appendChild(el('div', 'muted', '지표가 없습니다.'));
    inds.slice().reverse().forEach(function (ind) {
      list.appendChild(row(J.indName(ind), ind.color, !ind.vis, g.ind && g.ind.ind === ind,
        function () { J.selectInd(p, ind); },
        function () { ind.vis = !ind.vis; J.saveState(); J.commitInd(p); },
        function () { p.cfg.ind = p.cfg.ind.filter(function (x) { return x !== ind; }); if (g.ind && g.ind.ind === ind) J.selectInd(null, null); J.commitInd(p); },
        null, null, function () { J.SD && J.SD.openInd(p, ind); }));
    });
    head('그림 · ' + p.cfg.s + ' (같은 종목 차트에 모두 보임)', 'draw', '그림');
    var ds = J.Draw.list(p.cfg.s);
    if (!ds.length) list.appendChild(el('div', 'muted', '그린 선이나 텍스트가 없습니다.'));
    ds.slice().reverse().forEach(function (d) {
      list.appendChild(row(drawName(d), d.col || J.css('--accent'), !!d.hid, g.draw && g.draw.id === d.id,
        function () { if (d.ghost) return; if (d.hid) { d.hid = false; J.Draw.save(); } J.selectDraw(p.cfg.s, d.id); },
        function () { d.hid = !d.hid; J.Draw.save(); },
        function () { J.deleteDraw(p.cfg.s, d.id); }, { on: !!d.lock, fn: function () { d.lock = !d.lock; J.Draw.save(); } },
        { on: !!d.ghost, fn: function () { d.ghost = !d.ghost; var g2 = J.getSel().draw; if (d.ghost && g2 && g2.id === d.id) J.selectDraw(null, null); J.Draw.save(); } },
        function () { J.SD && J.SD.openDraw(p.cfg.s, d.id); }));
    });
  }
  function start() { if (!timer) timer = setInterval(function () { if (sigOf() !== lastSig) render(); }, 300); }
  function stop() { clearInterval(timer); timer = null; }
  J.side.register('layers', { label: '레이어', title: '레이어 (지표 · 그림)', icon: 'layers', order: 55,
    mount: function (c) {
      var sc = el('div', 'dscroll'); list = el('div', 'lyrs'); sc.appendChild(list); c.appendChild(sc); render();
    }, onShow: function () { render(); start(); }, onHide: stop });
})();
