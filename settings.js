/* 설정 창: 지표 / 그림(선, 박스 등) / 차트(캔들, 화면) 설정을 같은 디자인의 창으로 보여준다.
   바꾸는 즉시 차트에 반영되고, "취소"를 누르면 열기 전 상태로 되돌린다. */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, SD = {};
  var back = null, card, tabsEl, bodyEl, titleEl, curTab = 0, cfgSpec = null;

  // ---------- 작은 부품 ----------
  function chk(label, val, fn) {
    var l = el('label', 'sdr sdc'), c = el('input'); c.type = 'checkbox'; c.checked = !!val;
    c.onchange = function () { fn(c.checked); };
    l.appendChild(c); l.appendChild(document.createTextNode(label)); return { row: l, input: c };
  }
  function col(val, fn) { var c = el('input', 'sdcol'); c.type = 'color'; c.value = /^#[0-9a-f]{6}$/i.test(val) ? val : '#2962ff'; c.oninput = function () { fn(c.value); }; return c; }
  function sel(opts, val, fn) {
    var s = el('select', 'sdsel'); opts.forEach(function (o) { var p = el('option', '', o[1]); p.value = o[0]; s.appendChild(p); });
    s.value = String(val); s.onchange = function () { fn(s.value); }; return s;
  }
  function numIn(val, lo, hi, step, fn) {
    var i = el('input', 'sdnum'); i.type = 'number'; i.min = lo; i.max = hi; i.step = step || 1; i.value = val;
    i.onchange = function () { var v = step && step < 1 ? Number(i.value) : Math.round(Number(i.value)); if (!isFinite(v)) v = val; v = Math.max(lo, Math.min(hi, v)); i.value = v; fn(v); };
    return i;
  }
  function row(parts, cls) { var r = el('div', 'sdr ' + (cls || '')); parts.forEach(function (p) { if (p) r.appendChild(typeof p === 'string' ? el('span', 'sdl', p) : p); }); return r; }
  function sect(t) { return el('div', 'sdh', t); }
  function lineRow(name, on, onFn, color, colFn, width, wFn, style, sFn, extra) {
    var c = chk(name, on, onFn); c.row.classList.add('grow');
    var r = el('div', 'sdr sdline'); r.appendChild(c.row);
    if (color != null) r.appendChild(col(color, colFn));
    if (width != null) r.appendChild(sel([[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']], width, function (v) { wFn(+v); }));
    if (style != null) r.appendChild(sel([['solid', '실선'], ['dash', '파선'], ['dot', '점선']], style, sFn));
    if (extra) r.appendChild(extra);
    return r;
  }
  function tfRows(hide, fn) {
    var box = el('div');
    box.appendChild(el('div', 'muted', '체크한 시간 단위에서만 보입니다.'));
    J.TFS.forEach(function (t) {
      var c = chk(t[0] + '봉', !(hide && hide.indexOf(t[1]) >= 0), function (v) {
        var list = (hide || []).filter(function (x) { return x !== t[1]; }); if (!v) list.push(t[1]); hide = list; fn(list);
      });
      box.appendChild(c.row);
    });
    return box;
  }

  // ---------- 창 뼈대 ----------
  function build() {
    back = el('div'); back.id = 'sdlg';
    card = el('div', 'sdcard');
    var head = el('div', 'sdhead'); titleEl = el('b', '', ''); var x = el('button', 'sdx', '✕'); x.type = 'button'; x.title = '닫기 (확인)'; x.onclick = function () { close(true); };
    head.appendChild(titleEl); head.appendChild(el('span', 'sp')); head.appendChild(x);
    tabsEl = el('div', 'sdtabs'); bodyEl = el('div', 'sdbody');
    var foot = el('div', 'sdfoot');
    var def = el('button', 'sdbtn ghost', '기본설정 ▾'); def.type = 'button';
    var menu = el('div', 'sdmenu'); var reset = el('button', '', '기본값으로 되돌리기'); reset.type = 'button'; menu.appendChild(reset); menu.style.display = 'none';
    def.onclick = function () { menu.style.display = menu.style.display === 'none' ? 'block' : 'none'; };
    reset.onclick = function () { menu.style.display = 'none'; if (cfgSpec && cfgSpec.reset) { cfgSpec.reset(); renderTab(); } };
    var wrapDef = el('div', 'sdwrapdef'); wrapDef.appendChild(def); wrapDef.appendChild(menu);
    var cancel = el('button', 'sdbtn', '취소'); cancel.type = 'button'; cancel.onclick = function () { close(false); };
    var ok = el('button', 'sdbtn pri', '확인'); ok.type = 'button'; ok.onclick = function () { close(true); };
    foot.appendChild(wrapDef); foot.appendChild(el('span', 'sp')); foot.appendChild(cancel); foot.appendChild(ok);
    card.appendChild(head); card.appendChild(tabsEl); card.appendChild(bodyEl); card.appendChild(foot);
    back.appendChild(card); document.body.appendChild(back);
    // 제목줄을 끌어 창 옮기기 (옮기면 뒤 배경이 투명해지고 차트를 그대로 만질 수 있음)
    head.title = '끌어서 옮기기'; head.style.cursor = 'move'; head.style.touchAction = 'none';
    head.addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('button')) return;
      var sx = e.clientX, sy = e.clientY, ox = card._dx || 0, oy = card._dy || 0, r = card.getBoundingClientRect();
      try { head.setPointerCapture(e.pointerId); } catch (er) {}
      function mv(ev) {
        var dx = ox + ev.clientX - sx, dy = oy + ev.clientY - sy;
        var minX = ox - r.left, maxX = ox + innerWidth - r.right, minY = oy - r.top, maxY = oy + innerHeight - r.bottom;
        dx = Math.max(Math.min(minX, 0), Math.min(maxX, dx)); dy = Math.max(Math.min(minY, 0), Math.min(maxY, dy));
        card._dx = dx; card._dy = dy; card.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; back.classList.add('moved');
      }
      function up() { head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up); }
      head.addEventListener('pointermove', mv); head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
      e.preventDefault();
    });
    back.addEventListener('pointerdown', function (e) { if (e.target === back) close(true); });
    document.addEventListener('keydown', function (e) { if (back && back.classList.contains('on') && e.key === 'Escape') { e.stopPropagation(); close(false); } }, true);
  }
  function renderTab() {
    tabsEl.innerHTML = '';
    cfgSpec.tabs.forEach(function (t, i) {
      var b = el('button', 'sdtab' + (i === curTab ? ' on' : ''), t.name); b.type = 'button';
      b.onclick = function () { curTab = i; renderTab(); }; tabsEl.appendChild(b);
    });
    bodyEl.innerHTML = ''; cfgSpec.tabs[curTab].render(bodyEl);
  }
  function open(spec) {
    if (!back) build();
    if (back.classList.contains('on')) close(true);
    card._dx = 0; card._dy = 0; card.style.transform = ''; back.classList.remove('moved');
    cfgSpec = spec; curTab = 0; titleEl.textContent = spec.title;
    spec.snap = spec.snapshot(); back.classList.add('on'); renderTab();
  }
  function close(ok) {
    if (!back || !back.classList.contains('on')) return;
    if (!ok && cfgSpec && cfgSpec.restore) cfgSpec.restore(cfgSpec.snap);
    back.classList.remove('on'); var s = cfgSpec; cfgSpec = null;
    if (s && s.after) s.after(ok);
  }
  function restoreObj(target, snap) { var o = JSON.parse(snap); Object.keys(target).forEach(function (k) { delete target[k]; }); Object.keys(o).forEach(function (k) { target[k] = o[k]; }); }

  // ---------- 지표 설정 ----------
  SD.openInd = function (panel, ind) {
    var JI = window.JunoInd, def = JI && JI.defs[ind.type];
    function apply() { J.saveState(); J.commitInd(panel); }
    function defLines() {
      if (def) { var n = def.names; n = typeof n === 'function' ? n(ind) : n; return def.lines(ind).map(function (L, i) { return { name: (n && n[i]) || (def.custom ? '선 ' + (i + 1) : '선 ' + (i + 1)), color: L.color, hist: L.kind === 'hist' }; }); }
      if (ind.type === 'alligator') return [{ name: '턱', color: '#2196f3' }, { name: '이빨', color: '#f23645' }, { name: '입술', color: '#26a69a' }];
      return [{ name: ind.type === 'vwma' ? 'VWMA' : '이동평균선', color: ind.color }];
    }
    function fillsOf() { if (!def || !def.fills) return []; return typeof def.fills === 'function' ? def.fills(ind) : def.fills; }
    var spec = {
      title: J.indName(ind),
      snapshot: function () { return JSON.stringify(ind); },
      restore: function (snap) { restoreObj(ind, snap); apply(); },
      reset: function () { delete ind.ls; delete ind.fl; delete ind.hideTf; ind.w = 1; var JJ = def; if (JJ) JJ.params.forEach(function (q) { ind.p[q.k] = q.def; }); apply(); },
      tabs: [
        { name: '인풋', render: function (b) {
          var any = false;
          function inp(label, el1) { any = true; b.appendChild(row([label, el1], 'sdspace')); }
          if (def) {
            def.params.forEach(function (q) {
              var lab = q.l;
              if (q.opts) inp(lab, sel(q.opts.map(function (o, i) { return [i, o]; }), ind.p[q.k], function (v) { ind.p[q.k] = +v; apply(); }));
              else if (q.min === 0 && q.max === 1) { any = true; b.appendChild(chk(lab, ind.p[q.k], function (v) { ind.p[q.k] = v ? 1 : 0; apply(); }).row); }
              else inp(lab, numIn(ind.p[q.k], q.min, q.max, q.step < 1 ? q.step : 1, function (v) { ind.p[q.k] = v; apply(); }));
            });
            if (def.custom) { any = true; var eb = el('button', 'sdbtn', '코드 고치기'); eb.type = 'button'; eb.onclick = function () { close(true); J.Custom.edit(J.Custom.get(ind.type)); J.side.open('ind'); }; b.appendChild(eb); }
          } else if (ind.type === 'ma') {
            inp('종류', sel(Object.keys(J.MA_NAMES).map(function (k) { return [k, J.MA_NAMES[k]]; }), ind.p.kind, function (v) { ind.p.kind = v; apply(); }));
            inp('기간', numIn(ind.p.len, 1, 5000, 1, function (v) { ind.p.len = v; apply(); }));
          } else if (ind.type === 'vwma') inp('기간', numIn(ind.p.len, 1, 5000, 1, function (v) { ind.p.len = v; apply(); }));
          else [['턱 길이', 'jl', 1], ['턱 이동', 'jo', 0], ['이빨 길이', 'tl', 1], ['이빨 이동', 'to', 0], ['입술 길이', 'll', 1], ['입술 이동', 'lo', 0]].forEach(function (f) {
            inp(f[0], numIn(ind.p[f[1]], f[2], f[2] ? 500 : 100, 1, function (v) { ind.p[f[1]] = v; apply(); }));
          });
          if (!any) b.appendChild(el('div', 'muted', '이 지표는 따로 설정할 값이 없습니다.'));
        } },
        { name: '모양', render: function (b) {
          var lines = defLines();
          b.appendChild(sect('선'));
          lines.forEach(function (L, li) {
            var o = (ind.ls = ind.ls || [])[li] = (ind.ls[li] || {});
            var r = lineRow(L.name, o.v !== false, function (v) { o.v = v; apply(); },
              o.c || L.color, function (v) { o.c = v; apply(); },
              L.hist ? null : (o.w || ind.w || 1), function (v) { o.w = v; apply(); },
              L.hist ? null : (o.d || 'solid'), function (v) { o.d = v; apply(); });
            b.appendChild(r);
            if (!L.hist && J.SHAPE_LIST) { var sr = el('div', 'sdr sdshape'); sr.appendChild(el('span', 'sdl muted', '선 모양')); sr.appendChild(sel(J.SHAPE_LIST, o.s || 'line', function (v) { o.s = v; apply(); })); b.appendChild(sr); }
          });
          var fl = fillsOf();
          if (fl.length) {
            b.appendChild(sect('채우기'));
            fl.forEach(function (f, fi) {
              var o = (ind.fl = ind.fl || [])[fi] = (ind.fl[fi] || {});
              var r = el('div', 'sdr sdline'), c = chk(f.name, o.on !== false, function (v) { o.on = v; apply(); }); c.row.classList.add('grow'); r.appendChild(c.row);
              r.appendChild(col(o.color || (f.byLine ? '#5cf0d7' : f.color), function (v) { o.color = v; apply(); }));
              if (f.two) r.appendChild(col(o.color2 || f.color2, function (v) { o.color2 = v; apply(); }));
              var al = el('input', 'sdrange'); al.type = 'range'; al.min = 2; al.max = 80; al.value = Math.round((o.alpha != null ? o.alpha : f.alpha) * 100);
              al.title = '진하기'; al.oninput = function () { o.alpha = al.value / 100; apply(); }; r.appendChild(al);
              b.appendChild(r);
            });
          }
          if (!lines.length && !fl.length) b.appendChild(el('div', 'muted', '바꿀 수 있는 모양이 없습니다.'));
          // 선 색을 직접 고르면 추세 색(상승/하락) 대신 그 색 하나로 그려진다는 안내
          b.appendChild(el('div', 'muted', '색을 직접 고르면 추세에 따라 바뀌던 색 대신 고른 색 하나로 그려집니다. "기본설정 → 기본값으로 되돌리기"로 원래대로 돌릴 수 있습니다.'));
        } },
        { name: '보임', render: function (b) { b.appendChild(tfRows(ind.hideTf, function (l) { ind.hideTf = l; apply(); })); } }
      ]
    };
    open(spec);
  };

  // ---------- 그림 설정 ----------
  var TYPE_NAMES = { trend: '추세선', ray: '연장선', hline: '수평선', vline: '수직선', rect: '사각형', fib: '피보나치 되돌림', text: '텍스트', measure: '자', pin: '시간·가격 표시', callout: '말풍선', rr: '손익비 박스', brush: '브러시', channel: '평행 채널' };
  SD.openDraw = function (s, id) {
    var d = J.Draw.find(s, id); if (!d) return;
    function apply() { J.Draw.remember(d); J.Draw.save(); }
    var accent = J.css('--accent');
    var spec = {
      title: (TYPE_NAMES[d.type] || '그림') + ' 설정',
      snapshot: function () { return JSON.stringify(d); },
      restore: function (snap) { restoreObj(d, snap); apply(); },
      reset: function () { ['col', 'w', 'ls', 'tc', 'nb', 'nf', 'fc', 'fa', 'hb', 'hs', 'lv', 'mid', 'hideTf'].forEach(function (k) { delete d[k]; }); J.Draw.forget(d.type); J.Draw.save(); },
      tabs: [
        { name: '모양', render: function (b) {
          if (d.type === 'callout' || d.type === 'pin') {
            b.appendChild(row([d.type === 'pin' ? '메모 (선택)' : '글자', (function () { var i = el('textarea', 'sdtxt'); i.rows = 3; i.maxLength = 300; i.style.resize = 'vertical'; i.placeholder = '엔터로 줄바꿈'; i.value = d.txt || ''; i.oninput = function () { d.txt = i.value; apply(); }; return i; })()], 'sdspace'));
            b.appendChild(row(['글자 색', col(d.tc || '#ffffff', function (v) { d.tc = v; apply(); })], 'sdspace'));
            b.appendChild(row(['말풍선 색', col(d.col || accent, function (v) { d.col = v; apply(); })], 'sdspace'));
            b.appendChild(row(['글자 크기', sel([1, 2, 3, 4, 5].map(function (n) { return [n, String(n)]; }), Math.round(d.w || 1.5), function (v) { d.w = +v; apply(); })], 'sdspace'));
          } else if (d.type === 'text') {
            b.appendChild(row(['글자', (function () { var i = el('textarea', 'sdtxt'); i.rows = 3; i.maxLength = 300; i.style.resize = 'vertical'; i.placeholder = '엔터로 줄바꿈'; i.value = d.txt || ''; i.oninput = function () { d.txt = i.value; apply(); }; return i; })()], 'sdspace'));
            b.appendChild(row(['글자 색', col(d.tc || d.col || accent, function (v) { d.tc = v; d.col = v; apply(); })], 'sdspace'));
            b.appendChild(row(['글자 크기', sel([1, 2, 3, 4, 5].map(function (n) { return [n, String(n)]; }), Math.round(d.w || 1.5), function (v) { d.w = +v; apply(); })], 'sdspace'));
          } else if (d.type === 'fib') {
            b.appendChild(sect('레벨'));
            J.FIB.forEach(function (f, i) {
              var o = (d.lv = d.lv || [])[i] = (d.lv[i] || {});
              b.appendChild(lineRow(String(f[0]), o.on !== false, function (v) { o.on = v; apply(); }, o.col || f[1], function (v) { o.col = v; apply(); }));
            });
            b.appendChild(sect('연결선'));
            b.appendChild(lineRow('대각선', true, function () {}, d.col || accent, function (v) { d.col = v; apply(); }, Math.round(d.w || 1.5), function (v) { d.w = v; apply(); }));
          } else if (d.type === 'rect') {
            b.appendChild(sect('테두리'));
            b.appendChild(lineRow('테두리', !d.nb, function (v) { d.nb = !v; apply(); }, d.col || accent, function (v) { d.col = v; apply(); }, Math.round(d.w || 1.5), function (v) { d.w = v; apply(); }, d.ls || 'solid', function (v) { d.ls = v; apply(); }));
            b.appendChild(sect('채우기'));
            var fr = el('div', 'sdr sdline'), fc = chk('채우기', !d.nf, function (v) { d.nf = !v; apply(); }); fc.row.classList.add('grow'); fr.appendChild(fc.row);
            fr.appendChild(col(d.fc || d.col || accent, function (v) { d.fc = v; apply(); }));
            var ra = el('input', 'sdrange'); ra.type = 'range'; ra.min = 2; ra.max = 80; ra.value = Math.round((d.fa != null ? d.fa : 0.14) * 100); ra.oninput = function () { d.fa = ra.value / 100; apply(); }; fr.appendChild(ra);
            b.appendChild(fr);
            b.appendChild(chk('중앙선', d.mid, function (v) { d.mid = v; apply(); }).row);
          } else if (d.type === 'channel') {
            b.appendChild(sect('선'));
            b.appendChild(lineRow('기준선', !d.hb, function (v) { d.hb = !v; apply(); }, d.col || accent, function (v) { d.col = v; apply(); }, Math.round(d.w || 1.5), function (v) { d.w = v; apply(); }, d.ls || 'solid', function (v) { d.ls = v; apply(); }));
            b.appendChild(lineRow('위·아래 선', !d.hs, function (v) { d.hs = !v; apply(); }, null, null, null, null, null, null, sel([[1, '1개'], [2, '2개'], [3, '3개'], [4, '4개'], [5, '5개'], [6, '6개']], d.n || 2, function (v) { d.n = +v; apply(); })));
            b.appendChild(sect('채우기'));
            var cr = el('div', 'sdr sdline'), cc2 = chk('채우기', !d.nf, function (v) { d.nf = !v; apply(); }); cc2.row.classList.add('grow'); cr.appendChild(cc2.row);
            cr.appendChild(col(d.fc || d.col || accent, function (v) { d.fc = v; apply(); }));
            var cra = el('input', 'sdrange'); cra.type = 'range'; cra.min = 2; cra.max = 60; cra.value = Math.round((d.fa != null ? d.fa : 0.07) * 100); cra.oninput = function () { d.fa = cra.value / 100; apply(); }; cr.appendChild(cra);
            b.appendChild(cr);
          } else {
            var isLine = ['trend', 'ray', 'hline', 'vline'].indexOf(d.type) >= 0;
            b.appendChild(sect('선'));
            b.appendChild(lineRow(TYPE_NAMES[d.type] || '선', true, function () {}, d.col || (d.type === 'measure' ? '#26a69a' : accent), function (v) { d.col = v; apply(); }, Math.round(d.w || (d.type === 'brush' ? 2 : 1.5)), function (v) { d.w = v; apply(); }, isLine ? (d.ls || 'solid') : null, function (v) { d.ls = v; apply(); }));
          }
          if (['trend', 'ray', 'hline', 'vline', 'rect', 'channel', 'fib'].indexOf(d.type) >= 0) {
            b.appendChild(sect('글자'));
            var ti = el('input', 'sdtxt'); ti.type = 'text'; ti.maxLength = 60; ti.placeholder = '선에 넣을 글자'; ti.value = d.txt || ''; ti.oninput = function () { d.txt = ti.value; apply(); };
            b.appendChild(row(['글자', ti], 'sdspace'));
            b.appendChild(row(['글자 색', col(d.tc || d.col || accent, function (v) { d.tc = v; apply(); })], 'sdspace'));
          }
          if (['hline', 'trend', 'ray', 'channel'].indexOf(d.type) >= 0) {
            // 선 종류: 일반선 / 알림선(뚫림·닿음) / 민감 알림선(+ S/R flip · 지지/저항 …)
            b.appendChild(sect('선 종류'));
            var lvDesc = el('div', 'muted', '');
            var lvTxt = ['알림 없는 평범한 선이에요.', '선에 닿거나 뚫리면 알려요. (닿음 + 뚫림[이변 감시])', '알림선 기능에 더해 S/R flip(뚫은 뒤 되돌아와 지지↔저항이 바뀜), 지지(닿은 뒤 위로 마감), 저항(닿은 뒤 아래로 마감)도 알려요.'];
            var lvS = sel(J.LV_NAMES.map(function (n, i) { return [String(i), n]; }), String(J.lvGet(d)), function (v) { J.lvSet(d, +v); lvDesc.textContent = lvTxt[+v] + (d.type === 'channel' && +v ? ' (채널은 닿음만)' : ''); apply(); });
            b.appendChild(row(['종류', lvS], 'sdspace'));
            lvDesc.textContent = lvTxt[J.lvGet(d)] + (d.type === 'channel' && J.lvGet(d) ? ' (채널은 닿음만)' : ''); b.appendChild(lvDesc);
            if (d.type !== 'channel') {
              var an = d.an = d.an || { on: false, tf: '15', n: 2 };
              var rearm = function () { an.base = null; an.proc = null; an.cnt = 0; an.since = Math.floor(Date.now() / 1000); if (d.sr) { d.sr.base = null; d.sr.proc = null; d.sr.cnt = 0; d.sr.fl = null; d.sr.since = an.since; } };
              var tfS = sel(J.TFS.filter(function (t) { return t[1] !== 'Y' && t[1] !== '10s'; }).map(function (t) { return [t[1], t[0] + '봉']; }), an.tf || '15', function (v) { an.tf = v; rearm(); apply(); });
              var nI = el('input', 'sdnum'); nI.type = 'number'; nI.min = 1; nI.max = 500; nI.step = 1; nI.value = an.n || 2; nI.style.width = '64px';
              nI.onchange = function () { var v = Math.max(1, Math.min(500, Math.round(Number(nI.value) || 2))); nI.value = v; an.n = v; an.cnt = 0; apply(); };
              var r = el('div', 'sdr sdline'); r.appendChild(el('span', 'sdl', '뚫림 판단')); r.appendChild(tfS); r.appendChild(nI); r.appendChild(el('span', 'sdl', '개 연속 마감')); b.appendChild(r);
              if (an.last) b.appendChild(el('div', 'muted', '⚡ 마지막 이변: ' + new Date(an.last.t * 1000).toLocaleString('ko-KR') + ' · ' + (an.last.dir > 0 ? '선 위로 이탈' : '선 아래로 이탈')));
            }
          }
          b.appendChild(sect('기타'));
          b.appendChild(chk('🔒 고정 (움직이지 않게)', d.lock, function (v) { d.lock = v; apply(); }).row);
        } },
        { name: '보임', render: function (b) { b.appendChild(tfRows(d.hideTf, function (l) { d.hideTf = l; apply(); })); } }
      ]
    };
    open(spec);
  };

  // ---------- 차트 설정 (캔들 / 화면) ----------
  SD.openChart = function () {
    var st = J.state;
    function C() { return J.chartCfg(); }
    function set(fn) { var c = C(); fn(c); st.chart = c; J.saveState(); J.applyChartAll(); }
    var up = J.css('--up'), dn = J.css('--down'), line = J.css('--line'), bg = J.css('--bg');
    function cdl(label, key) {
      var c = C()[key], r = el('div', 'sdr sdline'), k = chk(label, c.on, function (v) { set(function (x) { x[key].on = v; }); }); k.row.classList.add('grow');
      r.appendChild(k.row);
      r.appendChild(col(c.up || up, function (v) { set(function (x) { x[key].up = v; }); }));
      r.appendChild(col(c.dn || dn, function (v) { set(function (x) { x[key].dn = v; }); }));
      return r;
    }
    var spec = {
      title: '차트 설정',
      snapshot: function () { return JSON.stringify(st.chart || {}); },
      restore: function (snap) { st.chart = JSON.parse(snap); J.saveState(); J.applyChartAll(); },
      reset: function () { st.chart = {}; J.saveState(); J.applyChartAll(); },
      tabs: [
        { name: '캔들', render: function (b) {
          var c = C();
          b.appendChild(row([el('span', 'grow'), el('span', 'sdl sdcolh', '상승'), el('span', 'sdl sdcolh', '하락')], 'sdline'));
          b.appendChild(cdl('몸통', 'body')); b.appendChild(cdl('테두리', 'border')); b.appendChild(cdl('심지', 'wick'));
          b.appendChild(chk('상승 캔들 속 비우기 (테두리 색으로 표시)', c.hollow, function (v) { set(function (x) { x.hollow = v; }); }).row);
        } },
        { name: '화면', render: function (b) {
          var c = C();
          b.appendChild(sect('격자'));
          b.appendChild(chk('세로 격자선', c.gridV, function (v) { set(function (x) { x.gridV = v; }); }).row);
          b.appendChild(chk('가로 격자선', c.gridH, function (v) { set(function (x) { x.gridH = v; }); }).row);
          b.appendChild(row(['격자 색', col(c.gridCol || line, function (v) { set(function (x) { x.gridCol = v; }); })], 'sdspace'));
          b.appendChild(sect('배경'));
          var bgOn = chk('배경색 직접 고르기', !!c.bg, function (v) { set(function (x) { x.bg = v ? (bgIn.value) : ''; }); }); var bgIn = col(c.bg || bg, function (v) { set(function (x) { x.bg = v; }); bgOn.input.checked = true; });
          var br = el('div', 'sdr sdline'); bgOn.row.classList.add('grow'); br.appendChild(bgOn.row); br.appendChild(bgIn); b.appendChild(br);
          b.appendChild(sect('하단 지표 칸 (RSI, MACD 등)'));
          b.appendChild(chk('세로 격자선', c.sGridV !== false, function (v) { set(function (x) { x.sGridV = v; }); }).row);
          b.appendChild(chk('가로 격자선', c.sGridH !== false, function (v) { set(function (x) { x.sGridH = v; }); }).row);
          b.appendChild(row(['격자 색', col(c.sGridCol || line, function (v) { set(function (x) { x.sGridCol = v; }); })], 'sdspace'));
          var sbOn = chk('배경색 직접 고르기', !!c.sBg, function (v) { set(function (x) { x.sBg = v ? (sbIn.value) : ''; }); }); var sbIn = col(c.sBg || bg, function (v) { set(function (x) { x.sBg = v; }); sbOn.input.checked = true; });
          var sr = el('div', 'sdr sdline'); sbOn.row.classList.add('grow'); sr.appendChild(sbOn.row); sr.appendChild(sbIn); b.appendChild(sr);
          b.appendChild(sect('표시'));
          b.appendChild(chk('십자선', c.cross, function (v) { set(function (x) { x.cross = v; }); }).row);
          b.appendChild(chk('거래량', c.vol, function (v) { set(function (x) { x.vol = v; }); }).row);
          b.appendChild(chk('현재가 점선', c.pline, function (v) { set(function (x) { x.pline = v; }); }).row);
        } }
      ]
    };
    open(spec);
  };

  J.SD = SD;
  // 상단 바의 차트 설정 버튼
  var top = document.getElementById('top'), rl = document.getElementById('reload');
  if (top && rl) {
    var gb = el('button', '', '⚙'); gb.id = 'chartset'; gb.type = 'button'; gb.title = '차트 설정 (캔들 색, 격자, 배경 등)'; gb.setAttribute('aria-label', '차트 설정');
    top.insertBefore(gb, rl); gb.onclick = function () { SD.openChart(); };
  }
})();
