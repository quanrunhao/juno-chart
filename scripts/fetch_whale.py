#!/usr/bin/env python3
"""최근 24시간 비트코인 대형 전송(출력 합계 기준 상위)을 받아 data/whale_btc.json 으로 저장 (GitHub Actions에서 실행)."""
import json, time, urllib.parse, urllib.request

UA = {'User-Agent': 'Mozilla/5.0 (compatible; JunoChartFeed/1.0)'}

def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return r.read()
        except Exception as e:
            print('fail', url[:90], e)
            time.sleep(3 * (i + 1))
    return None

since = time.strftime('%Y-%m-%d %H:%M:%S', time.gmtime(time.time() - 86400))
q = 'time(%s..)' % since
url = 'https://api.blockchair.com/bitcoin/transactions?' + urllib.parse.urlencode({'q': q, 's': 'output_total(desc)', 'limit': 25})
b = get(url)
if not b:
    raise SystemExit('no data')
try:
    rows = json.loads(b)['data']
except Exception as e:
    print(b[:300])
    raise SystemExit('bad json %s' % e)
items = []
for r in rows:
    try:
        tm = int(time.mktime(time.strptime(r['time'], '%Y-%m-%d %H:%M:%S')) - time.timezone)
        items.append({'hash': r['hash'], 't': tm, 'btc': r['output_total'] / 1e8, 'usd': r.get('output_total_usd')})
    except Exception as e:
        print('skip', e)
if not items:
    raise SystemExit('empty')
json.dump({'updated': int(time.time() * 1000), 'items': items}, open('data/whale_btc.json', 'w'), ensure_ascii=False)
print(len(items), items[0])
