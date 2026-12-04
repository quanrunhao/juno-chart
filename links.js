/* 링크: 자주 가는 사이트를 버튼으로 모아두고 한 번에 열기. 목록은 localStorage('juno.links'), 백업에 포함됨 */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var L = J.store('juno.links') || [];               // [{ n: 이름, u: 주소 }]
  var SUG = [['바이비트', 'https://www.bybit.com'], ['OKX', 'https://www.okx.com'], ['트레이딩뷰', 'https://www.tradingview.com'], ['업비트', 'https://upbit.com'], ['코인마켓캡', 'https://coinmarketcap.com'], ['코인니스', 'https://coinness.com']];
  var edit = false, box, form = null;
  function save() { J.store('juno.links', L); }
  function norm(u) {
    u = String(u || '').trim(); if (!u) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
    try { var x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; }
  }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  function open(u) { var w = window.open(u, '_blank', 'noopener,noreferrer'); if (!w) location.href = u; }
  function mv(i, d) { var j = i + d; if (j < 0 || j >= L.length) return; var t = L[i]; L[i] = L[j]; L[j] = t; save(); render(); }

  function editor(idx) {                               // idx: 수정할 번호, null이면 새로 추가
    var cur = idx != null ? L[idx] : { n: '', u: '' };
    var f = el('div', 'sec'), t = el('h4'); t.textContent = idx != null ? '링크 수정' : '링크 추가'; f.appendChild(t);
    var n = el('input', 'sinp'); n.placeholder = '이름 (예: 바이비트)'; n.value = cur.n;
    var u = el('input', 'sinp'); u.placeholder = '주소 (예: bybit.com)'; u.value = cur.u; u.type = 'url'; u.setAttribute('inputmode', 'url');
    var msg = el('div', 'okerr'); var row = el('div', 'frm'), ok = el('button', 'sbtn pri', '저장'), no = el('button', 'sbtn', '취소'); ok.type = no.type = 'button';
    function done() {
      var url = norm(u.value); if (!url) { msg.textContent = '주소를 확인해 주세요. (http 또는 https 주소만 가능)'; return; }
      var item = { n: n.value.trim() || host(url), u: url };
      if (idx != null) L[idx] = item; else L.push(item);
      save(); form = null; render();
    }
    ok.onclick = done; no.onclick = function () { form = null; render(); };
    u.onkeydown = n.onkeydown = function (e) { if (e.key === 'Enter') done(); };
    row.appendChild(ok); row.appendChild(no);
    [n, u, msg, row].forEach(function (x) { f.appendChild(x); });
    return f;
  }
  function render() {
    if (!box) return; box.innerHTML = '';
    var top = el('div', 'frm'), add = el('button', 'sbtn pri', '+ 링크 추가'), ed = el('button', 'sbtn' + (edit ? ' on' : ''), edit ? '편집 끝내기' : '편집');
    add.type = ed.type = 'button';
    add.onclick = function () { form = { i: null }; render(); }; ed.onclick = function () { edit = !edit; render(); };
    top.appendChild(add); if (L.length) top.appendChild(ed); box.appendChild(top);
    if (form) { box.appendChild(editor(form.i)); }
    if (!L.length && !form) {
      box.appendChild(el('div', 'muted', '자주 가는 사이트를 추가해 두면 버튼 하나로 바로 열립니다. 아래에서 골라 추가할 수도 있어요.'));
      var sg = el('div', 'lkgrid');
      SUG.forEach(function (s) { var b = el('button', 'lkbtn', ''); b.type = 'button'; b.textContent = '+ ' + s[0]; b.onclick = function () { L.push({ n: s[0], u: s[1] }); save(); render(); }; sg.appendChild(b); });
      box.appendChild(sg);
    }
    var grid = el('div', 'lkgrid');
    L.forEach(function (x, i) {
      var c = el('div', 'lkcard');
      var b = el('button', 'lkbtn', ''); b.type = 'button'; b.title = x.u;
      var ic = el('img'); ic.alt = ''; ic.width = ic.height = 18; ic.loading = 'lazy'; ic.src = 'https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(host(x.u));
      ic.onerror = function () { ic.style.visibility = 'hidden'; };
      var nm = el('span'); nm.textContent = x.n; b.appendChild(ic); b.appendChild(nm);
      b.onclick = function () { open(x.u); };
      c.appendChild(b);
      if (edit) {
        var ct = el('div', 'lkctl');
        [['▲', '위로', function () { mv(i, -1); }], ['▼', '아래로', function () { mv(i, 1); }], ['✎', '수정', function () { form = { i: i }; render(); }],
          ['✕', '삭제', function () { if (confirm('"' + x.n + '" 링크를 삭제할까요?')) { L.splice(i, 1); save(); render(); } }]].forEach(function (a) {
          var q = el('button', '', a[0]); q.type = 'button'; q.title = a[1]; q.onclick = a[2]; ct.appendChild(q);
        });
        c.appendChild(ct);
      }
      grid.appendChild(c);
    });
    box.appendChild(grid);
  }
  J.side.register('links', { label: '링크', title: '빠른 링크', icon: 'link', order: 66,
    mount: function (c) { var sc = el('div', 'dscroll'); box = el('div', 'sec'); sc.appendChild(box); c.appendChild(sc); render(); }, onShow: render });
})();
