#!/usr/bin/env python3
"""VIX(공포지수)와 버핏지수(미국 전체 시총 / GDP)를 받아 data/fear.json 으로 저장 (GitHub Actions에서 실행)."""
import csv, io, json, time, urllib.request

UA = {'User-Agent': 'Mozilla/5.0 (compatible; JunoChartFeed/1.0)'}

def get(url, tries=3, to=25):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=to) as r:
                return r.read()
        except Exception as e:
            print('fail', url[:80], e)
            time.sleep(2 * (i + 1))
    return None

def yahoo(t, rng='5y'):
    for host in ('query1', 'query2'):
        b = get('https://%s.finance.yahoo.com/v8/finance/chart/%s?range=%s&interval=1d' % (host, t.replace('^', '%5E'), rng))
        if not b:
            continue
        try:
            r = json.loads(b)['chart']['result'][0]
            rows = [(a, c) for a, c in zip(r['timestamp'], r['indicators']['quote'][0]['close']) if c is not None]
            if len(rows) > 100:
                return rows
        except Exception as e:
            print('bad yahoo', t, e)
    return None

def fred(sid):
    b = get('https://fred.stlouisfed.org/graphs/fredgraph.csv?id=' + sid, 1, 15)
    if not b:
        return None
    try:
        out = []
        for x in csv.DictReader(io.StringIO(b.decode())):
            v = list(x.values())[1]
            if v not in ('', '.'):
                out.append((list(x.values())[0], float(v)))
        return out
    except Exception as e:
        print('bad fred', sid, e)
        return None

def pctile(arr, v):
    return 100.0 * sum(1 for a in arr if a <= v) / len(arr)

out = {'updated': int(time.time() * 1000)}
v = yahoo('^VIX')
if v:
    c = [x[1] for x in v]
    out['vix'] = {'last': c[-1], 'prev': c[-2], 'pct5y': pctile(c, c[-1]), 'avg1y': sum(c[-250:]) / len(c[-250:]),
                  'hi1y': max(c[-250:]), 'lo1y': min(c[-250:]), 'spark': [round(x, 2) for x in c[-60:]], 'asof': v[-1][0]}
w = yahoo('^W5000')
g = fred('GDP')
if not g:  # FRED가 막히면 세계은행의 연간 GDP(최신 연도)를 사용
    b = get('https://api.worldbank.org/v2/country/USA/indicator/NY.GDP.MKTP.CD?format=json&per_page=8', 2, 30)
    try:
        rows = [x for x in json.loads(b)[1] if x['value']]
        g = [(rows[0]['date'] + '-01-01', rows[0]['value'] / 1e9)]
        print('세계은행 GDP', g)
    except Exception as e:
        print('bad worldbank', e)
        g = None
if not g:
    try:
        o = json.load(open('data/fear.json'))['buffett']
        g = [(o['gdpdate'], o['gdp'])]  # 새로 못 받으면 지난번 GDP 값을 재사용
        print('GDP 재사용')
    except Exception:
        g = None
if w and g:
    gdp = g[-1][1]  # 십억 달러(최근 분기)
    cap = [x[1] for x in w]  # 윌셔5000 지수 ≈ 시총(십억 달러)
    ratio = [x / gdp * 100 for x in cap]
    out['buffett'] = {'last': ratio[-1], 'prev': ratio[-2], 'cap': cap[-1], 'gdp': gdp, 'gdpdate': g[-1][0],
                      'pct5y': pctile(ratio, ratio[-1]), 'spark': [round(x, 1) for x in ratio[-120:]], 'asof': w[-1][0]}
try:  # 코인 공포·탐욕 지수 (alternative.me)
    j = json.loads(get('https://api.alternative.me/fng/?limit=90', 2, 30))['data']
    v = [int(x['value']) for x in j]  # 최신이 앞
    out['cfg'] = {'last': v[0], 'prev': v[1], 'w1': v[7], 'm1': v[30], 'avg90': sum(v) / len(v), 'hi90': max(v), 'lo90': min(v),
                  'spark': v[:60][::-1], 'asof': int(j[0]['timestamp'])}
except Exception as e:
    print('bad cfg', e)
print({k: (v if not isinstance(v, dict) else {a: b for a, b in v.items() if a != 'spark'}) for k, v in out.items()})
if 'vix' in out or 'buffett' in out or 'cfg' in out:
    json.dump(out, open('data/fear.json', 'w'), ensure_ascii=False)
else:
    raise SystemExit('no data')
