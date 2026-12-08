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
 'G': {1: (47803.3, 47606.0), 2: (48164.3, 47949.3), 3: (47942.6, 47649.9), 4: (48173.4, 47957.9), 5: (48121.6, 47906.1), 6: (47555.1, 47327.8), 7: (47253.1, 47025.7), 8: (47214.2, 46975.4), 9: (47132.9, 46847.5), 10: (46361.7, 46125.6), 11: (45981.3, 45739.9), 12: (46163.4, 45892.9), 13: (45979.3, 45683.6), 14: (46356.7, 45988.1), 15: (46437.4, 46006.6), 16: (47534.7, 47105.6), 17: (48260.3, 47944.9), 18: (50260.5, 49711.0)},
 'O': {1: (50375.3, 50020.6), 2: (50669.3, 50291.9), 3: (50554.7, 50097.8), 4: (50784.6, 50407.6), 5: (50744.2, 50359.3), 6: (50377.9, 49966.7), 7: (50205.0, 49805.8), 8: (50215.8, 49803.2), 9: (50183.3, 49708.0), 10: (49665.2, 49263.2), 11: (49490.7, 49073.6), 12: (49687.1, 49227.8), 13: (49695.4, 49193.3), 14: (50091.2, 49491.6), 15: (50256.0, 49597.1), 16: (51168.7, 50505.3), 17: (51738.0, 51214.5), 18: (53564.0, 52740.2)},
 'M': {1: (60865.6, 59503.3), 2: (60963.7, 59572.3), 3: (61076.8, 59591.7), 4: (61134.6, 59670.5), 6: (61134.2, 59627.8), 7: (61181.9, 59667.1), 8: (61260.4, 59717.0), 9: (61328.7, 59719.2), 10: (61357.7, 59777.2), 11: (61510.8, 59911.7), 12: (61740.8, 60065.1), 13: (61989.7, 60258.1), 14: (62311.4, 60495.8), 15: (62604.8, 60799.2), 16: (63027.2, 61238.4), 17: (63405.3, 61672.1), 18: (64362.0, 62489.8)},
 'C': {1: (54961.4, 54270.8), 2: (55124.8, 54424.4), 3: (55142.2, 54355.6), 4: (None, 54561.3), 5: (55234.7, 54493.2), 6: (55076.5, 54301.5), 7: (None, 54267.9), 8: (55097.4, 54282.0), 9: (None, 54184.5), 10: (54816.1, 54042.1), 11: (54852.0, 54049.7), 12: (55037.1, 54171.2), 13: (55255.6, 54311.9), 14: (55618.3, 54560.0), 15: (55900.5, 54816.9), 16: (56556.5, 55508.0), 17: (57022.0, 56062.1), 18: (58563.7, 57348.7)},
}

def load(gran, t0):
    cs = candles(gran, t0, T1 + gran)
    return (np.array([r[0] for r in cs]), np.array([r[2] for r in cs]), np.array([r[1] for r in cs]), np.array([r[4] for r in cs]), gran), cs
SER = {}
SER['C'], base = load(3600, ts(2020, 1, 1))
agg = {}
for r in base:
    k = r[0] - r[0] % 14400; a = agg.get(k)
    if a is None: agg[k] = [k, r[1], r[2], r[3], r[4]]
    else: a[1] = min(a[1], r[1]); a[2] = max(a[2], r[2]); a[4] = r[4]
tk = sorted(agg)
SER['M'] = (np.array(tk), np.array([agg[t][2] for t in tk]), np.array([agg[t][1] for t in tk]), np.array([agg[t][4] for t in tk]), 14400)
@njit(cache=True)
def er_arr(x, n):
    out = np.zeros(len(x)); cs = np.zeros(len(x))
    for i in range(1, len(x)): cs[i] = cs[i - 1] + abs(x[i] - x[i - 1])
    for i in range(n, len(x)):
        d = cs[i] - cs[i - n]
        out[i] = abs(x[i] - x[i - n]) / d if d > 0 else 0.0
    return out
@njit(cache=True)
def kama_a(x, er, fast, slow):
    out = np.empty(len(x)); y = x[0]; f = 2.0 / (fast + 1); s = 2.0 / (slow + 1)
    for i in range(len(x)):
        sc = (er[i] * (f - s) + s) ** 2
        y += sc * (x[i] - y); out[i] = y
    return out
