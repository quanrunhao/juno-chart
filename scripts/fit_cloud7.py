# 구름대 역산(5번째, 일회성): 과거 시점 스냅샷 7개(오른쪽 끝 가격 태그)로 이동평균 종류·길이를 함께 맞춘다.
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
H4 = 14400
# 스냅샷: win=오른쪽 끝 봉(4시간봉 마감) 후보 구간(UTC), px=가격 태그(있으면 시각 확정에 사용), live=실시간 값
SNAP = {
 'A':  dict(live=ts(2026, 12, 8, 8, 17), val={'5': (47997.9, 47816.4), '15': (50452.1, 50128.9), '60': (54917.9, 54278.5), '240': (60715.8, 59446.0)}),
 'B':  dict(live=ts(2026, 11, 17, 5, 55), val={'5': (65518.9, 65389.0), '15': (67516.6, 67267.7), '60': (69886.1, 69385.4), '240': (72783.4, 71732.2)}),
 'S1': dict(win=(ts(2026, 9, 3, 0), ts(2026, 9, 4, 12)), px=81321.4, val={'5': (77698.4, 77587.2), '15': (76839.3, 76634.3), '60': (75453.5, 75031.2), '240': (75642.9, 74758.5)}),
 'S2': dict(win=(ts(2026, 11, 27, 12), ts(2026, 11, 28, 18)), px=59998.1, val={'5': (60345.6, 60237.5), '15': (61816.2, 61600.2), '60': (64570.1, 64088.2), '240': (68179.0, 67105.0)}),
 'S3': dict(win=(ts(2026, 2, 22, 12), ts(2026, 2, 25, 12)), px=None, val={'15': (67899.9, 67655.2), '60': (72023.8, 71484.7), '240': (77085.8, 75897.2)}),
 'S4': dict(win=(ts(2022, 10, 19), ts(2022, 10, 26)), px=19164.5, val={'60': (19861.2, 19759.3), '240': (21971.6, 21652.4)}),
 'S5': dict(win=(ts(2021, 4, 29), ts(2021, 5, 4)), px=57413.0, val={'60': (54802.3, 54260.9)}),
}
GR = {'5': 300, '15': 900, '60': 3600, '240': 14400}
SPAN = {'5': 6000, '15': 4000, '60': 2600, '240': 2000}     # 불러올 봉 개수
NMAX = {'5': 2000, '15': 1300, '60': 800, '240': 600}
def end_of(s):
    v = SNAP[s]
    return v['live'] + 4 * 3600 if 'live' in v else v['win'][1] + 4 * 3600
DATA = {}
for s, v in SNAP.items():
    T = end_of(s)
    need = set(v['val'])
    for tf in need:
        if tf == '240':
            base = candles(3600, T - SPAN['240'] * H4 - 8 * 3600, T)
            agg = {}
            for r in base:
                k = r[0] - r[0] % H4; a = agg.get(k)
                if a is None: agg[k] = [k, r[1], r[2], r[3], r[4], r[5]]
                else: a[1] = min(a[1], r[1]); a[2] = max(a[2], r[2]); a[4] = r[4]; a[5] += r[5]
            cs = [agg[k] for k in sorted(agg)]
        else: cs = candles(GR[tf], T - SPAN[tf] * GR[tf], T)
        DATA[(s, tf)] = (np.array([r[0] for r in cs]), np.array([r[2] for r in cs]), np.array([r[1] for r in cs]), np.array([r[4] for r in cs]))
    if 'win' in v:
        cs = candles(3600, v['win'][0] - 8 * 3600, v['win'][1] + 4 * 3600)
        DATA[(s, 'px')] = (np.array([r[0] for r in cs]), np.array([r[4] for r in cs]))
def cand_times(s):
    v = SNAP[s]
    if 'live' in v: return [v['live']]
    a, b = v['win']; ts_ = list(range(a - a % H4 + H4, b + 1, H4))   # 마감 시각 후보
    if v.get('px'):
        t, c = DATA[(s, 'px')]
        sc = []
        for T in ts_:
            j = np.searchsorted(t, T - 3600)          # 마지막 1시간봉(마감 직전)의 종가
            if j < len(t) and abs(t[j] - (T - 3600)) < 1: sc.append((abs(c[j] - v['px']) / v['px'], T))
        sc.sort(); return [T for e, T in sc[:2]]       # 가격이 가장 비슷한 후보 2개
    return ts_
TIMES = {s: cand_times(s) for s in SNAP}
def ma_all(x, kind, n):
    if kind == 'SMA':
        cs = np.concatenate([[0], np.cumsum(x)]); out = np.full(len(x), np.nan)
        out[n - 1:] = (cs[n:] - cs[:-n]) / n; return out
    if kind == 'EMA': a = 2 / (n + 1)
    else: a = 1 / n
    return lfilter([a], [1, -(1 - a)], x, zi=[(1 - a) * x[0]])[0]
def val_at(s, tf, T, arr):
    t = DATA[(s, tf)][0]; g = GR[tf]
    live = 'live' in SNAP[s]
    j = np.searchsorted(t, T, side='right') - 1 if live else np.searchsorted(t, T - g, side='right') - 1
    return j

