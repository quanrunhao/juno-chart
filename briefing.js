/* 인사이트 > 아침 브리핑: 서버가 매일 아침 계산한 밤사이 숫자와, AI가 뉴스를 보고 쓴 설명을 보여준다 (data/briefing.json) */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, box, data = null, msg = '불러오는 중...';
  function cls(v) { return v == null ? '' : v >= 0 ? 'up' : 'dn'; }
  function pct(v) { return v == null ? '-' : (v >= 0 ? '+' : '') + v.toFixed(2) + '%'; }
  function num(f) { return f.kind === 'yield' ? f.last.toFixed(2) + '%' : f.last >= 1000 ? Math.round(f.last).toLocaleString('en-US') : f.last.toFixed(2); }
  function md(d) { var x = new Date(d * 1000); return (x.getMonth() + 1) + '/' + x.getDate(); }
  function list(title, arr, note) {
    if (!arr || !arr.length) return;
    var s = el('section', 'fsec'), h = el('div', 'fhead'); h.innerHTML = '<h3></h3>'; h.children[0].textContent = title; s.appendChild(h);
    var ul = el('ul', 'brul'); arr.forEach(function (x) { var li = el('li'); li.textContent = x; ul.appendChild(li); }); s.appendChild(ul);
    if (note) s.appendChild(el('div', 'muted', note)); box.appendChild(s);
  }
  function render() {
    if (!box) return; box.innerHTML = '';
    var h = el('div', 'inshead'), t = el('h2'); t.textContent = '아침 브리핑'; h.appendChild(t); box.appendChild(h);
    if (!data) { box.appendChild(el('div', 'muted', msg)); return; }
    var age = (Date.now() - data.updated) / 3600000, b = data.brief || {};
    var top = el('div', 'imood'); top.textContent = (b.headline || '밤사이 숫자 요약') + '  ·  ' + new Date(data.updated).toLocaleString('ko-KR') + ' 기준' + (age > 30 ? ' (오래된 자료예요)' : ''); box.appendChild(top);
    var order = ['btc', 'eth', 'ixic', 'spx', 'vix', 'tnx', 'krw', 'dxy', 'oil', 'gold'], g = el('div', 'icards');
    order.forEach(function (k) {
      var f = data.facts[k]; if (!f) return; var d = el('div', 'icard'); d.innerHTML = '<small></small><b></b><span></span><small></small>';
      d.children[0].textContent = f.name; d.children[1].textContent = num(f);
      var main = f.kind === 'coin' ? f.c12 : f.kind === 'yield' ? f.bp : f.c1;
      d.children[2].textContent = f.kind === 'coin' ? '12시간 ' + pct(f.c12) : f.kind === 'yield' ? '전일 대비 ' + (f.bp >= 0 ? '+' : '') + f.bp.toFixed(1) + 'bp' : '전일 대비 ' + pct(f.c1);
      d.children[2].className = k === 'vix' ? (main >= 0 ? 'dn' : 'up') : cls(main);
      d.children[3].textContent = f.kind === 'coin' ? '24시간 ' + pct(f.c24) : f.kind === 'yield' ? '' : '5거래일 ' + pct(f.c5) + ' · 기준 ' + md(f.asof);
      g.appendChild(d);
    }); box.appendChild(g);
    if (data.sector) box.appendChild(el('div', 'muted', '미국 섹터(1일) · ' + data.sector));
    list('밤사이 일어난 일', b.overnight);
    list('움직임의 이유 (AI의 추정)', b.reasons, '뉴스 제목을 근거로 AI가 추정한 내용이라 틀릴 수 있어요. 원인을 확정하는 자료가 아닙니다.');
    list('오늘 확인하고 대비할 것', b.watch.length ? b.watch : data.events);
    if (data.events && data.events.length && b.watch && b.watch.length) list('오늘 주요 경제일정 (한국시간)', data.events);
    var f = el('div', 'muted'); f.textContent = (data.ai ? 'AI 설명: ' + data.model + ' (GitHub Models 무료) · ' : 'AI 설명을 만들지 못해 숫자 요약만 표시했어요 · ') + '숫자는 코인베이스·야후 지연 시세로 코드가 계산했고, 매일 한국시간 아침 7시쯤 갱신돼요. 투자 조언이 아니며 매수·매도 신호가 아닙니다.'; box.appendChild(f);
  }
  function load() {
    var base = location.pathname.replace(/[^\/]*$/, '');
    fetch(base + 'data/briefing.json?' + Date.now()).then(function (r) { return r.json(); }).then(function (j) { if (!j.facts) throw 0; data = j; render(); }).catch(function () { msg = '브리핑이 아직 없어요. 매일 한국시간 아침 7시쯤 서버가 만들어요.'; render(); });
  }
  J.insight.register('briefing', { label: '아침 브리핑', order: 5, mount: function (c) { box = el('div', 'inswrap'); c.appendChild(box); render(); load(); }, onShow: function () { if (!data || Date.now() - data.updated > 600000) load(); } });
})();
