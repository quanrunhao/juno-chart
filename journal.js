/* 기록(매매 일지): 차트 캡처 + 하루 메모(주가 움직임, 심리, 대응, 부족한 점)를 날짜별로 남기고 달력으로 본다.
   글은 localStorage('juno.journal')에, 이미지는 이 기기의 IndexedDB에 저장 (백업 파일에는 글만 들어감). */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var DATA = J.store('juno.journal') || {};          // { 'YYYY-MM-DD': { mood, a, b, c, d, imgs:[id] } }
  var FIELDS = [['a', '오늘 주가는 어떻게 움직였나', '예) 아침에 급등 후 오후에 계속 하락, 거래량 급증…'], ['b', '내 심리', '예) 놓칠까 불안해서 급하게 들어감, 손절이 무서웠음…'], ['c', '어떻게 대응했나', '예) 분할 매수, 손절 라인 지킴 / 못 지킴…'], ['d', '부족했던 점 · 다음엔', '예) 계획 없이 진입함. 다음엔 진입 전에 손절가부터 정하기']];
  var MOODS = ['😄', '🙂', '😐', '😟', '😡'];
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  var cur = new Date(), view = new Date(cur.getFullYear(), cur.getMonth(), 1), selDay = key(cur);
  var xEl = {}, calEl, edEl, tabEl, urls = {}, timer = null, mode = 'rec';

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function key(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function save() { J.store('juno.journal', DATA); }
  function has(e) { return e && (e.mood != null || (e.imgs && e.imgs.length) || FIELDS.some(function (f) { return (e[f[0]] || '').trim(); })); }
  function entry(k) { return DATA[k] || (DATA[k] = { imgs: [] }); }
  function later() { clearTimeout(timer); timer = setTimeout(function () { save(); renderCal(); }, 400); }

  // ----- 이미지 저장소 (IndexedDB) -----
  var dbp = null;
  function db() {
    if (!dbp) dbp = new Promise(function (ok, no) {
      try { var q = indexedDB.open('juno-journal', 1); q.onupgradeneeded = function () { q.result.createObjectStore('img'); }; q.onsuccess = function () { ok(q.result); }; q.onerror = function () { no(q.error); }; } catch (e) { no(e); }
    });
    return dbp;
  }
  function putImg(id, blob) { return db().then(function (d) { return new Promise(function (ok, no) { var t = d.transaction('img', 'readwrite'); t.objectStore('img').put(blob, id); t.oncomplete = ok; t.onerror = function () { no(t.error); }; }); }); }
  function getImg(id) { return db().then(function (d) { return new Promise(function (ok, no) { var r = d.transaction('img').objectStore('img').get(id); r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; }); }); }
  function delImg(id) { return db().then(function (d) { d.transaction('img', 'readwrite').objectStore('img').delete(id); }).catch(function () {}); }
  function urlOf(id) { if (urls[id]) return Promise.resolve(urls[id]); return getImg(id).then(function (b) { if (!b) return null; return (urls[id] = URL.createObjectURL(b)); }); }

  function addBlob(blob) {
    var id = 'i' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), e = entry(selDay);
    return putImg(id, blob).then(function () { e.imgs.push(id); save(); renderEd(); }).catch(function () { alert('이미지를 저장하지 못했어요. (브라우저가 저장을 막았을 수 있어요)'); });
  }
  function shrink(src, label) {      // 이미지/캔버스를 가로 1200px 이하 JPEG로 줄여서 저장
    var w = src.width, h = src.height, k = Math.min(1, 1200 / w), c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
    if (label) { x.font = 'bold 14px sans-serif'; x.fillStyle = 'rgba(0,0,0,.55)'; var tw = x.measureText(label).width; x.fillRect(6, 6, tw + 12, 24); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(label, 12, 18); }
    return new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', 0.78); });
  }
  function captureBlob() {           // 지금 선택된 차트를 이미지(Blob 약속)로. 못 하면 null
    var p = J.active(); if (!p) return null;
    var shot; try { shot = p.chart.takeScreenshot(); } catch (e) { alert('차트를 캡처하지 못했어요.'); return null; }
    var c = document.createElement('canvas'); c.width = shot.width; c.height = shot.height;
    var x = c.getContext('2d'); x.drawImage(shot, 0, 0);
    try { x.drawImage(p.ov, 0, 0, c.width, c.height); } catch (e) {}      // 내가 그린 선·박스도 함께
    var t = new Date(), label = p.cfg.s + ' · ' + p.cfg.tf + ' · ' + pad(t.getMonth() + 1) + '/' + pad(t.getDate()) + ' ' + pad(t.getHours()) + ':' + pad(t.getMinutes());
    return shrink(c, label);
  }
  function captureChart() { var b = captureBlob(); if (b) b.then(addBlob); }
  function fileBlob(f) {
    return new Promise(function (ok) {
      if (!f || f.type.indexOf('image') !== 0) return ok(null);
      var im = new Image(), u = URL.createObjectURL(f);
      im.onload = function () { shrink(im).then(ok); URL.revokeObjectURL(u); }; im.src = u;
    });
  }
  // 분석 글(scen.js)도 같은 이미지 저장소를 쓴다
  J.jImg = { capture: captureBlob, file: fileBlob, put: function (blob) { var id = 'i' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); return putImg(id, blob).then(function () { return id; }); }, url: urlOf, del: function (id) { delImg(id); delete urls[id]; }, show: function (id) { show(id); } };
  function fromFile(f) {
    if (!f || f.type.indexOf('image') !== 0) return;
    var im = new Image(), u = URL.createObjectURL(f);
    im.onload = function () { shrink(im).then(addBlob); URL.revokeObjectURL(u); }; im.src = u;
  }

  // ----- 달력 -----
  function renderCal() {
    if (!calEl) return; calEl.innerHTML = '';
    var h = el('div', 'jhead'), pv = el('button', 'sbtn', '◀'), nx = el('button', 'sbtn', '▶'), tt = el('b'), td = el('button', 'sbtn', '오늘');
    pv.type = nx.type = td.type = 'button';
    tt.textContent = view.getFullYear() + '년 ' + (view.getMonth() + 1) + '월';
    pv.onclick = function () { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); renderCal(); };
    nx.onclick = function () { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); renderCal(); };
    td.onclick = function () { var n = new Date(); view = new Date(n.getFullYear(), n.getMonth(), 1); selDay = key(n); renderCal(); };
    h.appendChild(pv); h.appendChild(tt); h.appendChild(nx); h.appendChild(td); calEl.appendChild(h);
    var g = el('div', 'jgrid');
    WD.forEach(function (w) { var c = el('div', 'jwd'); c.textContent = w; g.appendChild(c); });
    var first = view.getDay(), days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate(), tk = key(new Date());
    for (var i = 0; i < first; i++) g.appendChild(el('div'));
    for (var d = 1; d <= days; d++) (function (d) {
      var k = view.getFullYear() + '-' + pad(view.getMonth() + 1) + '-' + pad(d), e = DATA[k], on = has(e);
      var c = el('button', 'jday' + (k === selDay ? ' sel' : '') + (k === tk ? ' today' : '') + (on ? ' has' : '')); c.type = 'button';
      var n = el('span'); n.textContent = d; c.appendChild(n);
      if (on) { var m = el('i'); m.textContent = e.mood != null ? MOODS[e.mood] : '●'; c.appendChild(m); }
      c.onclick = function () { selDay = k; mode = 'rec'; layout(); };
      g.appendChild(c);
    })(d);
    calEl.appendChild(g);
  }

  // ----- 편집 -----
  function show(id) {
    var w = el('div', 'jview'); w.onclick = function () { w.remove(); };
    var im = el('img'); w.appendChild(im); urlOf(id).then(function (u) { if (u) im.src = u; }); document.body.appendChild(w);
  }
  function renderEd() {
    if (!edEl) return; edEl.innerHTML = '';
    var e = DATA[selDay] || { imgs: [] }, dd = new Date(selDay + 'T00:00:00');
    var nv = el('div', 'jhead'), pb = el('button', 'sbtn', '◀ 전날'), nb = el('button', 'sbtn', '다음날 ▶'), h = el('b');
    pb.type = nb.type = 'button'; h.textContent = (dd.getMonth() + 1) + '월 ' + dd.getDate() + '일 (' + WD[dd.getDay()] + ')';
    function go(n) { var x = new Date(dd.getFullYear(), dd.getMonth(), dd.getDate() + n); selDay = key(x); view = new Date(x.getFullYear(), x.getMonth(), 1); renderEd(); }
    pb.onclick = function () { go(-1); }; nb.onclick = function () { go(1); };
    nv.appendChild(pb); nv.appendChild(h); nv.appendChild(nb); edEl.appendChild(nv);
    var mr = el('div', 'jmood'); mr.appendChild(document.createTextNode('오늘 기분 '));
    MOODS.forEach(function (m, i) {
      var b = el('button', e.mood === i ? 'on' : ''); b.type = 'button'; b.textContent = m;
      b.onclick = function () { var x = entry(selDay); x.mood = x.mood === i ? null : i; save(); renderCal(); renderEd(); }; mr.appendChild(b);
    });
    edEl.appendChild(mr);
    var imgs = el('div', 'jimgs');
    (e.imgs || []).forEach(function (id) {
      var box = el('div', 'jimg'), im = el('img'); urlOf(id).then(function (u) { if (u) im.src = u; }); im.onclick = function () { show(id); };
      var x = el('button', '', '✕'); x.type = 'button'; x.title = '이미지 삭제';
      x.onclick = function () { if (!confirm('이 이미지를 삭제할까요?')) return; var en = entry(selDay); en.imgs = en.imgs.filter(function (v) { return v !== id; }); delImg(id); delete urls[id]; save(); renderCal(); renderEd(); };
      box.appendChild(im); box.appendChild(x); imgs.appendChild(box);
    });
    edEl.appendChild(imgs);
    var br = el('div', 'frm'), cb = el('button', 'sbtn pri', '📷 지금 차트 캡처'), ub = el('button', 'sbtn', '이미지 올리기'), fi = el('input');
    cb.type = ub.type = 'button'; fi.type = 'file'; fi.accept = 'image/*'; fi.multiple = true; fi.style.display = 'none';
    cb.onclick = captureChart; ub.onclick = function () { fi.click(); };
    fi.onchange = function () { [].forEach.call(fi.files, fromFile); fi.value = ''; };
    br.appendChild(cb); br.appendChild(ub); br.appendChild(fi); edEl.appendChild(br);
    var tip = el('div', 'muted', '캡처는 지금 선택된 차트(그려둔 선 포함)를 저장합니다. 이미지는 이 기기에만 저장돼요. 이미지를 복사해서 아래 칸에서 붙여넣기(Ctrl+V)도 됩니다.'); edEl.appendChild(tip);
    FIELDS.forEach(function (f) {
      var l = el('label', 'jf'), t = el('span'); t.textContent = f[1]; l.appendChild(t);
      var ta = el('textarea'); ta.rows = 3; ta.placeholder = f[2]; ta.value = e[f[0]] || '';
      ta.oninput = function () { entry(selDay)[f[0]] = ta.value; later(); };
      ta.onpaste = function (ev) { var its = (ev.clipboardData || {}).items || []; for (var i = 0; i < its.length; i++) if (its[i].type.indexOf('image') === 0) { ev.preventDefault(); fromFile(its[i].getAsFile()); return; } };
      l.appendChild(ta); edEl.appendChild(l);
    });
    if (has(e)) { var dl = el('button', 'sbtn danger', '이 날 기록 전부 삭제'); dl.type = 'button';
      dl.onclick = function () { if (!confirm('이 날의 기록과 이미지를 모두 삭제할까요?')) return; (e.imgs || []).forEach(function (id) { delImg(id); delete urls[id]; }); delete DATA[selDay]; save(); renderCal(); renderEd(); };
      edEl.appendChild(dl); }
  }
  function layout() {
    tabEl.innerHTML = '';
    [['rec', '매매기록'], ['scen', '시나리오'], ['ana', '분석'], ['cal', '캘린더']].forEach(function (m) {
      var b = el('button', 'sbtn' + (mode === m[0] ? ' pri' : ''), m[1]); b.type = 'button';
      b.onclick = function () { mode = m[0]; layout(); }; tabEl.appendChild(b);
    });
    calEl.style.display = mode === 'cal' ? '' : 'none'; edEl.style.display = mode === 'rec' ? '' : 'none';
    ['scen', 'ana'].forEach(function (k) {
      var h = J.jTabs && J.jTabs[k]; if (!h) return;
      if (!xEl[k]) { xEl[k] = el('div', 'sec'); xEl[k].style.display = 'none'; calEl.parentNode.appendChild(xEl[k]); h.mount(xEl[k]); }
      xEl[k].style.display = mode === k ? '' : 'none'; if (mode === k) h.show();
    });
    if (mode === 'cal') renderCal(); else if (mode === 'rec') renderEd();
  }
  J.side.register('journal', { label: '기록', title: '기록 (매매기록·시나리오·분석)', icon: 'note', order: 64,
    mount: function (c) {
      tabEl = el('div', 'jtabs'); var sc = el('div', 'dscroll'); calEl = el('div', 'sec'); edEl = el('div', 'sec jed'); sc.appendChild(calEl); sc.appendChild(edEl);
      c.appendChild(tabEl); c.appendChild(sc); layout();
    }, onShow: function () { if (mode === 'cal') renderCal(); } });
})();
