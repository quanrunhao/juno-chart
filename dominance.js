/* 인사이트 > 도미넌스: 트레이딩뷰 무료 차트로 코인 시총 점유율(USDT.D 등)을 본다 */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, box, wrap, cur = J.store('juno.domsym') || 'USDT.D';
  var SYMS = [['USDT.D', 'USDT 도미넌스', '스테이블코인(USDT)이 코인 전체 시가총액에서 차지하는 비율. 오르면 코인에서 현금(달러)으로 피신하는 분위기, 내리면 다시 코인을 사는 분위기로 흔히 해석합니다.'],
    ['BTC.D', '비트코인 도미넌스', '비트코인이 전체 코인 시가총액에서 차지하는 비율. 오르면 자금이 비트코인으로 쏠리고, 내리면 알트코인으로 퍼진다고 흔히 해석합니다.'],
    ['ETH.D', '이더리움 도미넌스', '이더리움이 전체 코인 시가총액에서 차지하는 비율입니다.']];
  var IV = [['60', '1시간'], ['240', '4시간'], ['D', '일'], ['W', '주']], iv = J.store('juno.domiv') || 'D';
  function dark() { return document.documentElement.getAttribute('data-theme') === 'dark' || (document.documentElement.getAttribute('data-theme') !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches); }
  var sideEl = null, noteDraft = '';

  // ---- 스크린샷 기록: 붙여넣은 그림 + 설명을 날짜와 함께 쌓는다 (그림은 이 기기의 IndexedDB, 글은 juno.shots) ----
  var LIST = J.store('juno.shots') || [], pend = null, dbp = null, urls = {}, listEl = null;
  function sdb() {
    if (!dbp) dbp = new Promise(function (ok, no) { try { var q = indexedDB.open('juno-shots', 1); q.onupgradeneeded = function () { q.result.createObjectStore('img'); }; q.onsuccess = function () { ok(q.result); }; q.onerror = function () { no(q.error); }; } catch (e) { no(e); } });
    return dbp;
  }
  function sput(id, b) { return sdb().then(function (d) { return new Promise(function (ok, no) { var t = d.transaction('img', 'readwrite'); t.objectStore('img').put(b, id); t.oncomplete = ok; t.onerror = function () { no(t.error); }; }); }); }
  function sget(id) { return sdb().then(function (d) { return new Promise(function (ok, no) { var r = d.transaction('img').objectStore('img').get(id); r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; }); }); }
  function sdel(id) { return sdb().then(function (d) { d.transaction('img', 'readwrite').objectStore('img').delete(id); }).catch(function () {}); }
  function surl(id) { if (urls[id]) return Promise.resolve(urls[id]); return sget(id).then(function (b) { return b ? (urls[id] = URL.createObjectURL(b)) : null; }); }
  function shrink(im) {
    var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, k = Math.min(1, 1400 / w), c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', 0.8); });
  }
  function fromFile(f) {
    if (!f || f.type.indexOf('image') !== 0) return;
    var u = URL.createObjectURL(f), im = new Image();
    im.onload = function () { shrink(im).then(function (b) { pend = b; URL.revokeObjectURL(u); drawSide(); }); }; im.src = u;
  }
  function lsave() { J.store('juno.shots', LIST); }
  function when(t) { var d = new Date(t), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function enlarge(id) { var w = el('div', 'jview'); w.onclick = function () { w.remove(); }; var im = el('img'); w.appendChild(im); surl(id).then(function (u) { if (u) im.src = u; }); document.body.appendChild(w); }
  function drawSide() {
    if (!sideEl) return; sideEl.innerHTML = '';
    var add = el('div', 'shadd'), hint = el('div', 'shdrop');
    hint.innerHTML = pend ? '' : '<b>스크린샷 붙여넣기</b><small>Ctrl+V (맥은 ⌘V) · 이미지를 끌어다 놓기 · 또는 아래 버튼</small>';
    if (pend) { var pi = el('img'); pi.src = URL.createObjectURL(pend); hint.appendChild(pi); }
    hint.ondragover = function (e) { e.preventDefault(); }; hint.ondrop = function (e) { e.preventDefault(); fromFile((e.dataTransfer.files || [])[0]); };
    add.appendChild(hint);
    var row = el('div', 'shrow'), fb = el('button', '', '사진 고르기'); fb.type = 'button'; var fi = el('input'); fi.type = 'file'; fi.accept = 'image/*'; fi.hidden = true;
    fb.onclick = function () { fi.click(); }; fi.onchange = function () { fromFile(fi.files[0]); fi.value = ''; }; row.appendChild(fb); row.appendChild(fi);
    if (pend) { var cb = el('button', '', '취소'); cb.type = 'button'; cb.onclick = function () { pend = null; drawSide(); }; row.appendChild(cb); }
    add.appendChild(row);
    var ta = el('textarea'); ta.placeholder = '이 자리가 왜 중요한지 적어두세요 (예: 지지선 이탈, 반등 확인)'; ta.rows = 3; ta.value = noteDraft; ta.oninput = function () { noteDraft = ta.value; }; add.appendChild(ta);
    var sv = el('button', 'shsave', '기록 저장'); sv.type = 'button';
    sv.onclick = function () {
      if (!pend && !noteDraft.trim()) return;
      var id = 's' + Date.now(), rec = { id: id, t: Date.now(), sym: cur, iv: iv, note: noteDraft.trim(), img: !!pend };
      var done = function () { LIST.unshift(rec); lsave(); pend = null; noteDraft = ''; drawSide(); };
      if (pend) sput(id, pend).then(done).catch(function () { alert('이미지를 저장하지 못했어요. (브라우저가 저장을 막았을 수 있어요)'); }); else done();
    };
    add.appendChild(sv); sideEl.appendChild(add);
    var ls = el('div', 'shlist'); sideEl.appendChild(ls);
    if (!LIST.length) ls.appendChild(el('div', 'muted', '아직 기록이 없어요.'));
    LIST.slice().sort(function (a, b) { return (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.t - a.t; }).forEach(function (r) {
      var c = el('div', 'shitem' + (r.pin ? ' pinned' : '')), hd = el('div', 'shhd'); hd.innerHTML = '<b></b><small></small>'; hd.children[0].textContent = (r.pin ? '고정 · ' : '') + r.sym; hd.children[1].textContent = when(r.t);
      var x = el('button', 'shx', '✕'); x.type = 'button'; x.title = '삭제'; x.onclick = function () { if (!confirm('이 기록을 삭제할까요?')) return; LIST = LIST.filter(function (q) { return q.id !== r.id; }); if (r.img) { sdel(r.id); delete urls[r.id]; } lsave(); drawSide(); };
      var pb = el('button', 'shx shpin' + (r.pin ? ' on' : ''), '📌'); pb.type = 'button'; pb.title = r.pin ? '고정 해제' : '위에 고정'; pb.onclick = function () { r.pin = !r.pin; lsave(); drawSide(); };
      hd.appendChild(pb); hd.appendChild(x); c.appendChild(hd);
      if (r.img) { var im = el('img'); im.onclick = function () { enlarge(r.id); }; surl(r.id).then(function (u) { if (u) im.src = u; }); c.appendChild(im); }
      var nt = el('textarea'); nt.rows = 2; nt.value = r.note; nt.placeholder = '설명 없음'; nt.oninput = function () { r.note = nt.value; lsave(); }; c.appendChild(nt);
      ls.appendChild(c);
    });
  }
  function shotPanel(c) { sideEl = c; drawSide(); }
  document.addEventListener('paste', function (e) {
    if (!box || !box.offsetParent) return;
    var its = (e.clipboardData || {}).items || [];
    for (var i = 0; i < its.length; i++) if (its[i].type.indexOf('image') === 0) { e.preventDefault(); fromFile(its[i].getAsFile()); return; }
  });
  var shownDark = null;
  function render() {
    if (!box) return; box.innerHTML = ''; shownDark = dark();
    var h = el('div', 'inshead'), t = el('h2'); t.textContent = '도미넌스'; h.appendChild(t); h.appendChild(el('span', 'sp'));
    var s1 = el('div', 'seg2'); SYMS.forEach(function (x) { var b = el('button', x[0] === cur ? 'on' : '', x[0]); b.type = 'button'; b.onclick = function () { cur = x[0]; J.store('juno.domsym', cur); render(); }; s1.appendChild(b); }); h.appendChild(s1);
    var s2 = el('div', 'seg2'); s2.style.marginLeft = '8px'; IV.forEach(function (x) { var b = el('button', x[0] === iv ? 'on' : '', x[1]); b.type = 'button'; b.onclick = function () { iv = x[0]; J.store('juno.domiv', iv); render(); }; s2.appendChild(b); }); h.appendChild(s2);
    var tv = document.createElement('a'); tv.className = 'tvlink'; tv.target = '_blank'; tv.rel = 'noopener noreferrer'; tv.textContent = '트레이딩뷰에서 열기 ↗'; tv.href = 'https://www.tradingview.com/chart/?symbol=' + encodeURIComponent('CRYPTOCAP:' + cur) + '&interval=' + iv; h.appendChild(tv);
    box.appendChild(h);
    var S = SYMS.filter(function (x) { return x[0] === cur; })[0];
    var m = el('div', 'imood'); m.textContent = S[1] + ': ' + S[2]; box.appendChild(m);
    var lay = el('div', 'domlay'), left = el('div', 'domleft'), side = el('div', 'domside'); lay.appendChild(left); lay.appendChild(side); box.appendChild(lay);
    var fr = document.createElement('iframe'); fr.className = 'domfr';
    fr.src = 'https://s.tradingview.com/widgetembed/?symbol=' + encodeURIComponent('CRYPTOCAP:' + cur) + '&interval=' + iv + '&theme=' + (dark() ? 'dark' : 'light') + '&style=1&locale=kr&timezone=Asia%2FSeoul&hide_side_toolbar=0&allow_symbol_change=0&withdateranges=1&saveimage=0';
    fr.setAttribute('allowfullscreen', ''); left.appendChild(fr); shotPanel(side);
    var f = el('div', 'muted'); f.textContent = '선·지표를 저장하며 그리려면 위의 "트레이딩뷰에서 열기"를 쓰세요(로그인하면 자동 저장). 차트는 트레이딩뷰 무료 위젯입니다. 도미넌스는 해석을 돕는 참고 자료이며 매수·매도 신호가 아닙니다.'; box.appendChild(f);
  }
  J.insight.register('dominance', { label: '도미넌스', order: 30, mount: function (c) { box = el('div', 'inswrap'); c.appendChild(box); render(); }, onShow: function () { if (shownDark !== dark()) render(); } });
})();
