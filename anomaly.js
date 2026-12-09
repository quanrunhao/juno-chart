/* 이변 감시: 선(추세선·연장선·수평선) 하나를 기준으로, 정해 둔 분봉에서 선을 이탈한 채 n개 연속 봉이 마감하면 "이변"으로 알린다.
   설정은 선 설정창(settings.js)의 "이변 감시" 칸. 페이지가 열려 있는 동안 계산하고, 닫혀 있던 동안의 봉은 다시 열 때 이어서 확인한다. */
(function () {
  'use strict';
  var J = window.Juno, W = {};   // W[key] = { sym, tf, sec, t:[], c:[], ready, un }
  function key(s, tf) { return s + '|' + tf; }
  function lineAt(d, t) {      // 선이 시각 t(초)에서 갖는 가격 (추세선·연장선은 양쪽으로 쭉 이어진 직선으로 본다)
    var a = d.pts[0], b = d.pts[1];
    if (d.type === 'hline' || !b || b.t === a.t) return a.p;
    return a.p + (b.p - a.p) * (t - a.t) / (b.t - a.t);
  }
  function persist() { try { localStorage.setItem('juno.draw', JSON.stringify(J.Draw.map)); } catch (e) {} }
  function name(d) { return d.txt ? '"' + d.txt + '" ' + ({ hline: '수평선', trend: '추세선', ray: '연장선' }[d.type] || '선') : ({ hline: '수평선', trend: '추세선', ray: '연장선' }[d.type] || '선'); }
  function watchList() {
    var out = [];
    Object.keys(J.Draw.map).forEach(function (s) { J.Draw.map[s].forEach(function (d) { if (d.an && d.an.on && d.pts && d.pts.length && ['hline', 'trend', 'ray'].indexOf(d.type) >= 0) out.push({ s: s, d: d }); }); });
    return out;
  }
  // 새로 닫힌 봉들을 순서대로 확인한다
  function process(w, item, onlyLast) {
    var d = item.d, an = d.an, sec = w.sec, changed = false, nowS = Date.now() / 1000;
    for (var i = 0; i < w.t.length; i++) {
      var t = w.t[i]; if (t + sec > nowS) break;                      // 아직 안 닫힌 봉
      if (an.proc != null && t <= an.proc) continue;
      if (an.since && t + sec <= an.since) { an.base = w.c[i] > lineAt(d, t + sec) ? 1 : -1; an.proc = t; an.cnt = 0; changed = true; continue; }   // 켜기 전 봉: 기준 위치만 기억
      var line = lineAt(d, t + sec), side = w.c[i] > line ? 1 : -1;
      if (an.base == null) { an.base = side; an.proc = t; an.cnt = 0; changed = true; continue; }
      an.proc = t; changed = true;
      if (side !== an.base) {
        an.cnt = (an.cnt || 0) + 1;
        if (an.cnt >= (an.n || 2)) {
          var late = nowS - (t + sec) > sec * 1.5;
          var txt = '⚡ 이변 발생: ' + J.baseOf(item.s) + ' ' + J.tfInfo(an.tf)[0] + '봉 종가가 ' + name(d) + '을(를) ' + (side > 0 ? '위로' : '아래로') + ' 이탈한 채 ' + an.cnt + '개 연속 마감 (선 ' + J.fmtPrice(item.s, line) + ', 종가 ' + J.fmtPrice(item.s, w.c[i]) + ')' + (late ? ' — 페이지를 닫아 둔 동안 발생' : '');
          an.last = { t: t + sec, dir: side }; an.base = side; an.cnt = 0;
          if (J.alertPush) J.alertPush(txt, '⚡ 이변', J.baseOf(item.s) + ' ' + J.tfInfo(an.tf)[0] + '봉 이변 발생, ' + name(d) + (side > 0 ? ' 위로' : ' 아래로') + ' 이탈 ' + an.cnt + '개 연속 마감' + (J.pctSay ? J.pctSay(w.c[i], line) : ''), { sym: item.s, tf: an.tf, did: d.id });
        }
      } else an.cnt = 0;
    }
    if (changed) persist();
  }
  function evalAll(w) { watchList().forEach(function (it) { if (it.s === w.sym && it.d.an.tf === w.tf) process(w, it); }); }
  function load(w) {
    J.Api.get(J.REST + '/kline?category=linear&symbol=' + w.sym + '&interval=' + w.tf + '&limit=1000').then(function (j) {
      if (j.retCode !== 0 || W[key(w.sym, w.tf)] !== w) return;
      var rows = j.result.list.slice().reverse(); w.t = rows.map(function (x) { return Math.floor(+x[0] / 1000); }); w.c = rows.map(function (x) { return +x[4]; });
      w.ready = true; evalAll(w);
      w.un = J.Feed.sub('kline.' + w.tf + '.' + w.sym, function (m) {
        m.data.forEach(function (k) {
          var t = Math.floor(k.start / 1000), n = w.t.length - 1;
          if (t === w.t[n]) w.c[n] = +k.close; else if (t > w.t[n]) { w.t.push(t); w.c.push(+k.close); if (w.t.length > 1100) { w.t.shift(); w.c.shift(); } } else return;
          if (k.confirm) evalAll(w);
        });
      });
    }).catch(function () { setTimeout(function () { if (W[key(w.sym, w.tf)] === w) load(w); }, 15000); });
  }
  function sync() {
    var need = {}; watchList().forEach(function (it) { need[key(it.s, it.d.an.tf || '15')] = it; });
    Object.keys(need).forEach(function (k) {
      if (!W[k]) { var it = need[k]; W[k] = { sym: it.s, tf: it.d.an.tf || '15', sec: J.tfInfo(it.d.an.tf || '15')[2], t: [], c: [], ready: false }; load(W[k]); }
      else if (W[k].ready) evalAll(W[k]);      // 방금 켠 선은 이미 받아 둔 봉으로 기준 위치를 잡는다
    });
    Object.keys(W).forEach(function (k) { if (!need[k]) { if (W[k].un) W[k].un(); delete W[k]; } });
  }
  var lastVer = -1;
  setInterval(function () { if (J.Draw.ver !== lastVer) { lastVer = J.Draw.ver; sync(); } }, 1500);
  setTimeout(sync, 2500);
})();
