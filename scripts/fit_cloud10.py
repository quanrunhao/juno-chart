# 구름대 역산(10번째, 일회성): 4시간 선의 봉별 반응 속도가 '효율 비율(ER)'과 맞는지 확인한다.
import json, time, urllib.request, datetime, numpy as np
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
        end = start - gran; time.sleep(0.12)
    return [out[k] for k in sorted(out)]
T1 = ts(2026, 12, 8, 8)
M = {1: (60865.6, 59503.3), 2: (60963.7, 59572.3), 3: (61076.8, 59591.7), 4: (61134.6, 59670.5), 6: (61134.2, 59627.8), 7: (61181.9, 59667.1), 8: (61260.4, 59717.0), 9: (61328.7, 59719.2), 10: (61357.7, 59777.2), 11: (61510.8, 59911.7), 12: (61740.8, 60065.1), 13: (61989.7, 60258.1), 14: (62311.4, 60495.8), 15: (62604.8, 60799.2), 16: (63027.2, 61238.4), 17: (63405.3, 61672.1), 18: (64362.0, 62489.8)}
base = candles(3600, T1 - 400 * 4 * 3600, T1 + 4 * 3600); agg = {}
for r in base:
    k = r[0] - r[0] % 14400; a = agg.get(k)
    if a is None: agg[k] = [k, r[1], r[2], r[3], r[4]]
    else: a[1] = min(a[1], r[1]); a[2] = max(a[2], r[2]); a[4] = r[4]
tt = sorted(agg); T = np.array(tt); H = np.array([agg[t][2] for t in tt]); L = np.array([agg[t][1] for t in tt]); C = np.array([agg[t][4] for t in tt])
idx = {int(t): i for i, t in enumerate(T)}
res = {}
def er(x, i, n):
    d = np.abs(np.diff(x[i - n:i + 1])).sum()
    return abs(x[i] - x[i - n]) / d if d > 0 else 0.0
for srcname, src in (('H/L', None), ('C', C), ('HL2', (H + L) / 2)):
    for n in (2, 3, 5, 8, 10, 14, 20, 30, 40, 60, 80):
        out = {}
        for side in ('up', 'lo'):
            ser = (H if side == 'up' else L) if src is None else src
            xs, ys = [], []
            for k in range(17, 0, -1):
                if k not in M or (k + 1) not in M: continue
                ob = T1 - 4 * 3600 * (k - 1) - 4 * 3600          # k번째 봉의 열림 시각
                if ob not in idx: continue
                i = idx[ob]
                y0 = M[k + 1][0 if side == 'up' else 1]; y1 = M[k][0 if side == 'up' else 1]
                x = (H if side == 'up' else L)[i] if src is None else src[i]
                if abs(x - y0) < 1: continue
                a = (y1 - y0) / (x - y0)
                if a <= 0: continue
                xs.append(er(ser, i, n)); ys.append(np.sqrt(a))
            xs = np.array(xs); ys = np.array(ys)
            if len(xs) < 6: continue
            A = np.vstack([xs, np.ones(len(xs))]).T; coef, *_ = np.linalg.lstsq(A, ys, rcond=None)
            pred = A @ coef; r2 = 1 - ((ys - pred) ** 2).sum() / ((ys - ys.mean()) ** 2).sum()
            f = coef[0] + coef[1]; s = coef[1]      # sc = (ER*(f-s)+s)^2 → sqrt = ER*(f-s)+s
            out[side] = dict(r2=round(float(r2), 3), n_pts=len(xs), sqrt_slope=round(float(coef[0]), 4), sqrt_s=round(float(s), 4),
                             fast_period=round(float(2 / (f ** 2) - 1), 2) if f > 0 else None, slow_period=round(float(2 / (s ** 2) - 1), 1) if s > 0 else None)
        res['%s n=%d' % (srcname, n)] = out
json.dump(res, open('data/fit_cloud10.json', 'w'), ensure_ascii=False, indent=1)
