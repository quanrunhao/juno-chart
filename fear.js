/* 인사이트 > 공포지수: VIX와 버핏지수를 5단계로 나눠 지금 상태와 뜻을 보여준다. 자료는 data/fear.json (GitHub Actions) */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, data = null, box, msg = '';
  // 단계: [상한, 이름, 색, 뜻]
  var VIX = [
    [15, '매우 안정', '#2ea66b', '시장이 느긋합니다. 너무 조용할 때는 낙관이 지나쳐 작은 충격에도 흔들릴 수 있어 방심은 금물입니다.'],
    [20, '안정', '#7bbf4a', '평소 수준입니다. 큰 걱정 없이 추세를 따라 움직이는 구간입니다.'],
    [25, '경계', '#e0b030', '불안이 조금씩 커지는 구간입니다. 가격 출렁임이 늘어날 수 있습니다.'],
    [35, '불안', '#ee8a3a', '투자자들이 뚜렷하게 겁을 먹은 상태입니다. 급락과 급반등이 번갈아 나오기 쉽습니다.'],
    [1e9, '공포', '#e5484d', '시장이 패닉에 가깝습니다. 역사적으로 큰 하락 중에 나타났고, 바닥 근처에서 나오기도 했지만 맞히기는 어렵습니다.']
  ];
  var BUF = [
    [90, '저평가', '#2ea66b', '경제 규모에 비해 주식이 싼 편입니다. 장기 투자자에게 유리했던 구간입니다.'],
    [120, '적정', '#7bbf4a', '경제 규모와 주식 가치가 대체로 균형 잡힌 구간입니다.'],
    [150, '다소 고평가', '#e0b030', '주식이 경제 규모보다 비싸지고 있습니다. 앞으로의 기대 수익이 낮아질 수 있습니다.'],
    [190, '고평가', '#ee8a3a', '꽤 비싼 구간입니다. 악재에 약하고 조정이 깊어질 수 있습니다.'],
    [1e9, '매우 고평가', '#e5484d', '역사적으로 매우 높은 수준입니다. 곧 떨어진다는 뜻은 아니지만 오래 이어지기 어려운 수준이라는 경고입니다.']
  ];
  var CFG = [
    [25, '극단적 공포', '#e5484d', '투자자들이 크게 겁먹은 상태입니다. 투매가 나오기 쉽고, 역사적으로 바닥 근처에서 나온 적도 많지만 더 내려갈 수도 있습니다.'],
    [45, '공포', '#ee8a3a', '분위기가 위축돼 있습니다. 사려는 사람이 적고 작은 악재에도 흔들리기 쉽습니다.'],
    [56, '중립', '#e0b030', '공포도 탐욕도 크지 않은 균형 구간입니다.'],
    [76, '탐욕', '#7bbf4a', '낙관이 커지고 있습니다. 상승이 이어지기도 하지만 과열로 넘어가는지 지켜볼 구간입니다.'],
    [101, '극단적 탐욕', '#2ea66b', '모두가 들떠 있는 과열 구간입니다. 급락 직전에 나오는 경우도 있어 추격 매수는 조심해야 합니다.']
  ];
  function lvl(T, v) { for (var i = 0; i < T.length; i++) if (v < T[i][0]) return i; return T.length - 1; }
  function spark(arr, color) {
    var w = 300, h = 60, mn = Math.min.apply(null, arr), mx = Math.max.apply(null, arr), r = mx - mn || 1;
    var pts = arr.map(function (v, i) { return (i * w / (arr.length - 1)).toFixed(1) + ',' + (h - 3 - (v - mn) / r * (h - 6)).toFixed(1); }).join(' ');
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" width="100%" height="60"><polyline points="' + pts + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
  }
  function block(title, sub, T, cur, valTxt, chgTxt, chgCls, bounds, facts, spk, note) {
    var i = lvl(T, cur), L = T[i], b = el('section', 'fsec');
    var h = el('div', 'fhead'); h.innerHTML = '<h3></h3><small></small>'; h.children[0].textContent = title; h.children[1].textContent = sub; b.appendChild(h);
    var top = el('div', 'ftop');
    var big = el('div', 'fbig'); big.innerHTML = '<b></b><span></span><em></em>'; big.children[0].textContent = valTxt; big.children[1].textContent = L[1]; big.children[1].style.background = L[2]; big.children[2].textContent = chgTxt; big.children[2].className = chgCls; top.appendChild(big);
    var sp = el('div', 'fspk'); sp.innerHTML = spark(spk, L[2]); top.appendChild(sp); b.appendChild(top);
    // 5단계 막대
    var bar = el('div', 'fbar');
    T.forEach(function (t, k) { var s = el('div', 'fstep' + (k === i ? ' on' : '')); s.style.background = t[2]; var n = el('span'); n.textContent = t[1]; s.appendChild(n); bar.appendChild(s); });
    b.appendChild(bar);
    var rng = el('div', 'frange'); bounds.forEach(function (x) { var s = el('span'); s.textContent = x; rng.appendChild(s); }); b.appendChild(rng);
    var m = el('div', 'fmean'); m.style.borderColor = L[2]; m.innerHTML = '<b></b><p></p>'; m.children[0].textContent = '지금은 「' + L[1] + '」 단계'; m.children[1].textContent = L[3]; b.appendChild(m);
    var f = el('div', 'ffacts'); facts.forEach(function (x) { var d = el('div'); d.innerHTML = '<small></small><b></b>'; d.children[0].textContent = x[0]; d.children[1].textContent = x[1]; f.appendChild(d); }); b.appendChild(f);
    var nt = el('div', 'muted'); nt.textContent = note; b.appendChild(nt);
    return b;
  }

  // ---- UVXY 실시간 보조칸 (OKX 공개 시세: 로그인·키 필요 없음) ----
  var OKX = 'https://www.okx.com', live = { id: null, ws: null, last: null, open: null, state: '찾는 중...', timer: null, tries: 0 };
  function liveDraw() {
    var d = box && box.querySelector('.flive'); if (!d) return;
    var p = live.last, ch = p != null && live.open ? (p / live.open - 1) * 100 : null;
    d.innerHTML = '<small></small><b></b><em></em><i></i>';
    d.children[0].textContent = 'UVXY (VIX 1.5배 ETF · OKX 실시간)';
    d.children[1].textContent = p != null ? '$' + p.toFixed(2) : '-';
    d.children[2].textContent = ch != null ? (ch >= 0 ? '▲ ' : '▼ ') + Math.abs(ch).toFixed(2) + '% (24시간)' : '';
    d.children[2].className = ch == null ? '' : ch >= 0 ? 'dn' : 'up';
    d.children[3].textContent = p != null ? '공포가 커지면 오르고 작아지면 내려요. VIX 숫자 자체는 아니며 시간이 갈수록 가격이 깎이는 상품이라 변화 방향만 참고하세요.' : live.state;
  }
  function liveStop() { if (live.ws) { try { live.ws.onclose = null; live.ws.close(); } catch (e) {} live.ws = null; } if (live.timer) { clearInterval(live.timer); live.timer = null; } }
  function liveFind() {
    return fetch(OKX + '/api/v5/public/instruments?instType=SPOT').then(function (r) { return r.json(); }).then(function (j) {
      var m = (j.data || []).filter(function (x) { return /UVXY/i.test(x.instId); });
      m.sort(function (a, b) { return (/USDT$/.test(b.instId) ? 1 : 0) - (/USDT$/.test(a.instId) ? 1 : 0); });
      return m.length ? m[0].instId : null;
    });
  }
  function liveTick(t) { var p = parseFloat(t.last), o = parseFloat(t.open24h); if (p > 0) { live.last = p; if (o > 0) live.open = o; liveDraw(); } }
  function liveConnect() {
    var ws = live.ws = new WebSocket('wss://ws.okx.com:8443/ws/v5/public');
    ws.onopen = function () { try { if (ws.readyState === 1) ws.send(JSON.stringify({ op: 'subscribe', args: [{ channel: 'tickers', instId: live.id }] })); } catch (x) {} };
    ws.onmessage = function (e) { try { var m = JSON.parse(e.data); if (m.data && m.data[0] && m.arg && m.arg.channel === 'tickers') liveTick(m.data[0]); } catch (x) {} };
    ws.onclose = function () { if (live.ws === ws) live.ws = null; if (box && box.offsetParent) setTimeout(liveStart, 3000); };
  }
  function liveStart() {
    if (live.ws || !box || !box.offsetParent) return;
    var go = function () {
      fetch(OKX + '/api/v5/market/ticker?instId=' + encodeURIComponent(live.id)).then(function (r) { return r.json(); }).then(function (j) { if (j.data && j.data[0]) liveTick(j.data[0]); }).catch(function () {});
      liveConnect();
      if (!live.timer) live.timer = setInterval(function () { if (!box || !box.offsetParent) liveStop(); }, 4000);
    };
    if (live.id) return go();
    liveFind().then(function (id) { if (!id) { live.state = 'OKX에서 UVXY 종목을 찾지 못했어요.'; liveDraw(); return; } live.id = id; go(); })
      .catch(function () { live.state = 'OKX에 연결하지 못했어요. (브라우저·네트워크가 막았을 수 있어요)'; liveDraw(); });
  }
  function render() {
    if (!box) return; box.innerHTML = '';
    var h = el('div', 'inshead'), t = el('h2'); t.textContent = '공포지수'; h.appendChild(t); box.appendChild(h);
    if (!data) { box.appendChild(el('div', 'muted', msg || '불러오는 중...')); return; }
    var v = data.vix, bf = data.buffett;
    if (v) {
      var d = v.last - v.prev;
      box.appendChild(block('VIX 변동성 지수', '시장이 앞으로 한 달 동안 얼마나 흔들릴지에 대한 투자자들의 불안 정도', VIX, v.last, v.last.toFixed(2), (d >= 0 ? '▲ ' : '▼ ') + Math.abs(d).toFixed(2) + ' (전일 대비)', d >= 0 ? 'dn' : 'up',
        ['~15', '15~20', '20~25', '25~35', '35~'],
        [['1년 평균', v.avg1y.toFixed(1)], ['1년 최고', v.hi1y.toFixed(1)], ['1년 최저', v.lo1y.toFixed(1)], ['5년 중 위치', '상위 ' + Math.max(1, 100 - v.pct5y).toFixed(0) + '%']], v.spark,
        'VIX는 숫자가 높을수록 불안이 크다는 뜻입니다. 최근 60거래일 흐름 · 단계 기준은 일반적으로 쓰는 참고선이며 매수·매도 신호가 아닙니다.'));
      box.appendChild(el('div', 'flive'));
    }
    if (bf) {
      var d2 = bf.last - bf.prev;
      box.appendChild(block('버핏지수', '미국 주식 전체 시가총액 ÷ 미국 GDP (주식이 경제 규모에 비해 얼마나 비싼지)', BUF, bf.last, bf.last.toFixed(0) + '%', (d2 >= 0 ? '▲ ' : '▼ ') + Math.abs(d2).toFixed(1) + '%p (전일 대비)', d2 >= 0 ? 'up' : 'dn',
        ['~90%', '90~120%', '120~150%', '150~190%', '190%~'],
        [['시가총액(추정)', (bf.cap / 1000).toFixed(1) + '조 달러'], ['GDP(' + bf.gdpdate.slice(0, 4) + '년 기준)', (bf.gdp / 1000).toFixed(1) + '조 달러'], ['5년 중 위치', '상위 ' + Math.max(1, 100 - bf.pct5y).toFixed(0) + '%']], bf.spark,
        '시가총액은 윌셔5000 지수로 추정했고 GDP는 가장 최근 연도 값이라 실제보다 비율이 높게 나올 수 있고 정확한 비율과는 차이가 있을 수 있습니다. 단계 기준은 참고선이며, 버핏지수는 몇 년 단위로 천천히 움직이므로 단기 매매 신호로 쓰기 어렵습니다.'));
    }
    var c = data.cfg;
    if (c) {
      var d3 = c.last - c.prev;
      box.appendChild(block('코인 공포·탐욕 지수', '비트코인 시장의 심리를 0(극단적 공포)~100(극단적 탐욕)으로 나타낸 지수 (alternative.me)', CFG, c.last, String(c.last), (d3 >= 0 ? '▲ ' : '▼ ') + Math.abs(d3) + ' (전일 대비)', d3 >= 0 ? 'up' : 'dn',
        ['0~24', '25~44', '45~55', '56~75', '76~100'],
        [['1주 전', String(c.w1)], ['1개월 전', String(c.m1)], ['90일 평균', c.avg90.toFixed(0)], ['90일 최고 / 최저', c.hi90 + ' / ' + c.lo90]], c.spark,
        '변동성·거래량·SNS·비트코인 점유율 등을 합쳐 하루 한 번 계산하는 지수입니다. 최근 60일 흐름 · 참고용이며 매수·매도 신호가 아닙니다.'));
    }
    var f = el('div', 'muted'); f.textContent = '자료 갱신 ' + new Date(data.updated).toLocaleString('ko-KR') + ' · 지연된 자료입니다.'; box.appendChild(f);
    liveDraw(); liveStart();
  }
  function load() {
    var base = location.pathname.replace(/[^\/]*$/, '');
    fetch(base + 'data/fear.json?' + Date.now()).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.vix && !j.buffett && !j.cfg) throw new Error('x'); data = j; msg = ''; render();
    }).catch(function () { msg = '공포지수 자료가 아직 없습니다. 서버가 자료를 모으는 중일 수 있어요. (최대 1시간 정도 걸려요)'; render(); });
  }
  J.insight.register('fear', { label: '공포지수', order: 20, mount: function (c) { box = el('div', 'inswrap'); c.appendChild(box); render(); load(); }, onShow: function () { liveStart(); if (!data || Date.now() - data.updated > 10 * 60000) load(); } });
})();
