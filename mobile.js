/* 폰 화면(폭 600px 이하) 전용: 양옆 줄을 숨기고 차트를 넓게 쓰고, 트레이딩뷰처럼 아래 막대(종목·그리기·지표·메뉴)와 '분석 허브' 시트를 둔다.
   PC·아이패드에는 아무 영향이 없다(CSS 미디어 쿼리). 기능은 기존 버튼을 대신 눌러 주는 방식이라 새 기능은 없다. */
(function () {
  'use strict';
  var J = window.Juno; if (!J || window.__alarm) return;
  function $(i) { return document.getElementById(i); }
  function el(t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }

  var css = document.createElement('style');
  css.textContent =
    '#mbar, #mhub { display: none; }' +
    '@media (max-width: 600px) {' +
    '  body { padding-bottom: calc(54px + env(safe-area-inset-bottom)); }' +
    '  #rail, #bar { display: none !important; }' +
    '  #errbar { bottom: calc(54px + env(safe-area-inset-bottom)) !important; }' +
    '  #tools { display: none; }' +
    '  body.m-tools #tools { display: flex; position: fixed; left: 0; top: 44px; bottom: calc(54px + env(safe-area-inset-bottom)); z-index: 55; overflow-y: auto; background: var(--panel); border-right: 1px solid var(--line); box-shadow: 6px 0 20px #0005; }' +
    '  #dock { right: 0 !important; top: 44px !important; bottom: calc(54px + env(safe-area-inset-bottom)) !important; width: 100vw !important; }' +
    '  #mbar { display: flex; position: fixed; left: 0; right: 0; bottom: 0; z-index: 70; height: calc(54px + env(safe-area-inset-bottom)); padding: 6px 8px env(safe-area-inset-bottom); background: var(--panel); border-top: 1px solid var(--line); align-items: center; }' +
    '  #mbar button { flex: none; height: 40px; margin: 0 4px; border: 1px solid var(--line); border-radius: 20px; background: var(--bg); color: var(--fg); font: inherit; font-size: 14px; display: flex; align-items: center; justify-content: center; padding: 0 14px; white-space: nowrap; }' +
    '  #mbar button svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }' +
    '  #mbar .msym { flex: 1; min-width: 0; margin-left: 0; justify-content: flex-start; font-weight: 700; overflow: hidden; text-overflow: ellipsis; }' +
    '  #mbar .msym small { color: var(--muted); font-weight: 500; margin-left: 6px; }' +
    '  #mbar button.on { background: var(--accent); border-color: var(--accent); color: #fff; }' +
    '  #mhub.open { display: flex; position: fixed; inset: 0; z-index: 90; background: rgba(0,0,0,.55); align-items: flex-end; }' +
    '  #mhub .sheet { width: 100%; max-height: 88vh; overflow-y: auto; background: var(--panel); border-radius: 22px 22px 0 0; padding: 8px 14px calc(18px + env(safe-area-inset-bottom)); box-shadow: 0 -10px 40px #0008; }' +
    '  #mhub .grab { width: 44px; height: 5px; border-radius: 3px; background: var(--line); margin: 4px auto 10px; }' +
    '  #mhub .mh { display: flex; align-items: center; justify-content: center; position: relative; height: 44px; font-weight: 700; font-size: 17px; margin-bottom: 8px; }' +
    '  #mhub .mh button { position: absolute; right: 0; top: 0; width: 44px; height: 44px; border-radius: 22px; border: 1px solid var(--line); background: var(--bg); color: var(--fg); font-size: 18px; }' +
    '  #mhub .mg { display: grid; grid-template-columns: repeat(3, 1fr); grid-gap: 8px; margin-bottom: 14px; }' +
    '  #mhub .mt { font-size: 12px; color: var(--muted); margin: 10px 4px 6px; }' +
    '  #mhub .mg button { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 78px; padding: 10px 4px 8px; border-radius: 12px; border: 1px solid var(--line); background: var(--bg); color: var(--fg); font: inherit; font-size: 13px; }' +
    '  #mhub .mg button svg { width: 26px; height: 26px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; margin-bottom: 6px; }' +
    '  #mhub .mg button .ic { font-size: 22px; line-height: 26px; margin-bottom: 6px; }' +
    '}';
  document.head.appendChild(css);

  var ICO = {
    pen: '<svg viewBox="0 0 24 24"><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/></svg>',
    fx: '<svg viewBox="0 0 24 24"><path d="M4 18c3 0 3-12 6-12M5 12h6M13 10l6 8M19 10l-6 8"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>'
  };

  var bar = el('div'); bar.id = 'mbar';
  var bSym = el('button', 'msym', '--'), bPen = el('button', '', ICO.pen), bFx = el('button', '', ICO.fx), bMore = el('button', '', ICO.more);
  [bSym, bPen, bFx, bMore].forEach(function (b) { b.type = 'button'; bar.appendChild(b); });
  bPen.setAttribute('aria-label', '그리기'); bFx.setAttribute('aria-label', '지표'); bMore.setAttribute('aria-label', '메뉴');
  document.body.appendChild(bar);

  function railBtn(label) {
    var bs = document.querySelectorAll('#rail .rbtn');
    for (var i = 0; i < bs.length; i++) { var sp = bs[i].querySelectorAll('span'); if (sp.length && sp[sp.length - 1].textContent === label) return bs[i]; }
    return null;
  }
  function closeTools() { document.body.classList.remove('m-tools'); bPen.classList.remove('on'); }

  bSym.onclick = function () { var p = J.active && J.active(); if (p && p.symBtn) p.symBtn.click(); };
  bPen.onclick = function () { var on = !document.body.classList.contains('m-tools'); document.body.classList.toggle('m-tools', on); bPen.classList.toggle('on', on); };
  $('tools').addEventListener('click', function (e) { if (e.target.closest && e.target.closest('button')) setTimeout(closeTools, 50); });
  bFx.onclick = function () { closeTools(); var b = railBtn('지표'); if (b) b.click(); };

  // ----- 분석 허브 시트: 오른쪽 메뉴 줄의 버튼들을 큰 버튼으로 펼친다 -----
  var hub = el('div'); hub.id = 'mhub';
  hub.addEventListener('click', function (e) { if (e.target === hub) closeHub(); });
  document.body.appendChild(hub);
  function closeHub() { hub.classList.remove('open'); }
  function openHub() {
    closeTools();
    hub.innerHTML = '';
    var sheet = el('div', 'sheet'); hub.appendChild(sheet);
    sheet.appendChild(el('div', 'grab'));
    var mh = el('div', 'mh', '분석 허브'), x = el('button', '', '✕'); x.type = 'button'; x.onclick = closeHub; mh.appendChild(x); sheet.appendChild(mh);
    function section(title) { sheet.appendChild(el('div', 'mt', title)); var g = el('div', 'mg'); sheet.appendChild(g); return g; }
    var g1 = section('메뉴'), rb = document.querySelectorAll('#rail .rbtn');
    Array.prototype.forEach.call(rb, function (orig) {
      var b = el('button', '', orig.innerHTML); b.type = 'button';
      var d = b.querySelector('.dot'); if (d) d.removeAttribute('data-n');
      b.onclick = function () { closeHub(); orig.click(); };
      g1.appendChild(b);
    });
    var g2 = section('화면');
    [['🌓', '테마 바꾸기', 'themebtn'], ['↻', '새로고침', 'reload']].forEach(function (a) {
      var b = el('button', '', '<span class="ic">' + a[0] + '</span>' + a[1]); b.type = 'button';
      b.onclick = function () { closeHub(); var o = $(a[2]); if (o) o.click(); };
      g2.appendChild(b);
    });
    var iv = el('button', '', '<span class="ic">📊</span>인사이트'); iv.type = 'button';
    iv.onclick = function () { closeHub(); var o = document.querySelector('#viewsw button[data-v="insight"]'); if (o) o.click(); };
    g2.appendChild(iv);
    hub.classList.add('open');
  }
  bMore.onclick = openHub;

  // 아래 막대의 종목·시간대 글자
  var TFN = { '10s': '10초', '1': '1분', '5': '5분', '15': '15분', '30': '30분', '60': '1시간', '240': '4시간', 'D': '일', 'W': '주', 'M': '월', 'Y': '년' };
  var lastTxt = '';
  setInterval(function () {
    var p = J.active && J.active(); if (!p || !p.cfg) return;
    var t = p.cfg.s + '<small>' + (p.mtfOn ? '전체' : (TFN[p.cfg.tf] || p.cfg.tf)) + '</small>';
    if (t !== lastTxt) { lastTxt = t; bSym.innerHTML = t; }
  }, 600);
})();
