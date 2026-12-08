# 구름대 역산(8번째, 일회성): 4시간봉 연속 18개의 오른쪽 끝 태그 값으로 이동평균 종류·길이를 맞춘다.
import json, time, urllib.request, datetime, numpy as np
from numba import njit
UTC = datetime.timezone.utc
def ts(y, m, d, h=0, mi=0): return int(datetime.datetime(y, m, d, h, mi, tzinfo=UTC).timestamp())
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
        end = start - gran; time.sleep(0.12)
    return [out[k] for k in sorted(out)]
N_ = None
# k=1..18: 4시간봉 오른쪽 끝 봉 (k=1: 12-08 04:00~08:00 UTC 봉). 값 = (윗줄, 아랫줄)
TAG = {
 1: dict(M=(60865.6, 59503.3), C=(54961.4, 54270.8), O=(50375.3, 50020.6), G=(47803.3, 47606.0), W=(47109.0, 47043.1)),
 2: dict(M=(60963.7, 59572.3), C=(55124.8, 54424.4), O=(50669.3, 50291.9), G=(48164.3, 47949.3), W=(47573.2, 47491.3)),
 3: dict(M=(61076.8, 59591.7), C=(55142.2, 54355.6), O=(50554.7, 50097.8), G=(47942.6, 47649.9), W=(47326.9, 47206.9)),
 4: dict(M=(61134.6, 59670.5), C=(None, 54561.3), O=(50784.6, 50407.6), G=(48173.4, 47957.9), W=(47532.7, 47453.7)),
 5: dict(M=(None, None), C=(55234.7, 54493.2), O=(50744.2, 50359.3), G=(48121.6, 47906.1), W=(47556.8, 47469.9)),
 6: dict(M=(61134.2, 59627.8), C=(55076.5, 54301.5), O=(50377.9, 49966.7), G=(47555.1, 47327.8), W=(46777.3, 46695.9)),
 7: dict(M=(61181.9, 59667.1), C=(None, 54267.9), O=(50205.0, 49805.8), G=(47253.1, 47025.7), W=(46256.6, 46178.1)),
 8: dict(M=(61260.4, 59717.0), C=(55097.4, 54282.0), O=(50215.8, 49803.2), G=(47214.2, 46975.4), W=(46212.4, 46116.9)),
 9: dict(M=(61328.7, 59719.2), C=(None, 54184.5), O=(50183.3, 49708.0), G=(47132.9, 46847.5), W=(46056.0, 45942.7)),
 10: dict(M=(61357.7, 59777.2), C=(54816.1, 54042.1), O=(49665.2, 49263.2), G=(46361.7, 46125.6), W=(44872.8, 44788.5)),
 11: dict(M=(61510.8, 59911.7), C=(54852.0, 54049.7), O=(49490.7, 49073.6), G=(45981.3, 45739.9), W=(44112.4, 44027.3)),
 12: dict(M=(61740.8, 60065.1), C=(55037.1, 54171.2), O=(49687.1, 49227.8), G=(46163.4, 45892.9), W=(44242.2, 44144.9)),
 13: dict(M=(61989.7, 60258.1), C=(55255.6, 54311.9), O=(49695.4, 49193.3), G=(45979.3, 45683.6), W=(43633.5, 43520.0)),
 14: dict(M=(62311.4, 60495.8), C=(55618.3, 54560.0), O=(50091.2, 49491.6), G=(46356.7, 45988.1), W=(43875.3, 43723.3)),
 15: dict(M=(62604.8, 60799.2), C=(55900.5, 54816.9), O=(50256.0, 49597.1), G=(46437.4, 46006.6), W=(43594.6, 43395.3)),
 16: dict(M=(63027.2, 61238.4), C=(56556.5, 55508.0), O=(51168.7, 50505.3), G=(47534.7, 47105.6), W=(44794.5, 44609.1)),
 17: dict(M=(63405.3, 61672.1), C=(57022.0, 56062.1), O=(51738.0, 51214.5), G=(48260.3, 47944.9), W=(45738.2, 45612.4)),
 18: dict(M=(64362.0, 62489.8), C=(58563.7, 57348.7), O=(53564.0, 52740.2), G=(50260.5, 49711.0), W=(47474.1, 47188.8)),
}
TF = {'G': 5, 'O': 15, 'C': 60, 'M': 240, 'W': 1}
T1 = ts(2026, 12, 8, 8)          # k=1 봉의 마감 시각
SPAN_BARS = {1: 7000, 5: 6000, 15: 4000, 60: 3000, 240: 2000}
NMAX = {1: 3500, 5: 2000, 15: 1300, 60: 800, 240: 500}
END = T1 + 4 * 3600
DATA = {}
for tf in (1, 5, 15, 60, 240):
    if tf == 240:
        base = candles(3600, END - SPAN_BARS[240] * 14400 - 8 * 3600, END); agg = {}
        for r in base:
            k = r[0] - r[0] % 14400; a = agg.get(k)
            if a is None: agg[k] = [k, r[1], r[2], r[3], r[4]]
            else: a[1] = min(a[1], r[1]); a[2] = max(a[2], r[2]); a[4] = r[4]
        cs = [agg[k] for k in sorted(agg)]
    else: cs = candles(tf * 60, END - SPAN_BARS[tf] * tf * 60, END)
    DATA[tf] = (np.array([r[0] for r in cs]), np.array([r[2] for r in cs]), np.array([r[1] for r in cs]), np.array([r[4] for r in cs]))
