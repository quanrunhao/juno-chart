# 구름대 역산(11번째, 일회성): 반응 속도가 시장 상태(효율 비율)에 따라 바뀌는 평균을 4시간 선(보라)·1시간 선(하늘)에 맞춰본다.
import json, time, urllib.request, datetime, numpy as np
from numba import njit
UTC = datetime.timezone.utc
def ts(y, m, d, h=0): return int(datetime.datetime(y, m, d, h, tzinfo=UTC).timestamp())
def iso(t): return datetime.datetime.fromtimestamp(t, UTC).strftime('%Y-%m-%dT%H:%M:%SZ')
def get(url):
    for i in range(5):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'juno-fit'}), timeout=25))
        except Exception: time.sleep(1.5)
    return []
def candles(gran, t0, t1):
    out = {}; end = t1
    while end > t0:
        start = max(t0, end - gran * 299)
        for r in get('https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=%d&start=%s&end=%s' % (gran, iso(start), iso(end))): out[r[0]] = r
        end = start - gran; time.sleep(0.1)
    return [out[k] for k in sorted(out)]
T1 = ts(2026, 12, 8, 8)
TAG = {
 'M': {1: (60865.6, 59503.3), 2: (60963.7, 59572.3), 3: (61076.8, 59591.7), 4: (61134.6, 59670.5), 6: (61134.2, 59627.8), 7: (61181.9, 59667.1), 8: (61260.4, 59717.0), 9: (61328.7, 59719.2), 10: (61357.7, 59777.2), 11: (61510.8, 59911.7), 12: (61740.8, 60065.1), 13: (61989.7, 60258.1), 14: (62311.4, 60495.8), 15: (62604.8, 60799.2), 16: (63027.2, 61238.4), 17: (63405.3, 61672.1), 18: (64362.0, 62489.8)},
 'C': {1: (54961.4, 54270.8), 2: (55124.8, 54424.4), 3: (55142.2, 54355.6), 4: (None, 54561.3), 5: (55234.7, 54493.2), 6: (55076.5, 54301.5), 7: (None, 54267.9), 8: (55097.4, 54282.0), 9: (None, 54184.5), 10: (54816.1, 54042.1), 11: (54852.0, 54049.7), 12: (55037.1, 54171.2), 13: (55255.6, 54311.9), 14: (55618.3, 54560.0), 15: (55900.5, 54816.9), 16: (56556.5, 55508.0), 17: (57022.0, 56062.1), 18: (58563.7, 57348.7)},
}
base = candles(3600, ts(2020, 1, 1), T1 + 3600)
t1 = np.array([r[0] for r in base]); h1 = np.array([r[2] for r in base]); l1 = np.array([r[1] for r in base]); c1 = np.array([r[4] for r in base])
agg = {}
for r in base:
    k = r[0] - r[0] % 14400; a = agg.get(k)
    if a is None: agg[k] = [k, r[1], r[2], r[3], r[4]]
    else: a[1] = min(a[1], r[1]); a[2] = max(a[2], r[2]); a[4] = r[4]
tk = sorted(agg); t4 = np.array(tk); h4 = np.array([agg[t][2] for t in tk]); l4 = np.array([agg[t][1] for t in tk]); c4 = np.array([agg[t][4] for t in tk])
SER = {'M': (t4, h4, l4, c4, 14400), 'C': (t1, h1, l1, c1, 3600)}
@njit(cache=True)
def er_arr(x, n):
    out = np.zeros(len(x)); cs = np.zeros(len(x))
    for i in range(1, len(x)): cs[i] = cs[i - 1] + abs(x[i] - x[i - 1])
    for i in range(n, len(x)):
        d = cs[i] - cs[i - n]
        out[i] = abs(x[i] - x[i - n]) / d if d > 0 else 0.0
    return out
@njit(cache=True)
def adapt(x, er, amin, amax, p):
    out = np.empty(len(x)); y = x[0]
    for i in range(len(x)):
        a = amin + (amax - amin) * er[i] ** p
        y += a * (x[i] - y); out[i] = y
    return out
@njit(cache=True)
def kama_a(x, er, fast, slow):
    out = np.empty(len(x)); y = x[0]; f = 2.0 / (fast + 1); s = 2.0 / (slow + 1)
    for i in range(len(x)):
        sc = (er[i] * (f - s) + s) ** 2
        y += sc * (x[i] - y); out[i] = y
    return out
def score(col, mh, ml, shift):
    t, h, l, c, g = SER[col]; errs = []
    for k, (up, lo) in TAG[col].items():
        tc = T1 - 14400 * (k - 1 + shift); j = int(np.searchsorted(t, tc - g, side='right') - 1)
        if j < 100 or t[j] != tc - g: return None
        if up: errs.append(abs(mh[j] - up) / up)
        if lo: errs.append(abs(ml[j] - lo) / lo)
    return float(np.mean(errs)), errs
res = {}
NS = (2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 20, 25, 30, 40, 50, 60, 80, 120)
FAST = (2, 3, 4, 6, 8, 12, 16, 24, 32)
SLOW = (30, 60, 100, 150, 200, 300, 400, 600, 800, 1200)
for col in ('M', 'C'):
    t, h, l, c, g = SER[col]; rows = []
    for ersrc in ('own', 'close'):
        for n in NS:
            erh = er_arr(h, n) if ersrc == 'own' else er_arr(c, n)
            erl = er_arr(l, n) if ersrc == 'own' else er_arr(c, n)
            for fast in FAST:
                for slow in SLOW:
                    if fast >= slow: continue
                    mh = kama_a(h, erh, fast, slow); ml = kama_a(l, erl, fast, slow)
                    for shift in (-1, 0, 1):
                        r = score(col, mh, ml, shift)
                        if r: rows.append((r[0], 'KAMA', (ersrc, n, fast, slow), shift, r[1]))
                    for pw in (0.5, 1.0, 3.0):
                        amin = 2.0 / (slow + 1); amax = 2.0 / (fast + 1)
                        mh2 = adapt(h, erh, amin, amax, pw); ml2 = adapt(l, erl, amin, amax, pw)
                        for shift in (-1, 0, 1):
                            r = score(col, mh2, ml2, shift)
                            if r: rows.append((r[0], 'ERP', (ersrc, n, fast, slow, pw), shift, r[1]))
    rows.sort(key=lambda r: r[0]); out = []; seen = {}
    for r in rows:
        if seen.get(r[1], 0) >= 5: continue
        seen[r[1]] = seen.get(r[1], 0) + 1
        out.append(dict(err=round(r[0] * 100, 4), kind=r[1], p=r[2], shift=r[3], resid=[round(e * 100, 2) for e in r[4]]))
    res[col] = out
    json.dump(res, open('data/fit_cloud11.json', 'w'), ensure_ascii=False, indent=1)
