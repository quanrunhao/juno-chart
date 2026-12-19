/* 대응 시나리오(+분석 글): 기록 탭 안의 '시나리오'·'분석' 칸.  상황별로 내 대응을 미리 적어 두고, 때가 되면 보고 그대로 행동하기 위한 메모장.
   시나리오마다 이름 · 이런 상황이면(조건) · 대응 단계(체크) · 메모 · 상태(대기/발동 중/끝). localStorage('juno.scen'), 백업에 포함됨 */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var L = J.store('juno.scen') || [];      // [{ id, n, c, s:[{t,d}], m, st:'w'|'r'|'d', at }]
  var ST = { w: '대기', r: '발동 중', d: '끝' }, openId = null, box, q = '';
  function save() { J.store('juno.scen', L); }
  function uid() { return 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
  function fmtD(t) { var d = new Date(t); return d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate(); }
  function prog(x) { var n = x.s.length, d = x.s.filter(function (y) { return y.d; }).length; return n ? d + '/' + n + ' 완료' : '단계 없음'; }
  function area(ph, val, rows, on) { var t = el('textarea', 'sinp'); t.placeholder = ph; t.value = val || ''; t.rows = rows || 3; t.style.cssText = 'width:100%;resize:vertical;margin:2px 0 8px'; t.oninput = function () { on(t.value); }; return t; }
  function lab(t) { var d = el('div', 'muted'); d.textContent = t; d.style.marginTop = '6px'; return d; }

  function editor(x) {
    var f = el('div', 'sec'), nm = el('input', 'sinp'); nm.placeholder = '시나리오 이름 (예: 두근두근 ETF 레버리지 탈출 대작전)'; nm.value = x.n; nm.style.cssText = 'width:100%;font-weight:700;margin-bottom:6px';
    nm.oninput = function () { x.n = nm.value; save(); }; f.appendChild(nm);
    var sr = el('div', 'frm'), sl = el('select', 'ssel'); Object.keys(ST).forEach(function (k) { var o = el('option'); o.value = k; o.textContent = ST[k]; if (x.st === k) o.selected = true; sl.appendChild(o); });
    sl.onchange = function () { x.st = sl.value; save(); }; sr.appendChild(lab('상태')); sr.appendChild(sl); f.appendChild(sr);
    f.appendChild(lab('이런 상황이 오면 (조건)')); f.appendChild(area('예: 비트코인이 9만 아래로 내려가고 레버리지 ETF 자금이 빠질 때', x.c, 3, function (v) { x.c = v; save(); }));
    f.appendChild(lab('내 대응 (단계별, 하나씩 체크)'));
    var ul = el('div'); f.appendChild(ul);
    function steps() {
      ul.innerHTML = '';
      x.s.forEach(function (y, i) {
        var r = el('div', 'frm'), cb = el('input'); cb.type = 'checkbox'; cb.checked = !!y.d;
        var t = el('input', 'sinp'); t.value = y.t; t.style.flex = '1'; t.placeholder = '대응 한 줄 (예: 포지션 절반 정리)'; if (y.d) t.style.textDecoration = 'line-through';
        var up = el('button', 'sbtn', '▲'), dn = el('button', 'sbtn', '▼'), rm = el('button', 'sbtn', '✕'); up.type = dn.type = rm.type = 'button';
        cb.onchange = function () { y.d = cb.checked; t.style.textDecoration = y.d ? 'line-through' : ''; save(); };
        t.oninput = function () { y.t = t.value; save(); };
        up.onclick = function () { if (i > 0) { x.s.splice(i - 1, 0, x.s.splice(i, 1)[0]); save(); steps(); } };
        dn.onclick = function () { if (i < x.s.length - 1) { x.s.splice(i + 1, 0, x.s.splice(i, 1)[0]); save(); steps(); } };
        rm.onclick = function () { x.s.splice(i, 1); save(); steps(); };
        [cb, t, up, dn, rm].forEach(function (e) { r.appendChild(e); }); ul.appendChild(r);
      });
    }
    steps();
    var ad = el('button', 'sbtn', '+ 대응 단계 추가'); ad.type = 'button'; ad.style.margin = '4px 0 8px'; ad.onclick = function () { x.s.push({ t: '', d: false }); save(); steps(); var i = ul.querySelectorAll('input.sinp'); if (i.length) i[i.length - 1].focus(); };
    f.appendChild(ad);
    var rs = el('button', 'sbtn', '체크 모두 풀기'); rs.type = 'button'; rs.style.marginLeft = '6px'; rs.onclick = function () { x.s.forEach(function (y) { y.d = false; }); save(); steps(); }; f.appendChild(rs);
    f.appendChild(lab('메모 (근거, 가격대, 주의할 점)')); f.appendChild(area('왜 이렇게 대응하려는지, 흔들릴 때 다시 읽을 말 등', x.m, 4, function (v) { x.m = v; save(); }));
    var row = el('div', 'frm'), ok = el('button', 'sbtn pri', '닫기'), del = el('button', 'sbtn danger', '삭제'); ok.type = del.type = 'button';
    ok.onclick = function () { openId = null; render(); };
    del.onclick = function () { if (confirm('"' + (x.n || '이름 없음') + '" 시나리오를 삭제할까요?')) { L = L.filter(function (y) { return y !== x; }); save(); openId = null; render(); } };
    row.appendChild(ok); row.appendChild(del); f.appendChild(row);
    return f;
  }
  function render() {
    if (!box) return; box.innerHTML = '';
    var top = el('div', 'frm'), add = el('button', 'sbtn pri', '+ 새 시나리오'); add.type = 'button';
    add.onclick = function () { var x = { id: uid(), n: '', c: '', s: [], m: '', st: 'w', at: Date.now() }; L.unshift(x); save(); openId = x.id; render(); };
    top.appendChild(add);
    if (L.length > 4) { var s = el('input', 'sinp'); s.placeholder = '검색'; s.value = q; s.style.flex = '1'; s.oninput = function () { q = s.value; render(); var n = box.querySelector('input.sinp'); if (n) { n.focus(); n.setSelectionRange(q.length, q.length); } }; top.appendChild(s); }
    box.appendChild(top);
    if (!L.length) { box.appendChild(el('div', 'muted', '상황별로 내 대응을 미리 적어 두는 곳이에요. 예: "두근두근 ETF 레버리지 탈출 대작전" — 조건, 단계별 대응, 메모를 적고, 때가 되면 열어서 체크하며 그대로 따라 하세요.')); return; }
    var order = { r: 0, w: 1, d: 2 }, list = L.filter(function (x) { return !q || (x.n + ' ' + x.c + ' ' + x.m).toLowerCase().indexOf(q.toLowerCase()) >= 0; });
    list.sort(function (a, b) { return order[a.st] - order[b.st]; });
    list.forEach(function (x) {
      if (x.id === openId) { box.appendChild(editor(x)); return; }
      var c = el('div', 'sec'); c.style.cursor = 'pointer';
      var h = el('div'); h.style.cssText = 'display:flex;gap:6px;align-items:center'; var nm = el('b'); nm.textContent = x.n || '(이름 없음)'; nm.style.flex = '1';
      var bd = el('span', 'bd'); bd.textContent = ST[x.st]; bd.style.cssText = 'padding:1px 8px;font-size:11px;border-radius:999px;background:' + (x.st === 'r' ? 'color-mix(in srgb, var(--down) 22%, transparent);color:var(--down)' : x.st === 'd' ? 'var(--hover);color:var(--muted)' : 'color-mix(in srgb, var(--accent) 25%, transparent);color:var(--fg)');
      h.appendChild(nm); h.appendChild(bd); c.appendChild(h);
      if (x.c) { var cd = el('div', 'muted'); cd.textContent = x.c.length > 70 ? x.c.slice(0, 70) + '…' : x.c; cd.style.marginTop = '3px'; c.appendChild(cd); }
      var pg = el('div', 'muted'); pg.textContent = prog(x) + ' · ' + fmtD(x.at); pg.style.cssText = 'margin-top:3px;font-size:11px'; c.appendChild(pg);
      if (x.s.length && x.st !== 'd') { var nx = x.s.filter(function (y) { return !y.d && y.t; })[0]; if (nx) { var nd = el('div'); nd.textContent = '다음 ▸ ' + nx.t; nd.style.cssText = 'margin-top:4px;font-size:12px'; c.appendChild(nd); } }
      c.onclick = function () { openId = x.id; render(); };
      box.appendChild(c);
    });
  }

  // ===== 분석: 시장·종목을 보고 쓴 분석 글 (제목, 종목, 날짜, 글). 시나리오와 짝으로 쓰도록 나란히 둔다 =====
  var A = J.store('juno.analysis') || [];   // [{ id, n, sym, t, at }]
  var abox, aOpen = null, aq = '';
  function aSave() { J.store('juno.analysis', A); }
  function aRender() {
    if (!abox) return; abox.innerHTML = '';
    var top = el('div', 'frm'), add = el('button', 'sbtn pri', '+ 새 분석'); add.type = 'button';
    add.onclick = function () { var x = { id: uid(), n: '', sym: '', t: '', at: Date.now() }; A.unshift(x); aSave(); aOpen = x.id; aRender(); };
    top.appendChild(add);
    if (A.length > 4) { var s = el('input', 'sinp'); s.placeholder = '검색'; s.value = aq; s.style.flex = '1'; s.oninput = function () { aq = s.value; aRender(); var n = abox.querySelector('input.sinp'); if (n) { n.focus(); n.setSelectionRange(aq.length, aq.length); } }; top.appendChild(s); }
    abox.appendChild(top);
    if (!A.length) { abox.appendChild(el('div', 'muted', '시장이나 종목을 보고 내린 분석을 글로 남기는 곳이에요. 예: "ETF 자금 유출 분석 — 9만 이탈 시 8.5만까지 열어 둔다". 시나리오 탭의 대응과 같이 쓰면 좋아요.')); return; }
    A.filter(function (x) { return !aq || (x.n + ' ' + x.sym + ' ' + x.t).toLowerCase().indexOf(aq.toLowerCase()) >= 0; }).forEach(function (x) {
      if (x.id === aOpen) {
        var f = el('div', 'sec'), nm = el('input', 'sinp'); nm.placeholder = '분석 제목'; nm.value = x.n; nm.style.cssText = 'width:100%;font-weight:700;margin-bottom:6px'; nm.oninput = function () { x.n = nm.value; aSave(); };
        var sy = el('input', 'sinp'); sy.placeholder = '종목·주제 (예: BTC, ETF 자금)'; sy.value = x.sym; sy.style.cssText = 'width:100%;margin-bottom:6px'; sy.oninput = function () { x.sym = sy.value; aSave(); };
        var imgs = el('div', 'jimgs'), JI = J.jImg;
        function drawImgs() {
          imgs.innerHTML = '';
          (x.imgs || []).forEach(function (id) {
            var bx = el('div', 'jimg'), im = el('img'); JI.url(id).then(function (u) { if (u) im.src = u; }); im.onclick = function () { JI.show(id); };
            var rm = el('button', '', '✕'); rm.type = 'button'; rm.title = '이미지 삭제';
            rm.onclick = function () { if (!confirm('이 이미지를 삭제할까요?')) return; x.imgs = x.imgs.filter(function (v) { return v !== id; }); JI.del(id); aSave(); drawImgs(); };
            bx.appendChild(im); bx.appendChild(rm); imgs.appendChild(bx);
          });
        }
        function addB(p) { if (!p) return; p.then(function (b) { if (!b) return; return JI.put(b).then(function (id) { (x.imgs = x.imgs || []).push(id); aSave(); drawImgs(); }); }).catch(function () { alert('이미지를 저장하지 못했어요. (브라우저가 저장을 막았을 수 있어요)'); }); }
        drawImgs();
        var br = el('div', 'frm'), cb = el('button', 'sbtn pri', '📷 지금 차트 캡처'), ub = el('button', 'sbtn', '이미지 올리기'), fi = el('input'); cb.type = ub.type = 'button'; fi.type = 'file'; fi.accept = 'image/*'; fi.multiple = true; fi.style.display = 'none';
        cb.onclick = function () { addB(JI.capture()); }; ub.onclick = function () { fi.click(); }; fi.onchange = function () { [].forEach.call(fi.files, function (f) { addB(JI.file(f)); }); fi.value = ''; };
        br.appendChild(cb); br.appendChild(ub); br.appendChild(fi);
        var ta = area('분석 내용 (근거, 핵심 가격대, 예상 흐름, 틀렸을 때 기준 등)', x.t, 12, function (v) { x.t = v; aSave(); });
        var row = el('div', 'frm'), ok = el('button', 'sbtn pri', '닫기'), del = el('button', 'sbtn danger', '삭제'); ok.type = del.type = 'button';
        ok.onclick = function () { aOpen = null; aRender(); };
        del.onclick = function () { if (confirm('"' + (x.n || '제목 없음') + '" 분석을 삭제할까요?')) { (x.imgs || []).forEach(function (id) { if (J.jImg) J.jImg.del(id); }); A = A.filter(function (y) { return y !== x; }); aSave(); aOpen = null; aRender(); } };
        row.appendChild(ok); row.appendChild(del);
        ta.onpaste = function (ev) { var its = (ev.clipboardData || {}).items || []; for (var i = 0; i < its.length; i++) if (its[i].type.indexOf('image') === 0) { ev.preventDefault(); addB(JI.file(its[i].getAsFile())); return; } };
        [nm, sy, imgs, br, ta, el('div', 'muted', '작성일 ' + fmtD(x.at)), row].forEach(function (e) { f.appendChild(e); }); abox.appendChild(f); return;
      }
      var c = el('div', 'sec'); c.style.cursor = 'pointer';
      var h = el('b'); h.textContent = x.n || '(제목 없음)'; c.appendChild(h);
      var m = el('div', 'muted'); m.textContent = (x.sym ? x.sym + ' · ' : '') + fmtD(x.at) + (x.imgs && x.imgs.length ? ' · 📷 ' + x.imgs.length : ''); m.style.cssText = 'margin-top:2px;font-size:11px'; c.appendChild(m);
      if (x.t) { var p = el('div'); p.textContent = x.t.length > 90 ? x.t.slice(0, 90) + '…' : x.t; p.style.cssText = 'margin-top:4px;font-size:12px;white-space:pre-wrap'; c.appendChild(p); }
      c.onclick = function () { aOpen = x.id; aRender(); }; abox.appendChild(c);
    });
  }
  // 기록 탭(journal.js)이 시나리오·분석 칸을 가져다 쓴다
  J.jTabs = J.jTabs || {};
  J.jTabs.scen = { mount: function (c) { box = c; render(); }, show: render };
  J.jTabs.ana = { mount: function (c) { abox = c; aRender(); }, show: aRender };
})();
