/* 오른쪽 사이드 바: 아이콘 메뉴(rail)와 접이식 패널(dock). 각 기능은 side.register 로 등록한다. */
(function () {
  'use strict';
  var J = window.Juno, $ = J.$, el = J.el;
  var S = J.store('juno.side') || {};
  if (S.open == null) S.open = window.innerWidth >= 760;
  if (!S.w) S.w = 420;

  var tabs = {}, ids = [], cur = null;
  var main = $('main');
  var dres = el('div'); dres.id = 'dres'; dres.title = '끌어서 폭 조절';
  var dock = el('div'); dock.id = 'dock';
  var rail = el('div'); rail.id = 'rail'; rail.setAttribute('aria-label', '기능 메뉴');
  var head = el('div', 'dhead'), title = el('b', '', ''), hsp = el('span', 'sp'), hide = el('button', '', '✕');
  hide.type = 'button'; hide.title = '패널 접기'; hide.onclick = function () { setOpen(false); };
  head.appendChild(title); head.appendChild(hsp); head.appendChild(hide);
  var body = el('div', 'dbody');
  dock.appendChild(head); dock.appendChild(body);
  main.appendChild(dres); main.appendChild(dock); main.appendChild(rail);

  function save() { J.store('juno.side', S); }
  function applyWidth() { document.documentElement.style.setProperty('--dw', S.w + 'px'); }
  function applyOpen() { document.body.classList.toggle('dock-closed', !S.open); }
  applyWidth(); applyOpen();

  var ICON = {
    link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/></svg>',
    pos: '<svg viewBox="0 0 24 24"><path d="M3 17l5-6 4 3 8-9"/><path d="M3 21h18"/></svg>',
    check: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v3H9zM8.5 13l2.5 2.5 4.5-5"/></svg>',
    note: '<svg viewBox="0 0 24 24"><path d="M5 3h11l3 3v15H5zM8 9h8M8 13h8M8 17h5"/></svg>',
    news: '<svg viewBox="0 0 24 24"><path d="M4 5h13v14H6a2 2 0 01-2-2zM17 9h3v8a2 2 0 01-2 2M7 9h7M7 13h7"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    list: '<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></svg>',
    book: '<svg viewBox="0 0 24 24"><path d="M3 6h9M3 10h6M3 14h8M12 18h9M15 14h6M13 10h8"/></svg>',
    filter: '<svg viewBox="0 0 24 24"><path d="M3 5h18l-7 8v6l-4-2v-4z"/></svg>',
    bell: '<svg viewBox="0 0 24 24"><path d="M6 17V11a6 6 0 1112 0v6l1.5 2h-15zM10 21h4"/></svg>',
    fx: '<svg viewBox="0 0 24 24"><path d="M4 18c3 0 3-12 6-12M5 12h6M13 10l6 8M19 10l-6 8"/></svg>',
    tpl: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M10 10v10"/></svg>',
    layers: '<svg viewBox="0 0 24 24"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg>',
    sync: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0113.7-5.6L20 8M20 4v4h-4M20 12a8 8 0 01-13.7 5.6L4 16M4 20v-4h4"/></svg>',
    tree: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="11" height="11"/><rect x="14" y="3" width="7" height="6"/><rect x="14" y="9" width="7" height="5"/><rect x="3" y="14" width="7" height="7"/><rect x="10" y="14" width="11" height="7"/></svg>'
  };

  function buildRail() {
    rail.innerHTML = '';
    ids.sort(function (a, b) { return tabs[a].order - tabs[b].order; });
    ids.forEach(function (id) {
      var t = tabs[id], b = el('button', 'rbtn'); b.type = 'button'; b.title = t.title || t.label;
      var ic = el('span', 'dot', ICON[t.icon] || ''); ic.setAttribute('data-n', ''); b.appendChild(ic); b.appendChild(el('span', '', t.label));
      b.onclick = function () { if (t.overlay) t.onClick(); else { J.emit('sidepick', id); pick(id); } };
      t.btn = b; t.dotEl = ic; rail.appendChild(b);
    });
    mark();
  }
  function mark() {
    ids.forEach(function (id) { var t = tabs[id]; if (!t.overlay) t.btn.classList.toggle('on', S.open && cur === id); });
  }

  function register(id, o) {
    tabs[id] = o; o.order = o.order || 99; if (ids.indexOf(id) < 0) ids.push(id);
    if (!o.overlay) {
      o.pane = el('div', 'dtab'); o.pane.id = 'tab-' + id; body.appendChild(o.pane);
    }
    buildRail();
  }
  function showTab(id) {
    if (cur && tabs[cur] && cur !== id) { tabs[cur].pane.classList.remove('on'); if (tabs[cur].onHide) tabs[cur].onHide(); }
    var t = tabs[id]; if (!t) return;
    if (!t.mounted) { t.mounted = true; t.mount(t.pane); }
    t.pane.classList.add('on'); title.textContent = t.title || t.label;
    cur = id; S.tab = id; save();
    if (t.onShow) t.onShow();
  }
  function setOpen(f) {
    S.open = !!f; save(); applyOpen();
    if (!f && cur && tabs[cur] && tabs[cur].onHide) tabs[cur].onHide();
    if (f && cur && tabs[cur] && tabs[cur].onShow) tabs[cur].onShow();
    mark();
  }
  function pick(id) {
    if (S.open && cur === id) { setOpen(false); return; }
    var wasOpen = S.open; S.open = true; applyOpen();
    if (cur !== id) showTab(id); else if (!wasOpen && tabs[id].onShow) tabs[id].onShow();
    save(); mark();
  }
  function badge(id, n) { var t = tabs[id]; if (t && t.dotEl) t.dotEl.setAttribute('data-n', n ? String(n) : ''); }
  function active(id, f) { var t = tabs[id]; if (t && t.btn) t.btn.classList.toggle('on', !!f); }

  // 지표 / 템플릿 창은 코어가 만든 요소를 패널 안으로 옮겨 쓴다
  register('ind', { label: '지표', title: '지표', icon: 'fx', order: 50,
    mount: function (c) { c.appendChild($('ind')); }, onShow: function () { J.showInd(true); }, onHide: function () { J.showInd(false); } });
  register('tpl', { label: '템플릿', title: '템플릿', icon: 'tpl', order: 60,
    mount: function (c) { c.appendChild($('tpl')); }, onShow: function () { J.showTpl(true); }, onHide: function () { J.showTpl(false); } });
  J.on('dockclose', function () { setOpen(false); });

  // 폭 조절
  dres.addEventListener('pointerdown', function (e) {
    dres.setPointerCapture(e.pointerId); dres.classList.add('drag');
    function mv(ev) { S.w = Math.max(280, Math.min(760, Math.round(window.innerWidth - rail.offsetWidth - ev.clientX))); applyWidth(); }
    function up() { dres.classList.remove('drag'); dres.removeEventListener('pointermove', mv); dres.removeEventListener('pointerup', up); save(); }
    dres.addEventListener('pointermove', mv); dres.addEventListener('pointerup', up);
  });

  J.side = { register: register, badge: badge, active: active, open: function (id) { if (!(S.open && cur === id)) pick(id); }, isOpen: function (id) { return S.open && cur === id; } };

  // 모든 모듈이 등록된 뒤 처음 화면을 정한다
  setTimeout(function () {
    var first = tabs[S.tab] && !tabs[S.tab].overlay ? S.tab : (ids.filter(function (i) { return !tabs[i].overlay; })[0]);
    if (first) showTab(first);
    applyOpen(); mark();
  }, 0);
})();
