/* 인사이트 > 도미넌스: 트레이딩뷰 무료 차트로 코인 시총 점유율(USDT.D 등)을 본다 */
(function () {
  'use strict';
  var J = window.Juno, el = J.el, box, wrap, cur = J.store('juno.domsym') || 'USDT.D';
  var SYMS = [['USDT.D', 'USDT 도미넌스', '스테이블코인(USDT)이 코인 전체 시가총액에서 차지하는 비율. 오르면 코인에서 현금(달러)으로 피신하는 분위기, 내리면 다시 코인을 사는 분위기로 흔히 해석합니다.'],
    ['BTC.D', '비트코인 도미넌스', '비트코인이 전체 코인 시가총액에서 차지하는 비율. 오르면 자금이 비트코인으로 쏠리고, 내리면 알트코인으로 퍼진다고 흔히 해석합니다.'],
    ['ETH.D', '이더리움 도미넌스', '이더리움이 전체 코인 시가총액에서 차지하는 비율입니다.']];
  var IV = [['60', '1시간'], ['240', '4시간'], ['D', '일'], ['W', '주']], iv = J.store('juno.domiv') || 'D';
  function dark() { return document.documentElement.getAttribute('data-theme') === 'dark' || (document.documentElement.getAttribute('data-theme') !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches); }
  var shownDark = null;
  function render() {
    if (!box) return; box.innerHTML = ''; shownDark = dark();
    var h = el('div', 'inshead'), t = el('h2'); t.textContent = '도미넌스'; h.appendChild(t); h.appendChild(el('span', 'sp'));
    var s1 = el('div', 'seg2'); SYMS.forEach(function (x) { var b = el('button', x[0] === cur ? 'on' : '', x[0]); b.type = 'button'; b.onclick = function () { cur = x[0]; J.store('juno.domsym', cur); render(); }; s1.appendChild(b); }); h.appendChild(s1);
    var s2 = el('div', 'seg2'); s2.style.marginLeft = '8px'; IV.forEach(function (x) { var b = el('button', x[0] === iv ? 'on' : '', x[1]); b.type = 'button'; b.onclick = function () { iv = x[0]; J.store('juno.domiv', iv); render(); }; s2.appendChild(b); }); h.appendChild(s2);
    box.appendChild(h);
    var S = SYMS.filter(function (x) { return x[0] === cur; })[0];
    var m = el('div', 'imood'); m.textContent = S[1] + ': ' + S[2]; box.appendChild(m);
    var fr = document.createElement('iframe'); fr.className = 'domfr';
    fr.src = 'https://s.tradingview.com/widgetembed/?symbol=' + encodeURIComponent('CRYPTOCAP:' + cur) + '&interval=' + iv + '&theme=' + (dark() ? 'dark' : 'light') + '&style=1&locale=kr&timezone=Asia%2FSeoul&hide_side_toolbar=0&allow_symbol_change=0&withdateranges=1&saveimage=0';
    fr.setAttribute('allowfullscreen', ''); box.appendChild(fr);
    var f = el('div', 'muted'); f.textContent = '차트는 트레이딩뷰 무료 위젯입니다. 도미넌스는 해석을 돕는 참고 자료이며 매수·매도 신호가 아닙니다.'; box.appendChild(f);
  }
  J.insight.register('dominance', { label: '도미넌스', order: 30, mount: function (c) { box = el('div', 'inswrap'); c.appendChild(box); render(); }, onShow: function () { if (shownDark !== dark()) render(); } });
})();
