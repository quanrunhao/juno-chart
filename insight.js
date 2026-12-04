/* 인사이트: 차트와 별개로 시장 전체를 훑어보는 화면. 상단 "차트 / 인사이트" 버튼으로 전환.
   새 항목은 Juno.insight.register(id, { label, order, mount(container), onShow() }) 로 추가한다. */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, root = document.getElementById('insight'), sw = document.getElementById('viewsw');
  var secs = {}, ids = [], cur = null, nav, body;
  var V = J.store('juno.view') || { v: 'chart', s: '' };

  function build() {
    nav = el('div', 'insnav'); body = el('div', 'insbody'); root.appendChild(nav); root.appendChild(body);
  }
  function pick(id) {
    if (!secs[id]) return; cur = id; V.s = id; J.store('juno.view', V);
    ids.forEach(function (k) { secs[k].btn.classList.toggle('on', k === id); secs[k].box.hidden = k !== id; });
    if (!secs[id].mounted) { secs[id].mounted = true; secs[id].def.mount(secs[id].box); }
    if (secs[id].def.onShow) secs[id].def.onShow();
  }
  function setView(v) {
    V.v = v; J.store('juno.view', V);
    document.body.classList.toggle('view-insight', v === 'insight'); root.hidden = v !== 'insight';
    Array.prototype.forEach.call(sw.children, function (b) { b.classList.toggle('on', b.dataset.v === v); });
    if (v === 'insight') { if (!cur && ids.length) pick(secs[V.s] ? V.s : ids[0]); else if (cur && secs[cur].def.onShow) secs[cur].def.onShow(); }
    else window.dispatchEvent(new Event('resize'));
  }
  function register(id, def) {
    var b = el('button', '', ''); b.type = 'button'; b.textContent = def.label; b.onclick = function () { pick(id); };
    var box = el('div', 'inssec'); box.hidden = true;
    secs[id] = { def: def, btn: b, box: box, mounted: false, order: def.order || 50 };
    ids = Object.keys(secs).sort(function (a, c) { return secs[a].order - secs[c].order; });
    nav.innerHTML = ''; ids.forEach(function (k) { nav.appendChild(secs[k].btn); }); body.appendChild(box);
    if (V.v === 'insight' && !cur) setView('insight');
  }
  build();
  Array.prototype.forEach.call(sw.children, function (b) { b.onclick = function () { setView(b.dataset.v); }; });
  J.insight = { register: register, show: function () { setView('insight'); } };
  if (V.v === 'insight') setTimeout(function () { setView('insight'); }, 0);
})();
