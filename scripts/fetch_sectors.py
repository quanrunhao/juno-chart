#!/usr/bin/env python3
"""미국 섹터 ETF 일봉을 받아서 수익률·RSI를 계산해 data/sectors.json 으로 저장 (GitHub Actions에서 실행)."""
import csv, io, json, sys, time, urllib.request

UA = {'User-Agent': 'Mozilla/5.0 (compatible; JunoChartFeed/1.0)'}
# (티커, 한국어 이름, 성격)  성격: c=경기민감, d=방어, m=기준(시장)
SYMS = [
    ('SPY', 'S&P 500', 'm'), ('QQQ', '나스닥 100', 'm'),
    ('XLK', '기술', 'c'), ('XLC', '커뮤니케이션', 'c'), ('XLY', '경기소비재', 'c'), ('XLF', '금융', 'c'), ('XLI', '산업재', 'c'), ('XLE', '에너지', 'c'), ('XLB', '소재', 'c'),
    ('XLV', '헬스케어', 'd'), ('XLP', '필수소비재', 'd'), ('XLU', '유틸리티', 'd'), ('XLRE', '부동산', 'd'),
]

def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=25) as r:
                return r.read()
        except Exception as e:
            print('fail', url[:70], e)
            time.sleep(2 * (i + 1))
    return None

def yahoo(t):
    for host in ('query1', 'query2'):
        b = get('https://%s.finance.yahoo.com/v8/finance/chart/%s?range=1y&interval=1d' % (host, t))
        if not b:
            continue
        try:
            r = json.loads(b)['chart']['result'][0]
            ts, cl = r['timestamp'], r['indicators']['quote'][0]['close']
            rows = [(a, c) for a, c in zip(ts, cl) if c is not None]
            if len(rows) > 70:
                return rows
        except Exception as e:
            print('bad yahoo', t, e)
    return None

def stooq(t):
    b = get('https://stooq.com/q/d/l/?s=%s.us&i=d' % t.lower())
    if not b:
        return None
    try:
        rd = list(csv.DictReader(io.StringIO(b.decode())))
        rows = []
        for x in rd[-260:]:
            rows.append((int(time.mktime(time.strptime(x['Date'], '%Y-%m-%d'))), float(x['Close'])))
        return rows if len(rows) > 70 else None
    except Exception as e:
        print('bad stooq', t, e)
        return None

def rsi14(c, n=14):
    if len(c) <= n:
        return None
    g = l = 0.0
    for i in range(1, n + 1):
        d = c[i] - c[i - 1]
        g += max(d, 0); l += max(-d, 0)
    g /= n; l /= n
    for i in range(n + 1, len(c)):
        d = c[i] - c[i - 1]
        g = (g * (n - 1) + max(d, 0)) / n; l = (l * (n - 1) + max(-d, 0)) / n
    return 100.0 if l == 0 else 100 - 100 / (1 + g / l)

def ret(c, k):
    return (c[-1] / c[-1 - k] - 1) * 100 if len(c) > k else None

def build(t, name, kind, rows):
    c = [x[1] for x in rows]
    ma50 = sum(c[-50:]) / 50 if len(c) >= 50 else None
    return {'t': t, 'n': name, 'k': kind, 'last': round(c[-1], 2), 'd1': ret(c, 1), 'w1': ret(c, 5), 'm1': ret(c, 21), 'm3': ret(c, 63),
            'rsi': rsi14(c), 'vs50': (c[-1] / ma50 - 1) * 100 if ma50 else None, 'spark': [round(x, 2) for x in c[-30:]], 'asof': rows[-1][0]}

def main():
    out = []
    for t, name, kind in SYMS:
        rows = yahoo(t) or stooq(t)
        if not rows:
            print('NO DATA', t); continue
        out.append(build(t, name, kind, rows)); time.sleep(0.5)
    if len(out) >= 8:
        with open('data/sectors.json', 'w', encoding='utf-8') as f:
            json.dump({'updated': int(time.time() * 1000), 'items': out}, f, ensure_ascii=False, separators=(',', ':'))
        print('sectors', len(out))
    else:
        print('too few, keeping old file'); sys.exit(0)

if __name__ == '__main__':
    main()