@njit(cache=True)
def kama(x, n, fast, slow):
    out = np.empty(len(x)); y = x[0]; f = 2.0 / (fast + 1); s = 2.0 / (slow + 1)
    vol = np.zeros(len(x))
    for i in range(1, len(x)): vol[i] = abs(x[i] - x[i - 1])
    cs = np.cumsum(vol)
    for i in range(len(x)):
        if i >= n:
            d = cs[i] - cs[i - n]
            er = abs(x[i] - x[i - n]) / d if d > 0 else 0.0
        else: er = 0.0
        sc = (er * (f - s) + s) ** 2
        y = y + sc * (x[i] - y); out[i] = y
    return out
@njit(cache=True)
def asym(x, nu, nd):
    out = np.empty(len(x)); y = x[0]; au = 2.0 / (nu + 1); ad = 2.0 / (nd + 1)
    for i in range(len(x)):
        a = au if x[i] > y else ad
        y = y + a * (x[i] - y); out[i] = y
    return out
@njit(cache=True)
def ema(x, n):
    out = np.empty(len(x)); y = x[0]; a = 2.0 / (n + 1)
    for i in range(len(x)):
        y = y + a * (x[i] - y); out[i] = y
    return out
def val_at(s, tf, T):
    t = DATA[(s, tf)][0]; g = GR[tf]
    return (np.searchsorted(t, T, side='right') - 1) if 'live' in SNAP[s] else (np.searchsorted(t, T - g, side='right') - 1)
def score(tf, fn):
    tot = 0; det = {}
    for s, v in SNAP.items():
        if tf not in v['val']: continue
        t, h, l, c = DATA[(s, tf)]
        mh, ml = fn(h), fn(l); hi, lo = v['val'][tf]; best = None
        for T in TIMES[s]:
            j = val_at(s, tf, T)
            if j < 50 or j >= len(t): continue
            e = abs(mh[j] - hi) / hi + abs(ml[j] - lo) / lo
            if best is None or e < best[0]: best = (e, T)
        if best is None: return None
        tot += best[0]; det[s] = (round(best[0] * 100, 3), datetime.datetime.fromtimestamp(best[1], UTC).strftime('%m-%d %H'))
    return tot / len(det), det

@njit(cache=True)
def sma(x, n):
    out = np.empty(len(x)); s = 0.0
    for i in range(len(x)):
        s += x[i]
        if i >= n: s -= x[i - n]
        out[i] = s / min(i + 1, n)
    return out
@njit(cache=True)
def chase(h, l, an, bn, wn, k):
    n = len(h); ou = np.empty(n); od = np.empty(n)
    a = 2.0 / (an + 1); b = 0.0 if bn == 0 else 2.0 / (bn + 1); aw = 2.0 / (wn + 1)
    m = (h[0] + l[0]) / 2; w = h[0] - l[0]
    for i in range(n):
        w += aw * ((h[i] - l[i]) - w)
        u = m + k * w / 2; d = m - k * w / 2
        if h[i] > u: m += a * (h[i] - u)
        elif l[i] < d: m -= a * (d - l[i])
        else: m += b * ((h[i] + l[i]) / 2 - m)
        ou[i] = m + k * w / 2; od[i] = m - k * w / 2
    return ou, od
def score2(tf, fn):
    tot = 0; det = {}
    for s, v in SNAP.items():
        if tf not in v['val']: continue
        t, h, l, c = DATA[(s, tf)]
        mh, ml = fn(h, l); hi, lo = v['val'][tf]; best = None
        for T in TIMES[s]:
            j = val_at(s, tf, T)
            if j < 50 or j >= len(t): continue
            e = abs(mh[j] - hi) / hi + abs(ml[j] - lo) / lo
            if best is None or e < best[0]: best = (e, T)
        if best is None: return None
        tot += best[0]; det[s] = (round(best[0] * 100, 3), datetime.datetime.fromtimestamp(best[1], UTC).strftime('%m-%d %H'))
    return tot / len(det), det
res = {}
for tf in ('5', '15', '60', '240'):
    rows = []
    ns = sorted(set(int(round(n)) for n in np.geomspace(3, NMAX[tf], 16)))
    # 가설 4: 윗줄(고가)과 아랫줄(저가)이 서로 다른 길이
    for kind, f in (('EMA2', ema), ('SMA2', sma)):
        for nu in ns:
            for nd in ns:
                r = score2(tf, lambda h, l: (f(h, nu), f(l, nd)))
                if r: rows.append((r[0], kind, (nu, nd), r[1]))
    # 가설 1: 가격이 밴드를 넘으면 따라붙는 추적 밴드
    for an in (3, 8, 20, 50):
        for bn in (0, 150, 500, 1500):
            for wn in (50, 300):
                for k in (0.5, 0.8, 1.0):
                    if bn > NMAX[tf] * 2: continue
                    r = score2(tf, lambda h, l: chase(h, l, an, bn, wn, k))
                    if r: rows.append((r[0], 'CHASE', (an, bn, wn, k), r[1]))
    rows.sort(key=lambda r: r[0])
    out = []; seen = {}
    for r in rows:
        if seen.get(r[1], 0) >= 4: continue
        seen[r[1]] = seen.get(r[1], 0) + 1
        out.append(dict(err=round(r[0] * 100, 4), kind=r[1], p=r[2], per=r[3]))
    res[tf] = out
    json.dump(res, open('data/fit_cloud7.json', 'w'), ensure_ascii=False, indent=1)

