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
    Object.keys(J.Draw.map).forEach(function (s) { J.Draw.map[s].forEach(function (d) { if (d.an && (d.an.on || (d.sr && d.sr.on)) && d.pts && d.pts.length && ['hline', 'trend', 'ray'].indexOf(d.type) >= 0) out.push({ s: s, d: d }); }); });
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
          var late = nowS - (t + sec) > sec * 1.5, cntN = an.cnt;
          var txt = '⚡ 이변 발생: ' + J.baseOf(item.s) + ' ' + J.tfInfo(an.tf)[0] + '봉 종가가 ' + name(d) + '을(를) ' + (side > 0 ? '위로' : '아래로') + ' 이탈한 채 ' + an.cnt + '개 연속 마감 (선 ' + J.fmtPrice(item.s, line) + ', 종가 ' + J.fmtPrice(item.s, w.c[i]) + ')' + (late ? ' — 페이지를 닫아 둔 동안 발생' : '');
          an.last = { t: t + sec, dir: side }; an.base = side; an.cnt = 0;
          if (J.alertPush) J.alertPush(txt, '⚡ 이변', J.baseOf(item.s) + ' ' + J.tfInfo(an.tf)[0] + '봉 이변 발생, ' + name(d) + (side > 0 ? ' 위로' : ' 아래로') + ' 이탈 ' + cntN + '개 연속 마감' + (J.pctSay ? J.pctSay(w.c[i], line) : ''), { sym: item.s, tf: an.tf, did: d.id });
        }
      } else an.cnt = 0;
    }
    if (changed) persist();
  }
  // S/R: 선에 닿았다가 같은 쪽으로 마감하면 지지/저항, 선을 n개 연속 마감으로 뚫은 뒤 되돌아와 거부당하면 S/R flip
  function processSR(w, item) {
    var d = item.d, sr = d.sr, an = d.an || {}; if (!sr || !sr.on) return;
    var sec = w.sec, need = an.n || 2, changed = false, nowS = Date.now() / 1000, sym = item.s;
    function say(t) { return J.baseOf(sym) + ' ' + t; }
    function push(title, what, sayTxt, c, line, late) {
      if (late || !J.alertPush) return;
      J.alertPush(title + ': ' + J.baseOf(sym) + ' ' + J.tfInfo(an.tf)[0] + '봉 · ' + name(d) + ' — ' + what + ' (선 ' + J.fmtPrice(sym, line) + ', 종가 ' + J.fmtPrice(sym, c) + ')', title,
        say(sayTxt) + (J.pctSay ? J.pctSay(c, line) : ''), { sym: sym, tf: an.tf, did: d.id });
    }
    for (var i = 0; i < w.t.length; i++) {
      var t = w.t[i]; if (t + sec > nowS) break;
      if (sr.proc != null && t <= sr.proc) continue;
      var line = lineAt(d, t + sec), c = w.c[i], h = w.h[i], l = w.l[i], side = c > line ? 1 : -1, late = nowS - (t + sec) > sec * 1.5;
      if (sr.since && t + sec <= sr.since) { sr.base = side; sr.proc = t; sr.cnt = 0; changed = true; continue; }
      sr.proc = t; changed = true;
      if (sr.base == null) { sr.base = side; continue; }
      if (side !== sr.base) { sr.cnt = (sr.cnt || 0) + 1; if (sr.cnt >= need) { sr.base = side; sr.cnt = 0; sr.fl = side; sr.pt = false; } continue; }
      sr.cnt = 0;
      var tUp = l <= line, tDn = h >= line;
      if (sr.fl) {
        if (sr.fl === 1 && tUp) { push('\uD83D\uDD04 S/R flip', '저항이 지지로 바뀜 (뚫은 뒤 되돌아와 위에서 받침)', '저항이 지지로 바뀌었어요', c, line, late); sr.fl = null; sr.pt = true; }
        else if (sr.fl === -1 && tDn) { push('\uD83D\uDD04 S/R flip', '지지가 저항으로 바뀜 (뚫은 뒤 되돌아와 아래서 막힘)', '지지가 저항으로 바뀌었어요', c, line, late); sr.fl = null; sr.pt = true; }
        else sr.pt = false;
        continue;
      }
      if (side === 1 && tUp) { if (!sr.pt) push('\uD83D\uDEE1 지지', '선에 닿은 뒤 위로 마감 = 지지', '지지 확인', c, line, late); sr.pt = true; }
      else if (side === -1 && tDn) { if (!sr.pt) push('\uD83E\uDDF1 저항', '선에 닿은 뒤 아래로 마감 = 저항', '저항 확인', c, line, late); sr.pt = true; }
      else sr.pt = false;
    }
    if (changed) persist();
  }
  function evalAll(w) { watchList().forEach(function (it) { if (it.s === w.sym && it.d.an.tf === w.tf) { if (it.d.an.on) process(w, it); processSR(w, it); } }); }
  function load(w) {
    J.Api.get(J.REST + '/kline?category=linear&symbol=' + w.sym + '&interval=' + w.tf + '&limit=1000').then(function (j) {
      if (j.retCode !== 0 || W[key(w.sym, w.tf)] !== w) return;
      var rows = j.result.list.slice().reverse(); w.t = rows.map(function (x) { return Math.floor(+x[0] / 1000); }); w.c = rows.map(function (x) { return +x[4]; }); w.h = rows.map(function (x) { return +x[2]; }); w.l = rows.map(function (x) { return +x[3]; });
      w.ready = true; evalAll(w);
      w.un = J.Feed.sub('kline.' + w.tf + '.' + w.sym, function (m) {
        m.data.forEach(function (k) {
          var t = Math.floor(k.start / 1000), n = w.t.length - 1;
          if (t === w.t[n]) { w.c[n] = +k.close; w.h[n] = +k.high; w.l[n] = +k.low; } else if (t > w.t[n]) { w.t.push(t); w.c.push(+k.close); w.h.push(+k.high); w.l.push(+k.low); if (w.t.length > 1100) { w.t.shift(); w.c.shift(); w.h.shift(); w.l.shift(); } } else return;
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
