# 구름대 역산(3번째, 일회성): 중심선 ± ATR 밴드 구조인지 확인하고 중심선의 평균 종류·길이를 찾는다.
import json, time, urllib.request, datetime, numpy as np
UTC = datetime.timezone.utc
def ts(y, m, d, h, mi=0): return int(datetime.datetime(y, m, d, h, mi, tzinfo=UTC).timestamp())
def get(url):
    for i in range(5):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'juno-fit'}), timeout=25))
        except Exception: time.sleep(1.5)
    return []
def candles(gran, t0, t1):
    out = {}; end = t1
    iso = lambda t: datetime.datetime.fromtimestamp(t, UTC).strftime('%Y-%m-%dT%H:%M:%SZ')
    while end > t0:
        start = max(t0, end - gran * 299)
        for r in get('https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=%d&start=%s&end=%s' % (gran, iso(start), iso(end))): out[r[0]] = r
        end = start - gran; time.sleep(0.15)
    return [out[k] for k in sorted(out)]
SNAP = {
 'A': {'T': ts(2026, 12, 8, 8, 17), 'val': {'5': (47997.9, 47816.4), '15': (50452.1, 50128.9), '60': (54917.9, 54278.5), '240': (60715.8, 59446.0)}},
 'B': {'T': ts(2026, 11, 17, 5, 55), 'val': {'5': (65518.9, 65389.0), '15': (67516.6, 67267.7), '60': (69886.1, 69385.4), '240': (72783.4, 71732.2)}},
}
GR = {'5': 300, '15': 900, '60': 3600}
SPAN = {'5': 2500 * 300, '15': 2500 * 900, '60': 2200 * 3600}
def series_for(tf, snap):
    T = SNAP[snap]['T']
    if tf == '240':
        agg = {}
        for r in candles(3600, T - 2300 * 3600, T + 4 * 3600):
            k = r[0] - r[0] % 14400; a = agg.get(k)
            if a is None: agg[k] = [k, r[1], r[2], r[3], r[4], r[5]]
            else: a[1] = min(a[1], r[1]); a[2] = max(a[2], r[2]); a[4] = r[4]; a[5] += r[5]
        return [agg[k] for k in sorted(agg)]
    return candles(GR[tf], T - SPAN[tf], T + 2 * GR[tf])
def ema_arr(x, p):
    a = 2 / (p + 1); out = np.empty(len(x)); e = x[0]
    for i, v in enumerate(x):
        e = a * v + (1 - a) * e; out[i] = e
    return out
def rma_arr(x, p):
    out = np.empty(len(x)); e = x[:p].mean() if len(x) >= p else x[0]
    for i, v in enumerate(x):
        if i < p: out[i] = np.nan; continue
        e = (e * (p - 1) + v) / p; out[i] = e
    return out
def sma_last(x, p): return x[-p:].mean()
res = {}
for tf in ('5', '15', '60', '240'):
    D = {}
    for s in ('A', 'B'):
        cs = series_for(tf, s); T = SNAP[s]['T']
        idx = max(j for j, r in enumerate(cs) if r[0] <= T)
        cs = cs[:idx + 1]
        D[s] = dict(h=np.array([r[2] for r in cs]), l=np.array([r[1] for r in cs]), c=np.array([r[4] for r in cs]), v=np.array([r[5] for r in cs]))
    out = {'gap': {}, 'center': []}
    # 1) 간격 ÷ ATR 비율
    for s in ('A', 'B'):
        d = D[s]; pc = np.concatenate([[d['c'][0]], d['c'][:-1]])
        tr = np.maximum(d['h'] - d['l'], np.maximum(np.abs(d['h'] - pc), np.abs(d['l'] - pc)))
        hi, lo = SNAP[s]['val'][tf]; half = (hi - lo) / 2
        for p in (7, 10, 14, 20, 50):
            out['gap'].setdefault('RMA%d' % p, {})[s] = round(half / rma_arr(tr, p)[-1], 4)
            out['gap'].setdefault('SMA%d' % p, {})[s] = round(half / sma_last(tr, p), 4)
    # 2) 중심선 후보: 종류별 이동평균, 그리고 (거래량 가중 + 지수)/2 → 지수 평활
    cen = {s: (SNAP[s]['val'][tf][0] + SNAP[s]['val'][tf][1]) / 2 for s in ('A', 'B')}
    rows = []
    nmax = {'5': 1500, '15': 1500, '60': 800, '240': 400}[tf]
    for s in ('A', 'B'):
        pass
    cache = {}
    def center(s, kind, n, sm):
        d = D[s]; c = d['c']; v = d['v']
        if kind == 'EMA': tl = ema_arr(c, n)
        elif kind == 'SMA': tl = np.convolve(c, np.ones(n) / n, 'valid')
        elif kind == 'VWB':
            vw = np.convolve(c * v, np.ones(n), 'valid') / np.convolve(v, np.ones(n), 'valid')
            em = ema_arr(c, n)[n - 1:]
            raw = (vw + em) / 2
            tl = ema_arr(raw, sm)
        return tl[-1]
    cand = [('EMA', n, 0) for n in range(2, nmax, 2)] + [('SMA', n, 0) for n in range(2, nmax, 2)]
    cand += [('VWB', n, sm) for n in range(2, min(nmax, 700), 4) for sm in (1, 7, 14, 28)]
    for kind, n, sm in cand:
        try:
            eA = abs(center('A', kind, n, sm) - cen['A']) / cen['A']; eB = abs(center('B', kind, n, sm) - cen['B']) / cen['B']
        except Exception: continue
        rows.append((eA + eB, kind, n, sm, eA, eB))
    rows.sort()
    out['center'] = [dict(err=round(r[0] * 100, 4), kind=r[1], n=r[2], smooth=r[3], errA=round(r[4] * 100, 4), errB=round(r[5] * 100, 4)) for r in rows[:12]]
    res[tf] = out
    json.dump(res, open('data/fit_cloud3.json', 'w'), ensure_ascii=False, indent=1)
