# 구름대 길이 역산용 일회성 스크립트: 원본 지표 화면에서 읽은 숫자와 가장 가까운 평균 길이를 찾는다.
import json, time, urllib.request, datetime, math
G = {'5': 300, '15': 900, '60': 3600}
def get(url):
    for i in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'juno-fit'})
            return json.load(urllib.request.urlopen(req, timeout=25))
        except Exception as e:
            time.sleep(1.5)
    return []
def candles(gran, n):
    out = {}; end = int(time.time())
    while len(out) < n:
        start = end - gran * 300
        iso = lambda t: datetime.datetime.utcfromtimestamp(t).strftime('%Y-%m-%dT%H:%M:%SZ')
        j = get('https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=%d&start=%s&end=%s' % (gran, iso(start), iso(end)))
        if not j: break
        for r in j: out[r[0]] = r  # [time, low, high, open, close, vol]
        end = start - gran; time.sleep(0.2)
    return [out[k] for k in sorted(out)]
def sma(v, n):
    return None if len(v) < n else sum(v[-n:]) / n
def ema(v, n):
    if len(v) < n: return None
    a = 2 / (n + 1); e = sum(v[:n]) / n
    for x in v[n:]: e = a * x + (1 - a) * e
    return e
TARGET = {'초록(5분)': ('5', 47988.7, 47819.6), '주황(15분)': ('15', 50439.1, 50138.6), '파랑(1시간)': ('60', 54905.2, 54281.0), '보라(4시간)': ('240', 60703.1, 59448.5)}
res = {'now': datetime.datetime.utcnow().isoformat()}
c1 = candles(3600, 1900)
res['n1h'] = len(c1)
# 화면의 1시간봉(시 47585.1 · 고 47635.6 · 저 47440.1)과 가장 닮은 봉을 찾아 그 시각(+17분)을 기준 시점 T로 쓴다
best = None
for r in c1[-80:]:
    err = abs(r[3] - 47585.1) + abs(r[2] - 47635.6) + abs(r[1] - 47440.1)
    if best is None or err < best[0]: best = (err, r[0])
res['match'] = {'err': best[0], 'time': best[1], 'iso': datetime.datetime.utcfromtimestamp(best[1]).isoformat()}
T = best[1] + 17 * 60
def bars_upto(cs, gran, T):
    return [r for r in cs if r[0] <= T]
data = {'5': candles(300, 2200), '15': candles(900, 2200), '60': c1}
# 4시간봉은 1시간봉을 UTC 0·4·8시... 기준으로 합친다
agg = {}
for r in c1:
    k = r[0] - r[0] % 14400
    a = agg.get(k)
    if a is None: agg[k] = [k, r[1], r[2], r[3], r[4], r[5]]
    else: a[1] = min(a[1], r[1]); a[2] = max(a[2], r[2]); a[4] = r[4]
data['240'] = [agg[k] for k in sorted(agg)]
fits = {}
for name, (tf, thi, tlo) in TARGET.items():
    cs = [r for r in data[tf] if r[0] <= T]
    H = [r[2] for r in cs]; L = [r[1] for r in cs]
    rows = []
    for kind, fn in (('SMA', sma), ('EMA', ema)):
        for n in range(2, 700):
            h = fn(H, n); l = fn(L, n)
            if h is None or l is None: continue
            e = abs(h - thi) / thi + abs(l - tlo) / tlo
            rows.append((e, kind, n, round(h, 1), round(l, 1)))
    rows.sort()
    fits[name] = {'target': [thi, tlo], 'bars': len(cs), 'top': [dict(err=round(r[0] * 100, 3), kind=r[1], n=r[2], hi=r[3], lo=r[4]) for r in rows[:6]]}
res['fits'] = fits
json.dump(res, open('data/fit_cloud.json', 'w'), ensure_ascii=False, indent=1)
print(json.dumps(res, ensure_ascii=False, indent=1))