@njit(cache=True)
def ema(x, n):
    out = np.empty(len(x)); y = x[0]; a = 2.0 / (n + 1)
    for i in range(len(x)):
        y += a * (x[i] - y); out[i] = y
    return out
@njit(cache=True)
def rma(x, n):
    out = np.empty(len(x)); y = x[0]; a = 1.0 / n
    for i in range(len(x)):
        y += a * (x[i] - y); out[i] = y
    return out
@njit(cache=True)
def sma(x, n):
    out = np.empty(len(x)); s = 0.0
    for i in range(len(x)):
        s += x[i]
        if i >= n: s -= x[i - n]
        out[i] = s / min(i + 1, n)
    return out
@njit(cache=True)
def wma(x, n):
    out = np.empty(len(x)); den = n * (n + 1) / 2.0
    for i in range(len(x)):
        if i < n: out[i] = x[i]; continue
        s = 0.0
        for j in range(n): s += x[i - j] * (n - j)
        out[i] = s / den
    return out
@njit(cache=True)
def kama(x, n, fast, slow):
    out = np.empty(len(x)); y = x[0]; f = 2.0 / (fast + 1); s = 2.0 / (slow + 1)
    cs = np.zeros(len(x))
    for i in range(1, len(x)): cs[i] = cs[i - 1] + abs(x[i] - x[i - 1])
    for i in range(len(x)):
        er = 0.0
        if i >= n:
            d = cs[i] - cs[i - n]
            if d > 0: er = abs(x[i] - x[i - n]) / d
        sc = (er * (f - s) + s) ** 2
        y += sc * (x[i] - y); out[i] = y
    return out
def idx_for(tf, Tclose):
    t = DATA[tf][0]; return int(np.searchsorted(t, Tclose - tf * 60, side='right') - 1)   # 마감 시각까지 닫힌 마지막 봉
def run(col, fn, shift):
    tf = TF[col]; t, h, l, c = DATA[tf]; mh, ml = fn(h), fn(l); errs = []
    for k, d in TAG.items():
        up, lo = d[col]; j = idx_for(tf, T1 - 4 * 3600 * (k - 1 + shift))
        if j < 10: return None
        if up: errs.append(abs(mh[j] - up) / up)
        if lo: errs.append(abs(ml[j] - lo) / lo)
    return float(np.mean(errs)), errs
res = {}
for col in ('G', 'O', 'C', 'M', 'W'):
    tf = TF[col]; ns = sorted(set(int(round(n)) for n in np.geomspace(2, NMAX[tf], 120)))
    rows = []
    for shift in (-1, 0, 1):
        for kind, f in (('SMA', sma), ('EMA', ema), ('RMA', rma), ('WMA', wma)):
            for n in ns:
                if kind == 'WMA' and n > 400: continue
                r = run(col, lambda x: f(x, n), shift)
                if r: rows.append((r[0], kind, n, shift, r[1]))
        for n in (5, 10, 20, 40, 80):
            for fast in (2, 4, 8):
                for slow in (30, 60, 120, 250, 500):
                    r = run(col, lambda x: kama(x, n, fast, slow), shift)
                    if r: rows.append((r[0], 'KAMA', (n, fast, slow), shift, r[1]))
    rows.sort(key=lambda r: r[0]); out = []; seen = {}
    for r in rows:
        if seen.get(r[1], 0) >= 2: continue
        seen[r[1]] = seen.get(r[1], 0) + 1
        out.append(dict(err=round(r[0] * 100, 4), kind=r[1], n=r[2], shift=r[3], resid=[round(e * 100, 2) for e in r[4]]))
    res[col] = out
    json.dump(res, open('data/fit_cloud8.json', 'w'), ensure_ascii=False, indent=1)
