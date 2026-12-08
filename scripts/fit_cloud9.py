# 구름대 역산(9번째, 일회성): 4시간 선(보라)의 봉 단위 변화 규칙을 직접 확인한다.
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
base = candles(3600, T1 - 40 * 4 * 3600, T1 + 4 * 3600); agg = {}
for r in base:
    k = r[0] - r[0] % 14400; a = agg.get(k)
    if a is None: agg[k] = [k, r[1], r[2], r[3], r[4]]
    else: a[1] = min(a[1], r[1]); a[2] = max(a[2], r[2]); a[4] = r[4]
rows = []
for k in range(17, 0, -1):
    if k not in M or (k + 1) not in M: continue
    tk = T1 - 4 * 3600 * (k)              # k+1 봉의 마감 = 이 시각, 이 시각에 열린 봉이 k번째 봉
    b = agg.get(T1 - 4 * 3600 * (k - 1) - 4 * 3600)  # k번째 봉(열림 = T1 - 4h*(k-1) - 4h ... 마감 = T1 - 4h*(k-1))
    if b is None: continue
    _, lo_, hi_, _, cl_ = b
    uy0, ly0 = M[k + 1]; uy1, ly1 = M[k]
    def a(y1, y0, x): return round((y1 - y0) / (x - y0), 4) if abs(x - y0) > 1e-9 else None
    rows.append(dict(k=k, bar=iso(b[0]), H=hi_, L=lo_, C=cl_, up=(uy0, uy1), lo=(ly0, ly1),
        aU_H=a(uy1, uy0, hi_), aU_C=a(uy1, uy0, cl_), aU_HL2=a(uy1, uy0, (hi_ + lo_) / 2),
        aL_L=a(ly1, ly0, lo_), aL_C=a(ly1, ly0, cl_), aL_HL2=a(ly1, ly0, (hi_ + lo_) / 2),
        dU=round(uy1 - uy0, 1), dL=round(ly1 - ly0, 1), rng=round(hi_ - lo_, 1)))
json.dump(rows, open('data/fit_cloud9.json', 'w'), ensure_ascii=False, indent=1)
