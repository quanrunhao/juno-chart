# 구름대 길이 역산(2번째, 일회성): 두 시점의 원본 값을 동시에 만족하는 평균 종류·길이를 찾는다.
import json, time, urllib.request, datetime, numpy as np
UTC = datetime.timezone.utc
def ts(y, m, d, h, mi=0): return int(datetime.datetime(y, m, d, h, mi, tzinfo=UTC).timestamp())
def get(url):
    for i in range(5):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'juno-fit'}), timeout=25))
        except Exception:
            time.sleep(1.5)
    return []
def candles(gran, t0, t1):
    out = {}; end = t1
    iso = lambda t: datetime.datetime.fromtimestamp(t, UTC).strftime('%Y-%m-%dT%H:%M:%SZ')
    while end > t0:
        start = max(t0, end - gran * 299)
        j = get('https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=%d&start=%s&end=%s' % (gran, iso(start), iso(end)))
        for r in j: out[r[0]] = r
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
        c = candles(3600, T - 2300 * 3600, T + 4 * 3600)
        agg = {}
        for r in c:
            k = r[0] - r[0] % 14400
            a = agg.get(k)
            if a is None: agg[k] = [k, r[1], r[2], r[3], r[4]]
            else: a[1] = min(a[1], r[1]); a[2] = max(a[2], r[2]); a[4] = r[4]
        return [agg[k] for k in sorted(agg)]
    return candles(GR[tf], T - SPAN[tf], T + 2 * GR[tf])
def vals_all(x, kind, nmax):
    # 마지막 시점의 값을 n = 2..nmax 모두에 대해 한꺼번에 계산(여러 끝 위치도)
    return None
def ma_at(v, idx, kind, ns):
    """v[:idx+1]에서 길이 ns 각각의 평균값 배열"""
    out = np.full(len(ns), np.nan)
    x = v[:idx + 1]; L = len(x)
    ns = np.array(ns)
    if kind == 'SMA':
        cs = np.concatenate([[0], np.cumsum(x)])
        ok = ns <= L
        out[ok] = (cs[L] - cs[L - ns[ok]]) / ns[ok]
    elif kind == 'WMA':
        i = np.arange(L); S1 = np.concatenate([[0], np.cumsum(x)]); S2 = np.concatenate([[0], np.cumsum(i * x)])
        ok = ns <= L
        n = ns[ok]; t = L - 1
        out[ok] = ((S2[L] - S2[L - n]) - (t - n) * (S1[L] - S1[L - n]) + 0.0) / (n * (n + 1) / 2) + 0
        # i는 0부터 → 가중치 (i-(t-n))로 1..n
        out[ok] = ((S2[L] - S2[L - n]) - (t - n) * (S1[L] - S1[L - n])) / (n * (n + 1) / 2)
    else:  # EMA (첫 n개의 단순평균으로 시작)
        for k, n in enumerate(ns):
            if n > L: continue
            a = 2 / (n + 1); e = x[:n].mean()
            for y in x[n:]: e = a * y + (1 - a) * e
            out[k] = e
    return out
res = {'fits': {}}
for tf in ('5', '15', '60', '240'):
    data = {s: series_for(tf, s) for s in ('A', 'B')}
    nmax = {'5': 2300, '15': 2300, '60': 1000, '240': 450}[tf]
    ns = list(range(2, nmax))
    gran = GR.get(tf, 14400)
    info = {}
    for line, li in (('위', 0), ('아래', 1)):
        rows = []
        srcs = ('high', 'low', 'close', 'hl2', 'ohlc4')
        for kind in ('SMA', 'WMA', 'EMA'):
            if kind == 'EMA' and nmax > 1000 and tf in ('5', '15'): ns_use = list(range(2, nmax, 3))
            else: ns_use = ns
            for sn in srcs:
                tot = np.zeros(len(ns_use)); okc = True
                parts = []
                for s in ('A', 'B'):
                    cs = data[s]; T = SNAP[s]['T']
                    def pick(r):
                        return {'high': r[2], 'low': r[1], 'close': r[4], 'hl2': (r[1] + r[2]) / 2, 'ohlc4': (r[1] + r[2] + r[3] + r[4]) / 4}[sn]
                    v = np.array([pick(r) for r in cs])
                    # 끝 위치 후보: T 시점의 봉, 그 한 칸 앞 봉(확정값)
                    idxs = [j for j, r in enumerate(cs) if r[0] <= T]
                    if not idxs: okc = False; break
                    j0 = idxs[-1]
                    target = SNAP[s]['val'][tf][li]
                    best = None
                    for jj in (j0, j0 - 1):
                        m = ma_at(v, jj, kind, ns_use)
                        e = np.abs(m - target) / target
                        best = e if best is None else np.fmin(best, e)
                    parts.append(best)
                if not okc: continue
                tot = np.nan_to_num(parts[0], nan=9) + np.nan_to_num(parts[1], nan=9)
                for k in np.argsort(tot)[:3]:
                    rows.append((float(tot[k]), sn, kind, ns_use[k], float(parts[0][k]), float(parts[1][k])))
        rows.sort()
        info[line] = [dict(err=round(r[0] * 100, 4), src=r[1], kind=r[2], n=int(r[3]), errA=round(r[4] * 100, 4), errB=round(r[5] * 100, 4)) for r in rows[:10]]
    res['fits'][tf] = info
    json.dump(res, open('data/fit_cloud2.json', 'w'), ensure_ascii=False, indent=1)
json.dump(res, open('data/fit_cloud2.json', 'w'), ensure_ascii=False, indent=1)
