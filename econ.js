/* 경제지표 일정: 직접 입력한 발표 일정을 목록으로 보고, 차트에 세로선으로 표시 */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var D = J.store('juno.econ') || { ev: [], line: true };
  var COL = { 1: '#8a94a6', 2: '#f0a020', 3: '#e53935' };
  var NAMES = ['CPI (소비자물가)', 'FOMC 금리 결정', 'FOMC 의사록', '비농업 고용', '실업수당 청구', 'PCE 물가', 'PPI (생산자물가)', '소매판매', 'GDP', '파월 연설', 'ISM 제조업', '한국은행 금리 결정'];
  var listEl;
  function save() { J.store('juno.econ', D); J.Draw.ver++; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtT(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function left(t) {
    var m = Math.round((t - Date.now()) / 60000), a = Math.abs(m);
    var s = a >= 1440 ? Math.floor(a / 1440) + '일 ' + Math.floor(a % 1440 / 60) + '시간' : a >= 60 ? Math.floor(a / 60) + '시간 ' + (a % 60) + '분' : a + '분';
    return m >= 0 ? s + ' 남음' : s + ' 지남';
  }
  function render() {
    if (!listEl) return; listEl.innerHTML = '';
    var ev = D.ev.slice().sort(function (a, b) { return a.t - b.t; });
    if (!ev.length) { listEl.appendChild(el('div', 'muted', '등록한 일정이 없습니다. 위에서 날짜와 이름을 넣고 추가하세요.')); return; }
    ev.forEach(function (e) {
      var r = el('div', 'evr' + (e.t < Date.now() ? ' past' : '')), dot = el('i', 'imp'); dot.style.background = COL[e.imp] || COL[2]; r.appendChild(dot);
      var nm = el('div', 'nm'); nm.textContent = e.name; var sm = el('small'); sm.textContent = fmtT(e.t) + ' (내 시간대)'; nm.appendChild(sm); r.appendChild(nm);
      var dd = el('span', 'dd'); dd.textContent = left(e.t); r.appendChild(dd);
      var x = el('button', '', '✕'); x.type = 'button'; x.title = '삭제'; x.onclick = function () { D.ev = D.ev.filter(function (y) { return y !== e; }); save(); render(); }; r.appendChild(x);
      listEl.appendChild(r);
    });
  }
  // 차트에 세로선
  J.econDraw = function (p, ctx, pl) {
    if (!D.line) return;
    D.ev.forEach(function (e) {
      var x = p.timeToX(Math.floor(e.t / 1000)); if (x == null || x < 0 || x > pl.w) return;
      ctx.save(); ctx.strokeStyle = COL[e.imp] || COL[2]; ctx.fillStyle = ctx.strokeStyle; ctx.globalAlpha = e.t < Date.now() ? 0.45 : 0.9;
      ctx.lineWidth = 1; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, pl.h); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = '11px sans-serif'; ctx.save(); ctx.translate(x - 3, 6); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.restore(); ctx.save(); ctx.translate(x + 3, 6); ctx.rotate(Math.PI / 2); ctx.textBaseline = 'top'; ctx.fillText(e.name, 0, 0); ctx.restore();
      ctx.restore();
    });
  };
  J.side.register('econ', { label: '일정', title: '경제지표 일정', icon: 'cal', order: 63,
    mount: function (c) {
      var f = el('div', 'sec'), h = el('h4', '', '일정 추가');
      var nm = el('input', 'sinp'); nm.placeholder = '이름 (예: CPI)'; nm.setAttribute('list', 'econnames');
      var dl = el('datalist'); dl.id = 'econnames'; NAMES.forEach(function (n) { var o = el('option'); o.value = n; dl.appendChild(o); });
      var dt = el('input', 'sinp'); dt.type = 'datetime-local';
      var im = el('select', 'ssel'); [['3', '중요도 높음'], ['2', '보통'], ['1', '낮음']].forEach(function (a) { var o = el('option', '', a[1]); o.value = a[0]; im.appendChild(o); });
      var add = el('button', 'sbtn pri', '추가'); add.type = 'button';
      add.onclick = function () {
        var t = Date.parse(dt.value); if (!nm.value.trim() || isNaN(t)) { alert('이름과 날짜·시간을 넣어주세요.'); return; }
        D.ev.push({ name: nm.value.trim(), t: t, imp: +im.value }); nm.value = ''; save(); render();
      };
      var lb = el('label', 'frm'), cb = el('input'); cb.type = 'checkbox'; cb.checked = D.line;
      cb.onchange = function () { D.line = cb.checked; save(); }; lb.appendChild(cb); lb.appendChild(document.createTextNode('차트에 세로선으로 표시'));
      var tip = el('div', 'muted', '시간은 지금 쓰고 있는 기기의 시간대 기준입니다. (한국에서 쓰면 한국 시간)');
      [h, nm, dl, dt, im, add, lb, tip].forEach(function (x) { f.appendChild(x); });
      var sc = el('div', 'dscroll'); listEl = el('div', 'nwl'); sc.appendChild(listEl); c.appendChild(f); c.appendChild(sc); render();
    }, onShow: render });
})();
