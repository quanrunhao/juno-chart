/* 백업: 지표, 그림, 템플릿 등 설정을 글자 코드로 내보내고 다른 기기에서 가져오기 */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var PREFIX = 'JUNO1:';
  var SKIP = { 'juno.side': 1, 'juno.alertlog': 1, 'juno.okx': 1, 'juno.gh': 1, 'juno.liq': 1, 'juno.whale': 1, 'juno.hideall': 1 };   // juno.okx = OKX API 키 (절대 백업에 넣지 않음)          // 기기마다 다른 값은 제외
  var SECRET = 'juno.alertcfg';                                  // 텔레그램 토큰 등

  function collect(withAlerts) {
    var o = {}, i, k;
    try {
      for (i = 0; i < localStorage.length; i++) {
        k = localStorage.key(i);
        if (k.indexOf('juno.') !== 0 || SKIP[k] || (k === SECRET && !withAlerts)) continue;
        o[k] = localStorage.getItem(k);
      }
    } catch (e) {}
    return o;
  }
  function encode(o) { return PREFIX + btoa(unescape(encodeURIComponent(JSON.stringify(o)))); }
  function decode(t) {
    t = (t || '').replace(/\s+/g, '');
    var at = t.indexOf(PREFIX); if (at < 0) throw new Error('코드가 올바르지 않습니다. "' + PREFIX + '"로 시작하는 코드를 붙여넣으세요.');
    var o = JSON.parse(decodeURIComponent(escape(atob(t.slice(at + PREFIX.length)))));
    if (!o || typeof o !== 'object') throw new Error('코드를 읽을 수 없습니다.');
    return o;
  }

  function mount(c) {
    var sc = el('div', 'dscroll'); c.appendChild(sc);
    var s1 = el('div', 'sec'); s1.appendChild(el('h4', '', '내보내기 (이 기기 → 다른 기기)'));
    s1.appendChild(el('div', 'muted', '지표, 그림, 템플릿, 차트 배치, 즐겨찾기를 글자 코드로 만듭니다. 만든 코드를 카카오톡 "나에게 보내기"나 메모장으로 다른 기기에 보낸 뒤, 그 기기에서 가져오세요.'));
    var lab = el('label', 'frm'), cb = el('input'); cb.type = 'checkbox'; lab.appendChild(cb); lab.appendChild(document.createTextNode(' 알림 설정도 포함 (텔레그램 토큰이 들어 있으니 주의)'));
    s1.appendChild(lab);
    var out = el('textarea', 'sinp'); out.rows = 4; out.readOnly = true; out.placeholder = '여기에 코드가 나타납니다.'; out.style.width = '100%'; out.style.boxSizing = 'border-box';
    var msg1 = el('div', 'muted');
    var b1 = el('button', 'sbtn pri', '코드 만들어서 복사'); b1.type = 'button';
    b1.onclick = function () {
      var code = encode(collect(cb.checked)); out.value = code; out.focus(); out.select();
      var done = function (ok) { msg1.textContent = ok ? '복사했습니다. 다른 기기에 붙여넣어 보내세요. (' + code.length + '자)' : '자동 복사가 안 되면 위 칸을 길게 눌러 직접 복사하세요.'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(function () { done(true); }, function () { done(false); });
      else { var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} done(ok); }
    };
    s1.appendChild(b1); s1.appendChild(out); s1.appendChild(msg1); sc.appendChild(s1);

    var s2 = el('div', 'sec'); s2.appendChild(el('h4', '', '가져오기 (다른 기기 → 이 기기)'));
    s2.appendChild(el('div', 'muted', '다른 기기에서 만든 코드를 붙여넣고 "가져오기"를 누르세요. 이 기기의 지표, 그림, 템플릿 등이 코드의 내용으로 덮어써집니다.'));
    var inp = el('textarea', 'sinp'); inp.rows = 4; inp.placeholder = '여기에 코드를 붙여넣으세요 (JUNO1:...)'; inp.style.width = '100%'; inp.style.boxSizing = 'border-box';
    var msg2 = el('div', 'muted');
    var b2 = el('button', 'sbtn danger', '가져오기'); b2.type = 'button';
    b2.onclick = function () {
      var o; try { o = decode(inp.value); } catch (e) { msg2.textContent = e.message || '코드를 읽을 수 없습니다.'; return; }
      var keys = Object.keys(o).filter(function (k) { return k.indexOf('juno.') === 0 && typeof o[k] === 'string'; });
      if (!keys.length) { msg2.textContent = '가져올 내용이 없습니다.'; return; }
      if (!confirm('이 기기의 현재 설정이 코드의 내용으로 덮어써집니다. 계속할까요?')) return;
      try { keys.forEach(function (k) { localStorage.setItem(k, o[k]); }); } catch (e) { msg2.textContent = '저장하지 못했습니다.'; return; }
      msg2.textContent = '가져왔습니다. 화면을 다시 불러옵니다…';
      setTimeout(function () { location.reload(); }, 600);
    };
    s2.appendChild(inp); s2.appendChild(b2); s2.appendChild(msg2); sc.appendChild(s2);
  }
  J.side.register('sync', { label: '백업', title: '백업 · 기기 간 옮기기', icon: 'sync', order: 80, mount: mount });
})();
