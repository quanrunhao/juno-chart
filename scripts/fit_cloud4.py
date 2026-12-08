# 구름대 역산(4번째, 일회성): 선이 시작되는 날짜와 그때의 값으로 "처음부터의 평균" 가설을 확인한다.
import json, time, urllib.request, datetime, numpy as np
UTC = datetime.timezone.utc
def ts(y, m, d, h=0, mi=0): return int(datetime.datetime(y, m, d, h, mi, tzinfo=UTC).timestamp())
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
        end = start - gran; time.sleep(0.12)
    return [out[k] for k in sorted(out)]
now = int(time.time())
c1 = candles(3600, ts(2019, 6, 1), now)          # 1시간봉 (코인베이스)
H1 = {r[0]: r for r in c1}
ks = sorted(H1)
t = np.array(ks); hi = np.array([H1[k][2] for k in ks]); lo = np.array([H1[k][1] for k in ks]); cl = np.array([H1[k][4] for k in ks])
def agg4():
    d = {}
    for k in ks:
        b = k - k % 14400; r = H1[k]; a = d.get(b)
        if a is None: d[b] = [b, r[1], r[2], r[3], r[4]]
        else: a[1] = min(a[1], r[1]); a[2] = max(a[2], r[2]); a[4] = r[4]
    kk = sorted(d); return np.array(kk), np.array([d[k][2] for k in kk]), np.array([d[k][1] for k in kk]), np.array([d[k][4] for k in kk])
t4, hi4, lo4, cl4 = agg4()
res = {'n1h': len(t), 'first': datetime.datetime.fromtimestamp(t[0], UTC).isoformat(), 'last': datetime.datetime.fromtimestamp(t[-1], UTC).isoformat()}
# 선이 시작되는 지점 (KST 표기 → UTC로 환산: -9시간)
STARTS = {
  '하늘(1h)': dict(t=ts(2021, 2, 8, 16), hi=36539.9, lo=35773.6, ser=(t, hi, lo)),
  '보라(4h)': dict(t=ts(2022, 6, 23, 16), hi=27537.2, lo=26800.9, ser=(t4, hi4, lo4)),
}
for name, S in STARTS.items():
    tt, hh, ll = S['ser']; j = int(np.searchsorted(tt, S['t']))
    rows = []
    for j0 in range(0, j - 2):          # 처음 j0번째 봉부터 시작 지점까지의 평균
        mh = hh[j0:j + 1].mean(); ml = ll[j0:j + 1].mean()
        rows.append((abs(mh - S['hi']) / S['hi'] + abs(ml - S['lo']) / S['lo'], j0))
    rows.sort()
    res[name] = [dict(err=round(e * 100, 4), startIdx=j0, start=datetime.datetime.fromtimestamp(int(tt[j0]), UTC).isoformat(), N=j - j0 + 1) for e, j0 in rows[:6]]
json.dump(res, open('data/fit_cloud4.json', 'w'), ensure_ascii=False, indent=1)