@njit(cache=True)
def adapt(x, er, amin, amax, p):
    out = np.empty(len(x)); y = x[0]
    for i in range(len(x)):
        a = amin + (amax - amin) * er[i] ** p
        y += a * (x[i] - y); out[i] = y
    return out
@njit(cache=True)
def ema(x, n):
    out = np.empty(len(x)); y = x[0]; a = 2.0 / (n + 1)
    for i in range(len(x)):
        y += a * (x[i] - y); out[i] = y
    return out
def score(col, mh, ml, shift):
    t, h, l, c, g = SER[col]; errs = []
    for k, (up, lo) in TAG[col].items():
        tc = T1 - 14400 * (k - 1 + shift); j = int(np.searchsorted(t, tc - g, side='right') - 1)
        if j < 100 or t[j] != tc - g: return None
        if up: errs.append(abs(mh[j] - up) / up)
        if lo: errs.append(abs(ml[j] - lo) / lo)
    return float(np.mean(errs)), errs

SNAPS = {  # 오른쪽 끝 봉 마감 후보(UTC) → 태그. 시각은 가격 일치로 좁힌 후보
 'S1': dict(times=[ts(2026, 9, 3, 16), ts(2026, 9, 4, 0)], M=(75642.9, 74758.5), C=(75453.5, 75031.2)),
 'S2': dict(times=[ts(2026, 11, 28, 4), ts(2026, 11, 27, 16)], M=(68179.0, 67105.0), C=(64570.1, 64088.2)),
 'S3': dict(times=[ts(2026, 2, 22, 16) + 14400 * i for i in range(0, 14)], M=(77085.8, 75897.2), C=(72023.8, 71484.7)),
 'S4': dict(times=[ts(2022, 10, 23, 8), ts(2022, 10, 22, 8)], M=(21971.6, 21652.4), C=(19861.2, 19759.3)),
 'S5': dict(times=[ts(2021, 5, 1, 16), ts(2021, 5, 3, 20)], C=(54802.3, 54260.9)),
}
CAND = {
 'M': [('KAMA_HL', (20, 6, 300)), ('ERP3_HL', (16, 16, 600)), ('ERP3_HL', (20, 24, 300)), ('ERP3_HL+W', (20, 12, 1200, 20, 0.8)), ('ERP3_HL+W', (16, 16, 600, 100, 1.0)), ('ERP3_HL+W', (20, 12, 1200, 100, 1.0))],
 'C': [('KAMA_HL', (60, 6, 200)), ('KAMA_HL', (50, 6, 600)), ('ERP3_HL', (60, 12, 800)), ('KAMA_HL+W', (60, 6, 200, 20, 0.6)), ('KAMA_HL+W', (60, 6, 200, 100, 0.8))],
}
def build(col, kind, p):
    t, h, l, c, g = SER[col]; n, fast, slow = p[:3]; er = er_arr(c, n)
    if kind.startswith('KAMA'): f = lambda x: kama_a(x, er, fast, slow)
    else: f = lambda x: adapt(x, er, 2.0 / (slow + 1), 2.0 / (fast + 1), 3.0)
    if kind.endswith('+W'):
        cen = f((h + l) / 2); w = ema(h - l, p[3]); m = p[4]
        return cen + m * w / 2, cen - m * w / 2
    return f(h), f(l)
res = {}
for col in ('M', 'C'):
    t, h, l, c, g = SER[col]
    for kind, p in CAND[col]:
        mh, ml = build(col, kind, p); per = {}; tot = 0; cnt = 0
        for s, v in SNAPS.items():
            if col not in v: continue
            up, lo = v[col]; best = None
            for tc in v['times']:
                j = int(np.searchsorted(t, tc - g, side='right') - 1)
                if j < 100 or t[j] != tc - g: continue
                e = abs(mh[j] - up) / up + abs(ml[j] - lo) / lo
                if best is None or e < best[0]: best = (e, tc)
            if best: per[s] = round(best[0] * 50, 3); tot += best[0] / 2; cnt += 1
        res.setdefault(col, []).append(dict(kind=kind, p=p, mean_err=round(tot / max(cnt, 1) * 100, 3), per=per))
json.dump(res, open('data/fit_cloud13.json', 'w'), ensure_ascii=False, indent=1)
