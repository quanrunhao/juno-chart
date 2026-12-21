/* 영화관 모드 / 전체화면 모드 (차트 화면 전용)
   영화관: 지금 분할 그대로, 위·아래 막대·도구·오른쪽 패널·칸 머리글을 모두 숨겨서 차트만 가득.
   전체화면: 선택한 차트 한 칸만 가득 (분할 중이면 잠시 한 칸으로 줄였다가 나갈 때 되돌림).
   나가기: Esc, 오른쪽 위 ✕ 버튼. 브라우저가 허용하면 진짜 전체 화면도 같이 켠다. */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, mode = null, didSolo = false, xbtn = null;
  var css = document.createElement('style');
  css.textContent = 'body.cin #top, body.cin #tools, body.cin #rail, body.cin #dock, body.cin #dres, body.cin #bar, body.cin .phead, body.cin #mbar, body.cin #errbar{display:none!important}' +
    'body.cin .legend{top:28px!important}body.cin .legend2{top:46px!important}' +
    '.cinname{position:absolute;left:10px;top:6px;z-index:6;font-weight:700;font-size:15px;letter-spacing:.02em;color:var(--fg);pointer-events:none;opacity:.85}' +
    '#cinx{position:fixed;top:8px;right:8px;z-index:90;width:34px;height:34px;border-radius:50%;border:1px solid var(--line);background:var(--panel);color:var(--fg);font-size:16px;cursor:pointer;opacity:.28;transition:opacity .15s}' +
    '#cinx:hover,#cinx:focus{opacity:1}';
  document.head.appendChild(css);
  function refit() { setTimeout(function () { window.dispatchEvent(new Event('resize')); J.Draw.ver++; }, 60); setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 400); }
  function enter(m) {
    if (mode) exit();
    if (document.getElementById('insight') && !document.getElementById('insight').hidden) return;      // 인사이트 화면에선 안 함
    mode = m; didSolo = false;
    if (m === 'full' && !J.isSolo() && J.panels().length > 1) { J.toggleSolo(); didSolo = true; }
    document.body.classList.add('cin');
    J.panels().forEach(function (p) { if (p.cfg._mini || !p.wrap) return; var n = el('div', 'cinname'); n.textContent = p.cfg.s; var tg = el('span'); tg.textContent = ' ' + J.tfInfo(p.cfg.tf)[0]; tg.style.cssText = 'font-weight:500;font-size:12px;opacity:.7'; n.appendChild(tg); p.wrap.appendChild(n); });
    xbtn = el('button'); xbtn.id = 'cinx'; xbtn.type = 'button'; xbtn.textContent = '✕'; xbtn.title = '나가기 (Esc)'; xbtn.onclick = exit; document.body.appendChild(xbtn);
    try { var d = document.documentElement; if (d.requestFullscreen && !document.fullscreenElement) d.requestFullscreen().catch(function () {}); } catch (e) {}
    refit();
  }
  function exit() {
    if (!mode) return; mode = null;
    document.body.classList.remove('cin'); [].forEach.call(document.querySelectorAll('.cinname'), function (n) { n.remove(); }); if (xbtn) { xbtn.remove(); xbtn = null; }
    if (didSolo && J.isSolo()) J.toggleSolo(); didSolo = false;
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {}); } catch (e) {}
    refit();
  }
  document.addEventListener('fullscreenchange', function () { if (mode && !document.fullscreenElement) exit(); });
  document.addEventListener('keydown', function (e) { if (mode && e.key === 'Escape') exit(); }, true);

  function mk(txt, title, m) {
    var b = el('button', '', txt); b.type = 'button'; b.title = title; b.id = 'cin_' + m; b.onclick = function () { mode === m ? exit() : enter(m); };
    var t = document.getElementById('themebtn'); t.parentNode.insertBefore(b, t); return b;
  }
  var cs = 'padding:4px 10px;border:1px solid var(--line);background:var(--panel);color:var(--fg);cursor:pointer;white-space:nowrap';
  mk('🎬 영화관', '영화관 모드: 지금 분할 그대로, 막대·도구·패널을 모두 숨기고 차트만 가득 (Esc로 나가기)', 'cinema').style.cssText = cs;
  mk('⛶ 전체화면', '전체화면: 선택한 차트 한 칸만 가득 (Esc로 나가기)', 'full').style.cssText = cs;
})();
