/* 경제지표 캘린더: 이번 주 발표 일정(ForexFactory 무료 JSON)을 날짜별로 보여주고, 한국어 번역과 시장 반응 해설을 붙임.
   직접 입력한 일정도 함께 보이고, 차트에 세로선으로 표시할 수 있음. */
(function () {
  'use strict';
  var J = window.Juno, el = J.el;
  var D = J.store('juno.econ') || {};
  D.ev = D.ev || []; if (D.line == null) D.line = true; D.imp = D.imp || 2; D.cur = D.cur || 'USD';
  var COL = { 1: '#8a94a6', 2: '#f0a020', 3: '#e53935' }, IMPN = { 1: '낮음', 2: '중간', 3: '높음' };
  var auto = [], loadMsg = '', loading = false, listEl, lastLoad = 0;
  var URLS = ['https://nfs.faireconomy.media/ff_calendar_thisweek.json'];
  var PROXY = [function (u) { return 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u); }, function (u) { return 'https://corsproxy.io/?' + encodeURIComponent(u); }];

  // 번역 + 시장 반응 해설 (제목에 들어있는 영어 단어로 찾음)
  var K = [
    [/non-?farm|nfp/i, '비농업 고용지표', '미국에서 한 달 동안 새로 늘어난 일자리 수. 가장 영향이 큰 지표 중 하나입니다.', '일자리가 예상보다 많으면 경기가 강하다는 뜻이라 금리 인하 기대가 줄어 달러 강세, 주식·코인은 단기 하락하기 쉽습니다.', '일자리가 예상보다 적으면 경기 둔화 걱정이 커집니다. 금리 인하 기대로 오르기도 하지만 너무 나쁘면 위험자산이 같이 빠집니다.'],
    [/average hourly earnings/i, '평균 시간당 임금 (전월 대비)', '일하는 사람들의 임금 상승률. 물가 압력을 보여줍니다.', '임금이 예상보다 많이 오르면 물가가 계속 높을 거라는 걱정으로 금리 인하 기대가 줄어 달러 강세, 주식·코인에 부담입니다.', '임금 상승이 예상보다 약하면 물가 부담이 줄어 위험자산에 우호적입니다.'],
    [/unemployment rate/i, '실업률', '일자리를 구하는 사람 중 못 구한 사람의 비율.', '실업률이 예상보다 높으면 경기 둔화 신호입니다. 금리 인하 기대는 커지지만 경기 침체 걱정이 커지면 주식·코인은 흔들릴 수 있습니다.', '실업률이 예상보다 낮으면 고용이 탄탄하다는 뜻이라 금리 인하가 늦어질 수 있고, 달러에는 강세 요인입니다.'],
    [/unemployment claims|jobless claims/i, '신규 실업수당 청구 건수', '매주 발표되는 해고 상황. 숫자가 클수록 일자리가 나빠지는 중입니다.', '청구 건수가 예상보다 많으면 고용 악화 신호로 달러 약세, 금리 인하 기대가 커집니다.', '청구 건수가 예상보다 적으면 고용이 튼튼하다는 뜻이라 달러 강세 요인입니다.'],
    [/employment change/i, '고용 변화 (신규 일자리 수)', '한 달 사이에 늘거나 줄어든 일자리 수.', '예상보다 많으면 해당 통화 강세 요인입니다.', '예상보다 적으면 해당 통화 약세 요인입니다.'],
    [/core cpi|core consumer price/i, '근원 소비자물가지수 (CPI)', '변동이 큰 식품·에너지를 뺀 물가. 연준이 가장 눈여겨보는 물가 지표입니다.', '예상보다 높으면 인플레이션이 안 잡힌다는 뜻이라 금리 인하 기대가 줄어 달러 강세, 주식·코인 하락 요인입니다.', '예상보다 낮으면 물가가 잡힌다는 뜻이라 금리 인하 기대가 커져 주식·코인에 호재입니다.'],
    [/\bcpi\b|consumer price/i, '소비자물가지수 (CPI)', '소비자가 사는 물건·서비스의 가격 변화. 물가의 대표 지표입니다.', '예상보다 높으면 금리 인하가 늦어질 거라는 걱정으로 달러 강세, 주식·코인 하락 요인입니다.', '예상보다 낮으면 금리 인하 기대가 커져 주식·코인에 호재입니다.'],
    [/core ppi/i, '근원 생산자물가지수 (PPI)', '식품·에너지를 뺀, 기업이 받는 가격의 변화. 소비자물가에 앞서 움직입니다.', '예상보다 높으면 앞으로 소비자물가도 오를 수 있어 금리 인하 기대가 줄어듭니다.', '예상보다 낮으면 물가 부담이 줄어 위험자산에 우호적입니다.'],
    [/\bppi\b|producer price/i, '생산자물가지수 (PPI)', '기업이 물건을 팔 때 받는 가격의 변화.', '예상보다 높으면 물가 상승 압력으로 보여 달러 강세, 주식·코인에 부담입니다.', '예상보다 낮으면 물가 부담이 줄어 위험자산에 우호적입니다.'],
    [/core pce/i, '근원 PCE 물가지수', '연준이 공식 목표로 삼는 물가 지표 (식품·에너지 제외).', '예상보다 높으면 금리 인하가 늦어진다는 신호로 달러 강세, 주식·코인 하락 요인입니다.', '예상보다 낮으면 금리 인하 기대가 커져 호재입니다.'],
    [/\bpce\b/i, 'PCE 물가지수', '연준이 중요하게 보는 개인소비 물가 지표.', '예상보다 높으면 금리 인하 지연 걱정으로 위험자산에 부담입니다.', '예상보다 낮으면 금리 인하 기대가 커져 위험자산에 호재입니다.'],
    [/federal funds rate|fomc.*rate|interest rate decision/i, '기준금리 결정', '중앙은행이 정하는 기준금리. 시장 전체에 가장 큰 영향을 줍니다.', '예상보다 금리를 덜 내리거나 올리면(매파적) 달러 강세, 주식·코인 하락 요인입니다.', '예상보다 금리를 더 내리면(비둘기파적) 유동성 기대로 주식·코인 상승 요인입니다.'],
    [/fomc statement/i, 'FOMC 성명서', '연준이 금리 결정과 함께 내놓는 공식 입장문. 표현이 조금만 바뀌어도 시장이 크게 움직입니다.', '물가 경계, 금리 인하 신중 같은 표현이 강해지면(매파적) 위험자산에 부담입니다.', '경기 걱정, 인하 가능성 같은 표현이 나오면(비둘기파적) 위험자산에 호재입니다.'],
    [/fomc.*minutes|meeting minutes/i, 'FOMC 의사록', '지난 연준 회의에서 위원들이 나눈 대화 기록.', '금리 인하에 신중한 의견이 많으면 달러 강세, 주식·코인에 부담입니다.', '인하에 열린 의견이 많으면 위험자산에 우호적입니다.'],
    [/press conference|fed chair|powell|speaks/i, '연준 의장 기자회견 / 연설', '의장의 말 한마디로 금리 전망이 바뀝니다. 발표 중 변동성이 매우 큽니다.', '물가나 금리에 대해 강경하게 말하면 달러 강세, 주식·코인 하락 요인입니다.', '경기·고용 걱정을 말하며 완화적이면 주식·코인 상승 요인입니다.'],
    [/retail sales/i, '소매판매', '소비자가 상점에서 쓴 돈. 미국은 소비가 경제의 큰 부분입니다.', '예상보다 많으면 경기가 좋다는 뜻이라 달러 강세. 금리 인하 기대는 줄 수 있습니다.', '예상보다 적으면 소비 둔화 걱정으로 달러 약세, 주식은 흔들릴 수 있습니다.'],
    [/gdp/i, '국내총생산 (GDP)', '한 나라 경제 전체의 성장률.', '예상보다 높으면 경기가 탄탄하다는 뜻으로 해당 통화 강세 요인입니다.', '예상보다 낮으면 경기 둔화 걱정으로 통화 약세, 위험자산 부담입니다.'],
    [/ism.*services/i, 'ISM 서비스업 PMI', '서비스업 경기 지수. 50보다 크면 확장, 작으면 위축입니다.', '예상보다 높으면 경기 호조로 달러 강세.', '예상보다 낮으면 경기 둔화 걱정으로 달러 약세, 주식 부담.'],
    [/ism.*manufacturing/i, 'ISM 제조업 PMI', '제조업 경기 지수. 50보다 크면 확장, 작으면 위축입니다.', '예상보다 높으면 경기 호조로 달러 강세.', '예상보다 낮으면 경기 둔화 걱정으로 달러 약세, 주식 부담.'],
    [/pmi/i, '구매관리자지수 (PMI)', '기업 담당자 설문으로 만든 경기 지수. 50이 기준선입니다.', '예상보다 높으면 경기 호조로 해당 통화 강세.', '예상보다 낮으면 경기 둔화 걱정으로 해당 통화 약세.'],
    [/consumer sentiment/i, '미시간대 소비자심리지수', '소비자들이 경기를 얼마나 낙관하는지 설문한 지수.', '예상보다 높으면 소비 전망이 밝다는 뜻으로 달러 강세.', '예상보다 낮으면 소비 위축 걱정으로 달러 약세.'],
    [/inflation expectations/i, '미시간대 기대 인플레이션', '소비자들이 앞으로 물가가 오를 거라 보는 정도.', '예상보다 높으면 물가 불안으로 금리 인하 기대가 줄어 위험자산에 부담.', '예상보다 낮으면 물가 걱정이 줄어 위험자산에 우호적.'],
    [/consumer confidence/i, '소비자신뢰지수', '소비자들의 경기 낙관 정도.', '예상보다 높으면 소비 호조 기대로 달러 강세.', '예상보다 낮으면 경기 둔화 걱정으로 달러 약세.'],
    [/jolts/i, 'JOLTS 구인 건수', '기업들이 내놓은 빈 일자리 수.', '예상보다 많으면 고용 시장이 뜨겁다는 뜻이라 금리 인하 기대가 줄어듭니다.', '예상보다 적으면 고용 시장이 식는다는 뜻이라 금리 인하 기대가 커집니다.'],
    [/adp/i, 'ADP 민간 고용', '정부 발표 전에 나오는 민간 고용 추정치. 비농업 고용의 힌트가 됩니다.', '예상보다 많으면 고용 호조로 달러 강세.', '예상보다 적으면 고용 둔화로 달러 약세.'],
    [/durable goods/i, '내구재 주문', '자동차, 기계 같은 오래 쓰는 물건의 주문. 기업 투자 흐름을 보여줍니다.', '예상보다 많으면 경기 호조로 달러 강세.', '예상보다 적으면 투자 위축으로 달러 약세.'],
    [/trade balance/i, '무역수지', '수출에서 수입을 뺀 금액.', '흑자가 예상보다 크면 해당 통화 강세 요인.', '흑자가 예상보다 작거나 적자가 커지면 통화 약세 요인.'],
    [/crude oil inventories/i, '원유 재고', '미국 원유 재고 증감. 유가에 영향을 줍니다.', '재고가 예상보다 많이 늘면 유가 하락 요인.', '재고가 예상보다 많이 줄면 유가 상승 요인.'],
    [/housing|building permits|home sales/i, '주택 지표', '주택 착공·판매 등. 금리에 민감한 부동산 경기를 보여줍니다.', '예상보다 좋으면 경기 호조로 해당 통화 강세.', '예상보다 나쁘면 경기 둔화로 해당 통화 약세.']
  ];
  var CONV = [[/\bm\/m\b/gi, '(전월 대비)'], [/\by\/y\b/gi, '(전년 대비)'], [/\bq\/q\b/gi, '(전분기 대비)'], [/\bprelim\b/gi, '잠정'], [/\bflash\b/gi, '속보치'], [/\bfinal\b/gi, '확정치']];
  function tr(title) {
    for (var i = 0; i < K.length; i++) if (K[i][0].test(title)) { var ex = ''; CONV.forEach(function (c) { if (c[0].test(title)) ex = ' ' + c[1]; c[0].lastIndex = 0; }); return { ko: K[i][1] + (K[i][1].indexOf('(전') < 0 ? ex : ''), what: K[i][2], up: K[i][3], dn: K[i][4] }; }
    return { ko: title, what: '', up: '예상보다 높게 나오면 보통 해당 통화에 강세 요인으로 봅니다. (자동 해설 없는 지표)', dn: '예상보다 낮게 나오면 보통 해당 통화에 약세 요인으로 봅니다.' };
  }
  var CURK = { USD: '미국', EUR: '유로존', GBP: '영국', JPY: '일본', CAD: '캐나다', AUD: '호주', NZD: '뉴질랜드', CHF: '스위스', CNY: '중국' };

  function save() { J.store('juno.econ', D); J.Draw.ver++; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hm(t) { var d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  function dayKey(t) { var d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  function dayLabel(t) { var d = new Date(t); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WD[d.getDay()] + ')'; }
  function left(t) {
    var m = Math.round((t - Date.now()) / 60000), a = Math.abs(m);
    var s = a >= 1440 ? Math.floor(a / 1440) + '일 ' + Math.floor(a % 1440 / 60) + '시간' : a >= 60 ? Math.floor(a / 60) + '시간 ' + (a % 60) + '분' : a + '분';
    return m >= 0 ? s + ' 남음' : s + ' 지남';
  }

  function parse(arr) {
    return arr.filter(function (x) { return x && x.date && x.impact !== 'Holiday'; }).map(function (x) {
      var imp = x.impact === 'High' ? 3 : x.impact === 'Medium' ? 2 : 1, T = tr(x.title || '');
      return { name: T.ko, en: x.title, t: Date.parse(x.date), imp: imp, cur: x.country, fc: x.forecast, pv: x.previous, T: T, auto: true };
    }).filter(function (e) { return !isNaN(e.t); });
  }
  function fetchT(u) {
    var c = typeof AbortController !== 'undefined' ? new AbortController() : null, t = setTimeout(function () { if (c) c.abort(); }, 8000);
    return fetch(u, c ? { signal: c.signal } : {}).then(function (r) { clearTimeout(t); return r; }, function (x) { clearTimeout(t); throw x; });
  }
  function tryUrl(u, i) {
    return fetchT(u).then(function (r) { return r.text(); }).then(function (t) { var j = JSON.parse(t); if (!Array.isArray(j)) throw new Error('x'); return j; });
  }
  function load(force) {
    if (loading || (!force && Date.now() - lastLoad < 30 * 60000 && auto.length)) return; loading = true; loadMsg = '불러오는 중...'; render();
    var base = location.pathname.replace(/[^\/]*$/, '');
    var p = fetchT(base + 'data/calendar.json?' + Date.now()).then(function (r) { return r.json(); }).then(function (j) { if (!j.events || !j.events.length) throw new Error('x'); return j.events; });
    [URLS[0]].concat(PROXY.map(function (px) { return px(URLS[0]); })).forEach(function (u) { p = p.catch(function () { return tryUrl(u); }); });
    p.then(function (j) { auto = parse(j); lastLoad = Date.now(); loadMsg = '업데이트 ' + new Date().toLocaleTimeString('ko-KR'); J.Draw.ver++; })
     .catch(function () { loadMsg = '자동 일정을 불러오지 못했어요. 서버가 자료를 모으는 중일 수 있으니 조금 뒤 새로고침을 눌러보세요. 직접 입력한 일정은 그대로 보입니다.'; })
     .then(function () { loading = false; render(); });
  }
  function all() {
    var manual = D.ev.map(function (e) { return { name: e.name, t: e.t, imp: e.imp, cur: '내 일정', man: e, T: { ko: e.name, what: '', up: '', dn: '' } }; });
    return auto.concat(manual).sort(function (a, b) { return a.t - b.t; });
  }
  function visible() {
    return all().filter(function (e) { return e.man || (e.imp >= D.imp && (D.cur === 'ALL' || e.cur === D.cur)); });
  }

  function render() {
    if (!listEl) return; listEl.innerHTML = '';
    var st = el('div', 'muted'); st.textContent = loadMsg; listEl.appendChild(st);
    var ev = visible();
    if (!ev.length) { listEl.appendChild(el('div', 'muted', loading ? '' : '보여줄 일정이 없습니다. 위 필터를 바꿔보세요.')); return; }
    var lastDay = null, now = Date.now(), todayK = dayKey(now), nextMarked = false;
    ev.forEach(function (e) {
      var dk = dayKey(e.t);
      if (dk !== lastDay) { lastDay = dk; var h = el('div', 'evday'); h.textContent = dayLabel(e.t) + (dk === todayK ? '  · 오늘' : ''); listEl.appendChild(h); }
      var wrap = el('div', 'evw'), r = el('div', 'evr' + (e.t < now ? ' past' : ''));
      var tm = el('span', 'tm'); tm.textContent = hm(e.t); r.appendChild(tm);
      var cu = el('span', 'cu'); cu.textContent = e.cur; r.appendChild(cu);
      var bd = el('span', 'bd i' + e.imp); bd.textContent = IMPN[e.imp]; r.appendChild(bd);
      var nm = el('div', 'nm'); nm.textContent = e.name;
      var sm = el('small'); var bits = [];
      if (e.fc) bits.push('예상 ' + e.fc); if (e.pv) bits.push('이전 ' + e.pv); if (e.t >= now) bits.push(left(e.t));
      sm.textContent = bits.join(' · '); nm.appendChild(sm); r.appendChild(nm);
      if (e.man) { var x = el('button', '', '✕'); x.type = 'button'; x.title = '삭제'; x.onclick = function (ev2) { ev2.stopPropagation(); D.ev = D.ev.filter(function (y) { return y !== e.man; }); save(); render(); }; r.appendChild(x); }
      wrap.appendChild(r);
      if (e.auto) {
        var det = el('div', 'evd'); det.style.display = 'none';
        var add = function (lbl, txt) { if (!txt) return; var p = el('p'); var b = el('b'); b.textContent = lbl; p.appendChild(b); p.appendChild(document.createTextNode(' ' + txt)); det.appendChild(p); };
        if (e.en && e.en !== e.name) add('원문', e.en);
        add('나라', CURK[e.cur] || e.cur);
        add('이 지표는', e.T.what); add('예상보다 높으면', e.T.up); add('예상보다 낮으면', e.T.dn);
        var n = el('p', 'muted'); n.textContent = '※ 일반적인 반응 경향이며 실제 시장은 예상 외로 움직일 수 있습니다. 투자 조언이 아닙니다.'; det.appendChild(n);
        r.style.cursor = 'pointer'; r.onclick = function () { det.style.display = det.style.display === 'none' ? 'block' : 'none'; };
        wrap.appendChild(det);
      }
      listEl.appendChild(wrap);
    });
    var f = el('div', 'muted'); f.textContent = '기기 시간대 기준 · 출처: ForexFactory 무료 일정 (15분마다 자동 갱신)'; listEl.appendChild(f);
  }

  // 차트에 세로선: 같은 시각 일정은 선 하나로 묶고, 위쪽 작은 표시만 보임. 선 근처에 마우스를 올리면 내용이 뜬다.
  function chartEvents() {
    var g = {};
    all().filter(function (e) { return e.man || (e.imp === 3 && (D.cur === 'ALL' || e.cur === D.cur)); }).forEach(function (e) { var k = Math.floor(e.t / 60000); (g[k] = g[k] || []).push(e); });
    return Object.keys(g).map(function (k) { return { t: g[k][0].t, list: g[k] }; });
  }
  function maxImp(l) { return Math.max.apply(null, l.map(function (e) { return e.imp; })); }
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  J.econDraw = function (p, ctx, pl) {
    if (!D.line) return;
    var evs = chartEvents(), hover = null, mx = p.econMouse ? p.econMouse.x : null, best = 9;
    evs.forEach(function (g) {
      var x = p.timeToX(Math.floor(g.t / 1000)); if (x == null || x < 0 || x > pl.w) return; g.x = x;
      var col = COL[maxImp(g.list)] || COL[2], past = g.t < Date.now();
      ctx.save(); ctx.strokeStyle = col; ctx.globalAlpha = past ? 0.3 : 0.55; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(x, 14); ctx.lineTo(x, pl.h); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = past ? 0.6 : 1; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, 8, 5, 0, 7); ctx.fill();   // 위쪽 작은 점
      if (g.list.length > 1) { ctx.fillStyle = '#fff'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(g.list.length, x, 8.5); }
      ctx.restore();
      if (mx != null && Math.abs(mx - x) < best) { best = Math.abs(mx - x); hover = g; }
    });
    if (!hover) return;
    ctx.save(); ctx.font = '12px sans-serif'; ctx.textBaseline = 'middle';
    var dd = new Date(hover.t), lines = [{ t: (dd.getMonth() + 1) + '/' + dd.getDate() + ' ' + pad(dd.getHours()) + ':' + pad(dd.getMinutes()), b: true }];
    hover.list.slice(0, 8).forEach(function (e) { lines.push({ t: e.name + (e.cur && e.cur !== '내 일정' ? ' (' + e.cur + ')' : ''), imp: e.imp }); if (e.fc || e.pv) lines.push({ t: '   ' + (e.fc ? '예상 ' + e.fc : '') + (e.fc && e.pv ? ' · ' : '') + (e.pv ? '이전 ' + e.pv : ''), sub: true }); });
    if (hover.list.length > 8) lines.push({ t: '… 외 ' + (hover.list.length - 8) + '개', sub: true });
    var w = 0; lines.forEach(function (l) { l.w = ctx.measureText(l.t).width + (l.imp ? 14 : 0); w = Math.max(w, l.w); });
    w += 20; var h = lines.length * 18 + 12, x0 = Math.min(Math.max(4, hover.x + 10), pl.w - w - 4), y0 = 22;
    ctx.globalAlpha = 0.96; ctx.fillStyle = css('--panel') || '#1b2230'; rrect(ctx, x0, y0, w, h, 6); ctx.fill();
    ctx.globalAlpha = 1; ctx.strokeStyle = css('--line') || '#444'; ctx.stroke();
    lines.forEach(function (l, i) {
      var y = y0 + 15 + i * 18, x = x0 + 10;
      if (l.imp) { ctx.fillStyle = COL[l.imp]; ctx.beginPath(); ctx.arc(x + 4, y, 4, 0, 7); ctx.fill(); x += 14; }
      ctx.fillStyle = l.sub ? (css('--muted') || '#888') : (css('--fg') || '#fff'); ctx.font = (l.b ? 'bold ' : '') + '12px sans-serif'; ctx.fillText(l.t, x, y);
    });
    ctx.restore();
  };
  function css(n) { return J.css ? J.css(n) : ''; }
  // 마우스가 어느 차트 위에 있는지 기록 → 선 근처에서 설명 말풍선
  document.addEventListener('pointermove', function (e) {
    if (!D.line) return;
    J.panels().forEach(function (p) {
      var r = p.wrap.getBoundingClientRect(), inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      var prev = p.econMouse, nx = inside ? { x: e.clientX - r.left, y: e.clientY - r.top } : null;
      if (!prev && !nx) return;
      if (prev && nx && Math.abs(prev.x - nx.x) < 2) return;
      p.econMouse = nx; J.Draw.ver++;
    });
  }, true);

  function seg(label, opts, get, set) {
    var w = el('div', 'frm'); w.appendChild(document.createTextNode(label));
    opts.forEach(function (o) {
      var b = el('button', 'sbtn' + (get() === o[0] ? ' pri' : ''), o[1]); b.type = 'button';
      b.onclick = function () { set(o[0]); save(); mountTop(); render(); }; w.appendChild(b);
    });
    return w;
  }
  var topEl;
  function mountTop() {
    topEl.innerHTML = '';
    topEl.appendChild(seg('중요도', [[3, '높음만'], [2, '중간 이상'], [1, '전체']], function () { return D.imp; }, function (v) { D.imp = v; }));
    topEl.appendChild(seg('나라', [['USD', '미국'], ['ALL', '전체']], function () { return D.cur; }, function (v) { D.cur = v; }));
    var row = el('div', 'frm'), rb = el('button', 'sbtn', '새로고침'); rb.type = 'button'; rb.onclick = function () { load(true); }; row.appendChild(rb);
    var lb = el('label'), cb = el('input'); cb.type = 'checkbox'; cb.checked = D.line;
    cb.onchange = function () { D.line = cb.checked; save(); }; lb.appendChild(cb); lb.appendChild(document.createTextNode('차트에 세로선 (선에 마우스를 올리면 내용 표시)'));
    row.appendChild(lb); topEl.appendChild(row);
    var det = el('details'), sm = el('summary', '', '내 일정 직접 추가'); det.appendChild(sm);
    var nm = el('input', 'sinp'); nm.placeholder = '이름 (예: 파월 연설)';
    var dt = el('input', 'sinp'); dt.type = 'datetime-local';
    var im = el('select', 'ssel'); [['3', '중요도 높음'], ['2', '보통'], ['1', '낮음']].forEach(function (a) { var o = el('option', '', a[1]); o.value = a[0]; im.appendChild(o); });
    var add = el('button', 'sbtn pri', '추가'); add.type = 'button';
    add.onclick = function () {
      var t = Date.parse(dt.value); if (!nm.value.trim() || isNaN(t)) { alert('이름과 날짜·시간을 넣어주세요.'); return; }
      D.ev.push({ name: nm.value.trim(), t: t, imp: +im.value }); nm.value = ''; save(); render();
    };
    [nm, dt, im, add].forEach(function (x) { det.appendChild(x); }); topEl.appendChild(det);
  }
  J.side.register('econ', { label: '일정', title: '경제지표 캘린더', icon: 'cal', order: 63,
    mount: function (c) {
      topEl = el('div', 'sec'); mountTop();
      var sc = el('div', 'dscroll'); listEl = el('div', 'nwl'); sc.appendChild(listEl); c.appendChild(topEl); c.appendChild(sc); render(); load();
    }, onShow: function () { render(); load(); } });
  setTimeout(function () { load(); }, 2500);   // 차트 세로선을 위해 탭을 열기 전에도 한 번 불러옴
})();
