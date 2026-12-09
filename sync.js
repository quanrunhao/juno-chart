/* 백업: 지표, 그림, 템플릿 등 설정을 글자 코드로 내보내고 다른 기기에서 가져오기 */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var PREFIX = 'JUNO1:';
  var SKIP = { 'juno.side': 1, 'juno.alertlog': 1, 'juno.okx': 1, 'juno.gh': 1, 'juno.syncat': 1, 'juno.syncauto': 1, 'juno.liq': 1, 'juno.whale': 1, 'juno.hideall': 1 };   // juno.okx = OKX API 키 (절대 백업에 넣지 않음)          // 기기마다 다른 값은 제외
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


  // ---------- 한 번에 보내기 / 받기 (저장소의 data/sync.json 이용, 암호화 없음) ----------
  var GHREPO = 'quanrunhao/juno-chart', GHPATH = 'data/sync.json', API = 'https://api.github.com/repos/' + GHREPO + '/contents/' + GHPATH;
  // 옮길 것: 알림 목록, 그림(닿음신호·이변 감시 선 포함), 그림 기본 스타일, 지표·차트 설정, 템플릿, 와치 즐겨찾기, 주가 메인 종목
  // 옮기지 않는 것: 텔레그램·GitHub·OKX 키, 알림 기록, 화면 배치 같은 기기별 설정
  var SYNC_KEYS = ['juno.alerts', 'juno.draw', 'juno.drawdef', 'juno.state', 'juno.tpl', 'juno.watch', 'juno.quotes'];
  function tok() { return (J.ghTok ? J.ghTok() : (J.store('juno.gh') || {}).token) || ''; }
  function hdr(raw) { return { Authorization: 'Bearer ' + tok(), Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' }; }
  function devName() { var u = navigator.userAgent; return /iPad/.test(u) ? '아이패드' : /iPhone/.test(u) ? '아이폰' : /Android/.test(u) ? '안드로이드' : /Mac/.test(u) ? '맥' : /Windows/.test(u) ? '윈도우 PC' : '기기'; }
  function syncPush() {
    var data = {}; SYNC_KEYS.forEach(function (k) { var v = localStorage.getItem(k); if (v != null) data[k] = v; });
    var body = JSON.stringify({ t: Date.now(), from: devName(), data: data });
    if (body.length > 900000) return Promise.reject(new Error('내용이 너무 커요 (' + Math.round(body.length / 1000) + 'KB)'));
    return fetch(API, { headers: hdr(false) }).then(function (r) { return r.status === 404 ? null : r.json(); }).then(function (cur) {
      var put = { message: '기기 동기화 (' + devName() + ')', content: btoa(unescape(encodeURIComponent(body))) };
      if (cur && cur.sha) put.sha = cur.sha;
      return fetch(API, { method: 'PUT', headers: hdr(false), body: JSON.stringify(put) });
    }).then(function (r) { if (!r.ok) throw new Error(r.status === 401 || r.status === 403 || r.status === 404 ? '토큰이 없거나 권한이 부족해요 (' + r.status + ')' : '보내지 못했어요 (' + r.status + ')'); return { n: Object.keys(data).length, t: Date.now() }; });
  }
  function syncGet() {
    return fetch(API, { headers: hdr(true), cache: 'no-store' }).then(function (r) {
      if (r.status === 404) throw new Error('아직 보낸 내용이 없어요. 다른 기기에서 먼저 "보내기"를 누르세요.');
      if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? '토큰이 없거나 권한이 부족해요 (' + r.status + ')' : '받지 못했어요 (' + r.status + ')');
      return r.text();
    }).then(function (t) { var o = JSON.parse(t); if (!o || !o.data) throw new Error('받은 내용을 읽을 수 없어요'); return o; });
  }
  function syncApply(o) {
    Object.keys(o.data).forEach(function (k) { if (SYNC_KEYS.indexOf(k) >= 0 && typeof o.data[k] === 'string') localStorage.setItem(k, o.data[k]); });
    localStorage.setItem('juno.syncat', String(o.t));
  }
  function fmtT(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); }
  // 받기 전용 기기: 몇 분마다 확인해서 더 새로운 게 있으면 받아서 다시 불러온다
  var autoTimer = null;
  function autoOn(f) {
    try { localStorage.setItem('juno.syncauto', f ? '1' : '0'); } catch (e) {}
    clearInterval(autoTimer); autoTimer = null;
    if (f) autoTimer = setInterval(autoCheck, 180000), setTimeout(autoCheck, 4000);
  }
  function autoCheck() {
    if (!tok()) return;
    syncGet().then(function (o) {
      var last = +localStorage.getItem('juno.syncat') || 0;
      if (o.t > last) { syncApply(o); location.reload(); }
    }).catch(function () {});
  }
  if (localStorage.getItem('juno.syncauto') === '1') autoOn(true);

  function mountQuick(sc) {
    var s0 = el('div', 'sec'); s0.appendChild(el('h4', '', '한 번에 보내기 · 받기 (기기끼리 자동 동기화)'));
    s0.appendChild(el('div', 'muted', '컴퓨터에서 "보내기"를 누르면 알림, 그림(닿음신호·이변 감시 선), 지표·차트 설정, 템플릿, 즐겨찾기가 저장소에 올라가요. 다른 기기에서 "받기"를 누르면 그 내용으로 바뀌어요. 텔레그램·GitHub 토큰은 올라가지 않고 기기마다 따로 넣어야 해요. 저장소가 공개라 올린 내용은 누구나 볼 수 있어요(암호화 없음).'));
    var tk = el('input', 'sinp'); tk.type = 'password'; tk.placeholder = 'GitHub 토큰 (이 저장소 Contents 읽기·쓰기)'; tk.value = tok(); tk.style.width = '100%'; tk.style.boxSizing = 'border-box';
    tk.onchange = function () { if (J.ghTok) J.ghTok(tk.value); else { var g = J.store('juno.gh') || {}; g.token = tk.value.trim(); J.store('juno.gh', g); } };
    var msg = el('div', 'muted'), row = el('div', 'frm');
    var bs = el('button', 'sbtn pri', '⬆ 보내기'); bs.type = 'button';
    bs.onclick = function () {
      tk.onchange(); if (!tok()) { msg.textContent = 'GitHub 토큰을 먼저 넣어주세요.'; return; }
      if (!confirm('이 기기의 알림·그림·지표 설정을 저장소에 올립니다. 이전에 올린 내용은 덮어써져요. 계속할까요?')) return;
      msg.textContent = '보내는 중…';
      syncPush().then(function (r) { msg.textContent = '보냈어요 (' + r.n + '묶음) · ' + fmtT(r.t) + ' · 다른 기기에서 받기를 누르세요.'; }).catch(function (e) { msg.textContent = '실패: ' + (e && e.message); });
    };
    var br = el('button', 'sbtn danger', '⬇ 받기'); br.type = 'button';
    br.onclick = function () {
      tk.onchange(); if (!tok()) { msg.textContent = 'GitHub 토큰을 먼저 넣어주세요.'; return; }
      msg.textContent = '확인 중…';
      syncGet().then(function (o) {
        if (!confirm(o.from + '에서 ' + fmtT(o.t) + '에 보낸 내용으로 이 기기의 설정이 바뀝니다. 계속할까요?')) { msg.textContent = '취소했어요.'; return; }
        syncApply(o); msg.textContent = '받았어요. 화면을 다시 불러옵니다…'; setTimeout(function () { location.reload(); }, 600);
      }).catch(function (e) { msg.textContent = '실패: ' + (e && e.message); });
    };
    row.appendChild(bs); row.appendChild(br);
    var ac = el('label', 'frm'), acc = el('input'); acc.type = 'checkbox'; acc.checked = localStorage.getItem('juno.syncauto') === '1';
    acc.onchange = function () { tk.onchange(); autoOn(acc.checked); msg.textContent = acc.checked ? '3분마다 확인해서 새 내용이 있으면 자동으로 받아요 (받기 전용 기기에서만 켜세요).' : '자동 받기를 껐어요.'; };
    ac.appendChild(acc); ac.appendChild(document.createTextNode(' 이 기기는 받기 전용: 3분마다 자동으로 받아서 갱신 (아이패드 알람용)'));
    s0.appendChild(tk); s0.appendChild(row); s0.appendChild(ac); s0.appendChild(msg); sc.appendChild(s0);
  }

  function mount(c) {
    var sc = el('div', 'dscroll'); c.appendChild(sc);
    mountQuick(sc);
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
