/* 와치: 전체 종목 시세 목록 (바이비트 USDT 선물, 지수·ETF·미국 주식 선물 포함) */
(function () {
  'use strict';
  var J = window.Juno, $ = J.$, el = J.el, fmt = J.fmt;

  // ---------- 한글 이름 · 분류 ----------
  var NAMES = {
    BTC: '비트코인', ETH: '이더리움', XRP: '리플', SOL: '솔라나', BNB: '바이낸스코인', DOGE: '도지코인', ADA: '에이다', TRX: '트론',
    AVAX: '아발란체', LINK: '체인링크', DOT: '폴카닷', MATIC: '폴리곤', POL: '폴리곤', SHIB: '시바이누', LTC: '라이트코인',
    BCH: '비트코인캐시', UNI: '유니스왑', ATOM: '코스모스', XLM: '스텔라루멘', ETC: '이더리움클래식', NEAR: '니어프로토콜',
    APT: '앱토스', FIL: '파일코인', ARB: '아비트럼', OP: '옵티미즘', SUI: '수이', INJ: '인젝티브', TIA: '셀레스티아', SEI: '세이',
    IMX: '이뮤터블엑스', HBAR: '헤데라', ICP: '인터넷컴퓨터', AAVE: '에이브', MKR: '메이커', ALGO: '알고랜드', EOS: '이오스',
    XTZ: '테조스', SAND: '샌드박스', MANA: '디센트럴랜드', AXS: '엑시인피니티', GALA: '갈라', APE: '에이프코인', CHZ: '칠리즈',
    FLOW: '플로우', THETA: '쎄타토큰', VET: '비체인', EGLD: '멀티버스엑스', KAVA: '카바', ZEC: '지캐시', XMR: '모네로', DASH: '대시',
    ENJ: '엔진코인', CRV: '커브', COMP: '컴파운드', SNX: '신세틱스', LDO: '리도다오', SUSHI: '스시스왑', '1INCH': '1인치',
    DYDX: '디와이디엑스', GMX: '지엠엑스', PENDLE: '펜들', JUP: '주피터', RUNE: '토르체인', CAKE: '팬케이크스왑', ENA: '에테나',
    ETHFI: '이더파이', HYPE: '하이퍼리퀴드', PEPE: '페페', WIF: '도그위프햇', BONK: '봉크', FLOKI: '플로키', MEME: '밈코인',
    TURBO: '터보', POPCAT: '팝캣', MEW: '캣인어독스월드', BOME: '북오브밈', NEIRO: '네이로', PNUT: '피넛', GOAT: '고트',
    MOODENG: '무뎅', TRUMP: '트럼프', FARTCOIN: '파트코인', PENGU: '펭귄', FET: '페치', RENDER: '렌더', RNDR: '렌더', TAO: '비트텐서',
    WLD: '월드코인', AKT: '아카시', ARKM: '아캄', VIRTUAL: '버추얼', GRASS: '그라스', IO: '아이오넷', PYTH: '피스네트워크',
    BAND: '밴드프로토콜', API3: '에이피아이3', BLUR: '블러', ILV: '일루비움', PIXEL: '픽셀', PORTAL: '포탈', BEAM: '빔',
    STRK: '스타크넷', ZK: '지케이싱크', MANTA: '맨타', BLAST: '블라스트', METIS: '메티스', STX: '스택스', TON: '토카마크네트워크',
    KAS: '카스파', ONDO: '온도파이낸스', POLYX: '폴리매쉬', AR: '알위브', OKB: '오케이비', CRO: '크로노스',
    JTO: '지토', W: '웜홀', ORDI: '오디널스', SATS: '샛츠', 'RAY': '레이디움', ZRO: '레이어제로', EIGEN: '아이겐레이어',
    NOT: '노트코인', DOGS: '도지스', CATI: '카티', HMSTR: '햄스터컴벳', ZEN: '호라이젠', QTUM: '퀀텀', ZIL: '질리카',
    ONT: '온톨로지', ICX: '아이콘', IOTA: '아이오타', NEO: '네오', WAVES: '웨이브', KSM: '쿠사마', CELO: '셀로', MINA: '미나',
    ROSE: '오아시스', LRC: '루프링', ANKR: '앵커', GRT: '더그래프', STORJ: '스토리지', BAT: '베이직어텐션토큰', ZRX: '제로엑스',
    SXP: '솔라', CELR: '셀러', SKL: '스케일', AUDIO: '오디우스', MASK: '마스크네트워크', LPT: '라이브피어', ENS: '이더리움네임서비스',
    SSV: '에스에스브이', RPL: '로켓풀', CVX: '컨벡스', FXS: '프랙스셰어', YFI: '연파이낸스', BAL: '밸런서', GNO: '노시스',
    QQQ: '나스닥100 ETF', SOXX: '반도체 ETF', SPY: 'S&P500 ETF', SOXL: '반도체 3배 ETF', TSLA: '테슬라', NVDA: '엔비디아',
    AAPL: '애플', MSFT: '마이크로소프트', AMZN: '아마존', GOOGL: '구글', META: '메타', NFLX: '넷플릭스', COIN: '코인베이스',
    MSTR: '마이크로스트래티지', ORCL: '오라클', CRCL: '서클', AMD: 'AMD', INTC: '인텔', PLTR: '팔란티어', HOOD: '로빈후드',
    EWY: '한국 ETF', EWJ: '일본 ETF', NAS100: '나스닥100', SPX500: 'S&P500', US30: '다우존스', XAU: '금', XAG: '은'
  };
  var TAGS = {
    BTC: '레이어1', ETH: '레이어1', SOL: '레이어1', BNB: '레이어1', ADA: '레이어1', AVAX: '레이어1', DOT: '레이어1', NEAR: '레이어1',
    ATOM: '레이어1', APT: '레이어1', SUI: '레이어1', SEI: '레이어1', TON: '레이어1', TRX: '레이어1', ICP: '레이어1', ALGO: '레이어1',
    XTZ: '레이어1', EOS: '레이어1', FTM: '레이어1', S: '레이어1', INJ: '레이어1', KAS: '레이어1', HBAR: '레이어1', XLM: '레이어1',
    XRP: '레이어1', LTC: '레이어1', BCH: '레이어1', ETC: '레이어1', HYPE: '레이어1', EGLD: '레이어1', FLOW: '레이어1', VET: '레이어1',
    KAVA: '레이어1', MINA: '레이어1', CELO: '레이어1', NEO: '레이어1', IOTA: '레이어1', KSM: '레이어1', ROSE: '레이어1', TIA: '레이어1',
    ARB: '레이어2', OP: '레이어2', MATIC: '레이어2', POL: '레이어2', STRK: '레이어2', IMX: '레이어2', ZK: '레이어2', MANTA: '레이어2',
    BLAST: '레이어2', METIS: '레이어2', STX: '레이어2', TAIKO: '레이어2', MNT: '레이어2',
    DOGE: '밈', SHIB: '밈', PEPE: '밈', WIF: '밈', BONK: '밈', FLOKI: '밈', MEME: '밈', TURBO: '밈', POPCAT: '밈', MEW: '밈',
    BOME: '밈', NEIRO: '밈', PNUT: '밈', GOAT: '밈', MOODENG: '밈', TRUMP: '밈', FARTCOIN: '밈', PENGU: '밈', DOGS: '밈', NOT: '밈', CATI: '밈',
    FET: 'AI', RENDER: 'AI', RNDR: 'AI', TAO: 'AI', AGIX: 'AI', OCEAN: 'AI', WLD: 'AI', AKT: 'AI', ARKM: 'AI', VIRTUAL: 'AI', GRASS: 'AI', IO: 'AI',
    UNI: '디파이', AAVE: '디파이', MKR: '디파이', CRV: '디파이', COMP: '디파이', SNX: '디파이', LDO: '디파이', SUSHI: '디파이', '1INCH': '디파이',
    DYDX: '디파이', GMX: '디파이', PENDLE: '디파이', JUP: '디파이', RUNE: '디파이', CAKE: '디파이', ENA: '디파이', ETHFI: '디파이', CVX: '디파이', YFI: '디파이',
    ZEC: '프라이버시', XMR: '프라이버시', DASH: '프라이버시', ZEN: '프라이버시',
    LINK: '오라클', PYTH: '오라클', BAND: '오라클', API3: '오라클',
    AXS: '게임', SAND: '게임', MANA: '게임', GALA: '게임', ENJ: '게임', APE: '게임', ILV: '게임', BLUR: 'NFT', PIXEL: '게임', PORTAL: '게임', BEAM: '게임',
    ONDO: 'RWA', POLYX: 'RWA', OKB: '거래소', CRO: '거래소', FIL: '스토리지', AR: '스토리지', STORJ: '스토리지', GRT: '인덱싱'
  };
  var INDEX = {}; ('QQQ SPY IWM DIA VOO VTI SOXX SOXL SOXS SMH TQQQ SQQQ TLT GLD SLV USO EWJ EWY EWZ EEM FXI KWEB ARKK XLK XLF XLE XLV XBI IBIT ETHA GBTC ' +
    'NAS100 NASDAQ NDX SPX SP500 SPX500 US500 US30 US100 DJI JP225 HK50 GER40 UK100 XAU XAG').split(' ').forEach(function (b) { INDEX[b] = 1; });
  var STOCK = {}; ('AAPL MSFT NVDA AMZN GOOGL GOOG META TSLA AVGO ORCL NFLX AMD INTC QCOM TSM BABA PDD NIO XPEV COIN MSTR HOOD PLTR CRCL SNOW SHOP UBER ABNB ' +
    'DIS PYPL JPM BAC WMT COST NKE SBUX XOM CVX PFE JNJ MRNA UNH LLY ADBE CRM SMCI DELL IBM CSCO TXN AMAT LRCX ASML RBLX RDDT SNAP PINS ROKU SPOT ' +
    'CRWD PANW DDOG MDB SOFI AFRM UPST RIOT MARA CLSK CORZ IREN HUT BTBT GME AMC CVNA LCID RIVN SPACEX SPCX MU').split(' ').forEach(function (b) { STOCK[b] = 1; });

  function baseOf(s) { return s.replace(/^@/, '').replace(/USDT$/, ''); }
  var REAL = {}, REALN = {}, REALR = {};      // 실제 미국 지수·ETF(@코드): 야후 정규장 봉 파일(data/idx)에서 만든 시세, 15분 안팎 지연
  function isReal(s) { return s.charAt(0) === '@'; }
  function M(s) { return T.map[s] || REAL[s]; }
  function coreBase(b) { return b.replace(/^(1000000|100000|10000|1000)/, ''); }
  function cls(s) { if (isReal(s)) return 'index'; var b = baseOf(s); return INDEX[b] ? 'index' : STOCK[b] ? 'stock' : 'crypto'; }
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function chosung(t) {
    var o = '';
    for (var i = 0; i < t.length; i++) { var c = t.charCodeAt(i); o += (c >= 0xAC00 && c <= 0xD7A3) ? CHO[Math.floor((c - 0xAC00) / 588)] : t[i]; }
    return o;
  }

  // 업비트 한글 이름 (받아지면 내장 목록을 보강, 안 되면 내장 목록만 사용)
  (function loadNames() {
    var c = J.store('juno.names');
    if (c && c.map) { Object.keys(c.map).forEach(function (k) { if (!NAMES[k]) NAMES[k] = c.map[k]; }); }
    if (c && Date.now() - c.t < 86400000) return;
    try {
      fetch('https://api.upbit.com/v1/market/all').then(function (r) { return r.json(); }).then(function (arr) {
        var map = {};
        arr.forEach(function (m) { if (m.market && m.market.indexOf('KRW-') === 0) map[m.market.slice(4)] = m.korean_name; });
        Object.keys(map).forEach(function (k) { if (!NAMES[k]) NAMES[k] = map[k]; });
        J.store('juno.names', { t: Date.now(), map: map }); srch = {};
      }).catch(function () {});
    } catch (e) {}
  })();

  // ---------- 설정 저장 ----------
  var W = J.store('juno.watch') || {};
  W.tab = W.tab === 'stock' ? 'stock' : 'crypto';
  W.sort = W.sort || 'pct'; W.dir = W.dir || -1;
  W.collapsed = W.collapsed || {}; W.tags = W.tags || {};
  if (!Array.isArray(W.pins)) W.pins = ['BTCUSDT', 'ETHUSDT'];
  if (!Array.isArray(W.favs)) W.favs = [];
  W.q = '';
  function saveW() { var c = {}; Object.keys(W).forEach(function (k) { if (k !== 'q') c[k] = W[k]; }); J.store('juno.watch', c); J.emit('lists'); }
  J.lists = function () { return W.pins.concat(W.favs.filter(function (s) { return W.pins.indexOf(s) < 0; })); };

  function meta(s) {
    var b = baseOf(s), cb = coreBase(b), c = cls(s);
    var tag = W.tags[b] != null ? W.tags[b] : (TAGS[cb] || (c === 'stock' ? '주식' : c === 'index' ? '지수' : ''));
    if (isReal(s)) return { base: REALR[s] && REALN[b] ? REALN[b] : b, name: REALN[b] || NAMES[cb] || '', tag: '실제', cls: c };
    return { base: b, name: NAMES[cb] || '', tag: tag, cls: c };
  }

  // ---------- 시세 저장소 (전체 종목은 한 번의 요청으로 받는다) ----------
  var T = { map: {}, ver: 0, needs: {}, timer: null, ls: [], wsub: {} };
  T.on = function (f) { T.ls.push(f); };
  T.refresh = function () {
    return J.Api.get(J.REST + '/tickers?category=linear').then(function (j) {
      if (j.retCode !== 0) throw new Error(j.retMsg || 'x');
      var names = [];
      j.result.list.forEach(function (t) {
        if (!/USDT$/.test(t.symbol) || t.symbol.indexOf('-') >= 0) return;
        var o = T.map[t.symbol] || (T.map[t.symbol] = {});
        o.last = +t.lastPrice; o.pct = +t.price24hPcnt * 100; o.turn = +t.turnover24h; o.high = +t.highPrice24h; o.low = +t.lowPrice24h;
        names.push(t.symbol);
      });
      J.mergeSymbols(names);
      T.ver++; T.ls.forEach(function (f) { f(); });
    }).catch(function () {});
  };
  T.apply = function (sym, d) {      // 실시간(웹소켓) 일부 갱신
    var o = T.map[sym] || (T.map[sym] = {});
    if (d.lastPrice != null) o.last = +d.lastPrice;
    if (d.price24hPcnt != null) o.pct = +d.price24hPcnt * 100;
    if (d.turnover24h != null) o.turn = +d.turnover24h;
    T.ver++; T.ls.forEach(function (f) { f(sym); });
  };
  T.watch = function (sym) {         // 이 종목을 웹소켓으로 계속 받는다
    if (T.wsub[sym]) return;
    T.wsub[sym] = J.Feed.sub('tickers.' + sym, function (m) { T.apply(sym, m.data); });
  };
  function pollOn() { return Object.keys(T.needs).some(function (k) { return T.needs[k]; }) && !document.hidden; }
  function tick() { if (pollOn()) T.refresh(); }
  T.need = function (key, f) {
    T.needs[key] = f;
    if (f) { T.refresh(); if (!T.timer) T.timer = setInterval(tick, 5000); }
    else if (!pollOn() && T.timer) { clearInterval(T.timer); T.timer = null; }
  };
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && Object.keys(T.needs).some(function (k) { return T.needs[k]; })) { T.refresh(); if (!T.timer) T.timer = setInterval(tick, 5000); }
  });
  T.refresh();   // 처음 한 번은 항상 받아서 종목 목록을 채운다

  function fmtPrice(s, p) {
    if (p == null || !isFinite(p)) return '--';
    var info = J.INFO[s], d = info && info.prec != null ? info.prec : (p >= 1000 ? 1 : p >= 100 ? 2 : p >= 1 ? 3 : p >= 0.1 ? 4 : p >= 0.01 ? 5 : 7);
    return fmt(p, d);
  }
  function fmtTurn(v) {
    if (v == null || !isFinite(v)) return '--';
    return v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(2) + 'K' : v.toFixed(0);
  }
  J.T = T; J.meta = meta; J.fmtPrice = fmtPrice; J.fmtTurn = fmtTurn; J.baseOf = baseOf;

  // ---------- 검색 ----------
  var srch = {};
  function matches(s, q) {
    if (!q) return true;
    var x = srch[s];
    if (!x) {
      var m = meta(s); x = srch[s] = { low: (s + ' ' + m.base + ' ' + m.name + ' ' + m.tag).toLowerCase(), cho: chosung(m.name) };
    }
    q = q.toLowerCase();
    return /^[ㄱ-ㅎ]+$/.test(q) ? x.cho.indexOf(q) >= 0 : x.low.indexOf(q) >= 0;
  }

  // ---------- 화면 ----------
  var H = 36, rows = [], els = {}, shown = false;
  var SORTS = { sym: '종목', last: '현재가', pct: '변동%', turn: '거래대금' };

  function cmp(a, b) {
    var ma = M(a), mb = M(b), k = W.sort, va, vb;
    if (k === 'sym') return W.dir * (a < b ? -1 : a > b ? 1 : 0);
    va = ma[k]; vb = mb[k];
    va = isFinite(va) ? va : -Infinity; vb = isFinite(vb) ? vb : -Infinity;
    return W.dir * (va - vb);   // dir=-1: 큰 값이 위
  }
  function sorted(list) { return list.slice().sort(function (a, b) { var r = cmp(a, b); return r === 0 ? (a < b ? -1 : 1) : r; }); }

  function build() {
    var all = Object.keys(T.map).concat(Object.keys(REAL)), tab = W.tab, q = W.q.trim();
    var inTab = all.filter(function (s) { return (cls(s) === 'crypto') === (tab === 'crypto') && matches(s, q); });
    var set = {}; inTab.forEach(function (s) { set[s] = 1; });
    var used = {}, groups = [];
    var pinned = W.pins.filter(function (s) { return set[s]; }); pinned.forEach(function (s) { used[s] = 1; });
    var fav = sorted(W.favs.filter(function (s) { return set[s] && !used[s]; })); fav.forEach(function (s) { used[s] = 1; });
    var rest = sorted(inTab.filter(function (s) { return !used[s]; }));
    groups.push({ k: 'pin', label: '고정', sub: '조건·정렬과 상관없이 늘 위', items: pinned });
    groups.push({ k: 'fav', label: '즐겨찾기', items: fav });
    if (tab === 'stock') {
      groups.push({ k: 'real', label: '실제 미국 지수·ETF', sub: '정규장 · 약 15분 지연', items: rest.filter(function (s) { return isReal(s) && !REALR[s]; }) });
      groups.push({ k: 'realkr', label: '실제 국내 지수·주식', sub: '정규장 · 약 20분 지연', items: rest.filter(function (s) { return isReal(s) && REALR[s]; }) });
      groups.push({ k: 'idx', label: '지수·ETF (선물)', items: rest.filter(function (s) { return !isReal(s) && cls(s) === 'index'; }) });
      groups.push({ k: 'stk', label: '주식', items: rest.filter(function (s) { return !isReal(s) && cls(s) !== 'index'; }) });
    } else groups.push({ k: 'rest', label: '나머지', items: rest });
    rows = [];
    groups.forEach(function (g) {
      if (!g.items.length) return;
      var col = !!W.collapsed[g.k];
      rows.push({ h: 1, k: g.k, label: g.label, sub: g.sub, n: g.items.length, col: col });
      if (!col) g.items.forEach(function (s) { rows.push({ s: s }); });
    });
    var total = inTab.length;
    els.foot.textContent = total + '개 종목 · ' + SORTS[W.sort] + (W.sort === 'sym' ? (W.dir < 0 ? ' 역순' : ' 순') : (W.dir < 0 ? ' 높은 순' : ' 낮은 순'));
    els.empty.style.display = total ? 'none' : 'block';
    els.empty.textContent = Object.keys(T.map).length + Object.keys(REAL).length === 0 ? '시세를 불러오는 중입니다…'
      : (q ? '검색 결과가 없습니다.' : tab === 'stock' ? '바이비트에서 주식·지수 선물을 찾지 못했습니다. (아직 불러오지 못했거나 이 지역에서 보이지 않을 수 있습니다)' : '종목이 없습니다.');
  }

  var hue = function (b) { var h = 0; for (var i = 0; i < b.length; i++) h = (h * 31 + b.charCodeAt(i)) % 360; return h; };
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var PIN = '<svg viewBox="0 0 24 24"><path d="M9 3h6l-1 6 3 3v2H7v-2l3-3zM12 14v7"/></svg>';
  var ICON_OK = {};   // 코인 이름 -> 아이콘이 있으면 true, 없으면 false (없는 아이콘은 다시 요청하지 않는다)

  // 줄 요소는 한 번 만들고 계속 재사용한다. 값이 바뀐 칸의 글자만 바꾸므로 아이콘이 깜빡이지 않는다.
  function mkRow() {
    var e = el('div', 'wr');
    e.innerHTML = '<button class="wst" data-a="star" title="즐겨찾기"></button><span class="wi"></span>' +
      '<span class="wn"><b></b><i class="wt" data-a="tag" title="눌러서 분류 이름 바꾸기"></i></span>' +
      '<span class="wp"></span><span class="wc"></span><span class="wv"></span>' +
      '<button class="wpin" data-a="pin" title="맨 위에 고정">' + PIN + '</button>';
    var k = e.children;
    e._r = { st: k[0], ic: k[1], b: k[2].children[0], tag: k[2].children[1], p: k[3], c: k[4], v: k[5], pin: k[6] };
    e._v = {};
    return e;
  }
  function setT(e, key, node, val) { if (e._v[key] !== val) { e._v[key] = val; node.textContent = val; } }
  function setIcon(e, mt) {
    var ic = e._r.ic, cb = coreBase(mt.base);
    ic.style.background = 'hsl(' + hue(mt.base) + ',45%,42%)'; ic.textContent = mt.base.charAt(0);
    if (mt.cls !== 'crypto' || ICON_OK[cb] === false) return;
    var img = new Image(); img.alt = ''; img.style.opacity = ICON_OK[cb] ? 1 : 0;
    img.onload = function () { ICON_OK[cb] = true; img.style.opacity = 1; };
    img.onerror = function () { ICON_OK[cb] = false; img.remove(); };
    img.src = 'https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@0.18.1/32/color/' + cb.toLowerCase() + '.png';
    ic.appendChild(img);
  }
  function fillRow(e, s) {
    var m = M(s) || {}, mt = meta(s), a = J.active(), r = e._r, v = e._v;
    e.dataset.s = s;
    var cur = !!(a && a.cfg.s === s); if (v.cur !== cur) { v.cur = cur; e.classList.toggle('cur', cur); }
    var star = W.favs.indexOf(s) >= 0; if (v.star !== star) { v.star = star; r.st.classList.toggle('on', star); r.st.textContent = star ? '★' : '☆'; }
    var pin = W.pins.indexOf(s) >= 0; if (v.pin !== pin) { v.pin = pin; r.pin.classList.toggle('on', pin); }
    if (v.base !== mt.base) { v.base = mt.base; r.b.textContent = mt.base; e.title = mt.name || mt.base; setIcon(e, mt); }
    setT(e, 'tag', r.tag, mt.tag);
    setT(e, 'p', r.p, fmtPrice(s, m.last));
    var pct = m.pct, ptxt = isFinite(pct) ? (pct >= 0 ? '+' : '') + pct.toFixed(2) + '%' : '--';
    setT(e, 'c', r.c, ptxt);
    var cc = 'wc ' + (pct >= 0 ? 'up' : 'down'); if (v.cc !== cc) { v.cc = cc; r.c.className = cc; }
    setT(e, 'v', r.v, fmtTurn(m.turn));
  }
  var pool = {};
  var raf = 0;
  function paint() {
    var v = els.view, st = v.scrollTop, vh = v.clientHeight;
    var first = Math.max(0, Math.floor(st / H) - 3), last = Math.min(rows.length, Math.ceil((st + vh) / H) + 3);
    els.space.style.height = rows.length * H + 'px';
    els.layer.style.transform = 'translateY(' + first * H + 'px)';
    var np = {}, list = [];
    rows.slice(first, last).forEach(function (r) {
      var key = r.h ? 'h' + r.k : 's' + r.s, e = pool[key];
      if (r.h) {
        if (!e) { e = el('div', 'wh'); e.dataset.k = r.k; }
        var h = '<i>' + (r.col ? '▸' : '▾') + '</i>' + r.label + ' <small>' + r.n + (r.sub ? ' · ' + r.sub : '') + '</small>';
        if (e._h !== h) { e._h = h; e.innerHTML = h; }
      } else { if (!e) e = mkRow(); fillRow(e, r.s); }
      np[key] = e; list.push(e);
    });
    pool = np;
    var ref = els.layer.firstChild;
    list.forEach(function (e) { if (e === ref) ref = ref.nextSibling; else els.layer.insertBefore(e, ref); });
    while (ref) { var nx = ref.nextSibling; els.layer.removeChild(ref); ref = nx; }
  }
  function refresh() { if (!shown) return; build(); paint(); }

  // ---------- 분류 이름 바꾸기 ----------
  var pop = el('div'); pop.id = 'tagpop';
  var pin_ = el('input', 'sinp'), pok = el('button', 'sbtn pri', '저장'), pdef = el('button', 'sbtn', '기본값'), ptarget = null;
  pin_.type = 'text'; pin_.placeholder = '분류 이름'; pok.type = 'button'; pdef.type = 'button';
  pop.appendChild(pin_); pop.appendChild(pok); pop.appendChild(pdef); document.body.appendChild(pop);
  function popClose() { pop.style.display = 'none'; ptarget = null; }
  function popSave(reset) {
    if (!ptarget) return;
    if (reset) delete W.tags[ptarget]; else W.tags[ptarget] = pin_.value.trim();
    saveW(); srch = {}; popClose(); refresh();
  }
  pok.onclick = function () { popSave(false); }; pdef.onclick = function () { popSave(true); };
  pin_.onkeydown = function (e) { if (e.key === 'Enter') popSave(false); if (e.key === 'Escape') popClose(); };
  document.addEventListener('pointerdown', function (e) { if (!pop.contains(e.target) && !(e.target.getAttribute && e.target.getAttribute('data-a') === 'tag')) popClose(); });

  function toggle(arr, s) { var i = arr.indexOf(s); if (i >= 0) arr.splice(i, 1); else arr.push(s); }

  function loadReal() {
    var get = function (u) { return fetch(u + '?t=' + Math.floor(Date.now() / 300000)).then(function (r) { if (!r.ok) throw 0; return r.json(); }); };
    get('data/idx/index.json').then(function (ix) {
      return Promise.all((ix.syms || []).map(function (x) {
        REALN[x.c] = x.n; if (x.r) REALR['@' + x.c] = x.r; if (x.p != null) J.INFO['@' + x.c] = { prec: x.p };
        return Promise.all([get('data/idx/' + x.c + '_D.json'), get('data/idx/' + x.c + '_15.json').catch(function () { return null; })]).then(function (r) {
          var d = r[0].bars, m = r[1] && r[1].bars, lb = (m && m.length ? m : d)[(m && m.length ? m : d).length - 1];
          if (!lb) return;
          var day = Math.floor(lb[0] / 86400) * 86400, prev = null, i;
          for (i = d.length - 1; i >= 0; i--) if (d[i][0] < day) { prev = d[i][4]; break; }
          var vol = 0; if (m) m.forEach(function (b) { if (b[0] >= day) vol += b[5] * b[4]; });
          REAL['@' + x.c] = { last: lb[4], pct: prev ? (lb[4] / prev - 1) * 100 : NaN, turn: vol || (d[d.length - 1][5] * d[d.length - 1][4]) };
        }).catch(function () {});
      }));
    }).then(function () { srch = {}; if (shown) refresh(); }).catch(function () {});
  }
  loadReal(); setInterval(function () { if (shown && !document.hidden) loadReal(); }, 300000);

  function mount(c) {
    var tabs = el('div', 'wtabs');
    [['crypto', '가상화폐'], ['stock', '주식·지수']].forEach(function (t) {
      var b = el('button', W.tab === t[0] ? 'on' : '', t[1]); b.type = 'button';
      b.onclick = function () { W.tab = t[0]; saveW(); Array.prototype.forEach.call(tabs.children, function (x) { x.classList.toggle('on', x === b); }); els.view.scrollTop = 0; refresh(); };
      tabs.appendChild(b);
    });
    var sw = el('div', 'wsearch'), inp = el('input', 'sinp'); inp.type = 'search'; inp.placeholder = '종목 찾기 · 이름·초성 (예: ㅂㅌ)';
    inp.oninput = function () { W.q = inp.value; els.view.scrollTop = 0; refresh(); };
    sw.appendChild(inp);
    var cols = el('div', 'wcols');
    [['', ''], ['', ''], ['sym', '종목'], ['last', '현재가'], ['pct', '변동%'], ['turn', '거래대금'], ['', '']].forEach(function (cdef) {
      var sp = el('span', cdef[0] === W.sort ? 'on' : '', cdef[1] + (cdef[0] === W.sort ? (W.dir < 0 ? ' ▾' : ' ▴') : ''));
      if (cdef[0]) {
        sp.dataset.k = cdef[0];
        sp.onclick = function () {
          if (W.sort === cdef[0]) W.dir = -W.dir; else { W.sort = cdef[0]; W.dir = cdef[0] === 'sym' ? 1 : -1; }
          saveW();
          Array.prototype.forEach.call(cols.children, function (x) {
            if (!x.dataset.k) return;
            x.className = x.dataset.k === W.sort ? 'on' : '';
            x.textContent = SORTS[x.dataset.k] + (x.dataset.k === W.sort ? (W.dir < 0 ? ' ▾' : ' ▴') : '');
          });
          refresh();
        };
      }
      cols.appendChild(sp);
    });
    // 열 제목 글자를 SORTS 이름으로 맞춘다 (현재가/변동%/거래대금)
    var view = el('div', 'wview'), space = el('div', 'wspace'), layer = el('div', 'wlayer'), empty = el('div', 'wempty');
    space.appendChild(layer); view.appendChild(space); view.appendChild(empty);
    var foot = el('div', 'wfoot');
    c.appendChild(tabs); c.appendChild(sw); c.appendChild(cols); c.appendChild(view); c.appendChild(foot);
    els = { view: view, space: space, layer: layer, foot: foot, empty: empty };
    view.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(function () { raf = 0; paint(); }); });
    new ResizeObserver(function () { if (shown) paint(); }).observe(view);
    layer.addEventListener('click', function (e) {
      var h = e.target.closest('.wh');
      if (h) { var k = h.dataset.k; W.collapsed[k] = !W.collapsed[k]; saveW(); refresh(); return; }
      var row = e.target.closest('.wr'); if (!row) return;
      var s = row.dataset.s, act = e.target.closest('[data-a]');
      if (act) {
        var a = act.dataset.a;
        if (a === 'star') { toggle(W.favs, s); saveW(); refresh(); }
        else if (a === 'pin') { toggle(W.pins, s); saveW(); refresh(); }
        else if (a === 'tag') {
          e.stopPropagation(); ptarget = baseOf(s); pin_.value = meta(s).tag;
          var r = act.getBoundingClientRect(); pop.style.display = 'flex';
          pop.style.left = Math.max(4, Math.min(r.left, window.innerWidth - 270)) + 'px'; pop.style.top = (r.bottom + 4) + 'px'; pin_.focus(); pin_.select();
        }
        return;
      }
      J.openSymbol(s);
    });
  }

  var defaulted = false;
  T.on(function () {
    if (!defaulted && Object.keys(T.map).length > 10) {      // 처음 한 번: QQQ, SOXX 선물을 즐겨찾기에 넣어 둔다
      defaulted = true;
      if (!W.init) {
        W.init = true;
        ['QQQUSDT', 'SOXXUSDT'].forEach(function (s) { if (T.map[s] && W.favs.indexOf(s) < 0) W.favs.push(s); });
        saveW();
      }
    }
    if (shown) { build(); paint(); }
  });
  J.on('chartchange', function () { if (shown) paint(); });

  J.side.register('watch', {
    label: '와치', title: '와치', icon: 'list', order: 10, mount: mount,
    onShow: function () { shown = true; T.need('watch', true); refresh(); },
    onHide: function () { shown = false; T.need('watch', false); }
  });
})();
