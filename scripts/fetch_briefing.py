#!/usr/bin/env python3
"""밤사이 시장 숫자를 직접 계산하고, 뉴스·일정과 함께 AI(GitHub Models)에게 한국어 브리핑을 쓰게 해서 data/briefing.json 으로 저장.
숫자는 모두 코드가 계산하고, AI는 설명만 쓴다 (AI가 실패하면 숫자 요약만 저장)."""
import json, os, time, urllib.request, urllib.error

UA = {'User-Agent': 'Mozilla/5.0 (compatible; JunoChartFeed/1.0)'}
KST = 9 * 3600

def get(url, tries=3, headers=None, data=None, to=30):
    for i in range(tries):
        try:
            h = dict(UA); h.update(headers or {})
            with urllib.request.urlopen(urllib.request.Request(url, headers=h, data=data), timeout=to) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            print('fail', url[:80], e.code, e.read()[:300])
            time.sleep(2 * (i + 1))
        except Exception as e:
            print('fail', url[:80], str(e)[:120])
            time.sleep(2 * (i + 1))
    return None

def chg(a, b):
    return (a / b - 1) * 100 if a and b else None

def coin(pid, name):
    b = get('https://api.exchange.coinbase.com/products/%s/candles?granularity=3600' % pid)
    if not b:
        return None
    try:
        rows = sorted(json.loads(b), key=lambda r: r[0])  # [시각, 저가, 고가, 시가, 종가, 거래량]
        now = rows[-1]; last = now[4]
        def ago(h):
            t = now[0] - h * 3600
            c = [r for r in rows if r[0] <= t]
            return c[-1][3] if c else None   # 그 시각 캔들의 시가
        r12 = [r for r in rows if r[0] > now[0] - 12 * 3600]
        return {'name': name, 'kind': 'coin', 'last': last, 'c12': chg(last, ago(12)), 'c24': chg(last, ago(24)),
                'hi12': max(r[2] for r in r12), 'lo12': min(r[1] for r in r12), 'asof': now[0]}
    except Exception as e:
        print('bad coin', pid, e)
        return None

def yahoo(sym, name, kind='idx'):
    for host in ('query1', 'query2'):
        b = get('https://%s.finance.yahoo.com/v8/finance/chart/%s?range=10d&interval=1d' % (host, sym.replace('^', '%5E')))
        if not b:
            continue
        try:
            r = json.loads(b)['chart']['result'][0]
            rows = [(t, c) for t, c in zip(r['timestamp'], r['indicators']['quote'][0]['close']) if c is not None]
            if len(rows) < 3:
                continue
            last, prev, p5 = rows[-1][1], rows[-2][1], rows[-6][1] if len(rows) >= 6 else rows[0][1]
            d = {'name': name, 'kind': kind, 'last': last, 'asof': rows[-1][0], 'c1': chg(last, prev), 'c5': chg(last, p5)}
            if kind == 'yield':
                d['bp'] = (last - prev) * 100
            return d
        except Exception as e:
            print('bad yahoo', sym, e)
    return None

facts = {}
for k, v in [('btc', coin('BTC-USD', '비트코인')), ('eth', coin('ETH-USD', '이더리움')),
             ('ixic', yahoo('^IXIC', '나스닥')), ('spx', yahoo('^GSPC', 'S&P 500')), ('vix', yahoo('^VIX', 'VIX', 'vix')),
             ('tnx', yahoo('^TNX', '미국 10년 금리(%)', 'yield')), ('krw', yahoo('KRW=X', '원/달러')),
             ('oil', yahoo('CL=F', 'WTI 유가')), ('gold', yahoo('GC=F', '금')), ('dxy', yahoo('DX-Y.NYB', '달러지수'))]:
    if v:
        facts[k] = v

def load(p):
    try:
        return json.load(open(p))
    except Exception:
        return {}

sec = load('data/sectors.json').get('items', [])
secs = [x for x in sec if x.get('k') != 'm' and x.get('d1') is not None]
secs.sort(key=lambda x: -x['d1'])
sector_txt = ''
if secs:
    sector_txt = '강한 섹터: ' + ', '.join('%s %+.1f%%' % (x['n'], x['d1']) for x in secs[:3]) + ' / 약한 섹터: ' + ', '.join('%s %+.1f%%' % (x['n'], x['d1']) for x in secs[-3:])
cfg = load('data/fear.json').get('cfg')
now = time.time()
news = [x for x in load('data/news.json').get('items', []) if now - x['t'] / 1000 < 30 * 3600]
news.sort(key=lambda x: -x['t'])
heads = []
seen = set()
for x in news:
    k = x['title'][:25]
    if k in seen:
        continue
    seen.add(k); heads.append(x['title'])
    if len(heads) >= 35:
        break
import datetime
def kst(ts):
    return datetime.datetime.utcfromtimestamp(ts + KST)
ev = []
for e in load('data/calendar.json').get('events', []):
    try:
        t = datetime.datetime.fromisoformat(e['date']).timestamp()
    except Exception:
        continue
    if now - 3 * 3600 < t < now + 36 * 3600 and e.get('impact') == 'High' and e.get('country') in ('USD', 'All', 'KRW', 'EUR', 'JPY', 'CNY'):
        ev.append('%s %s %s (예상 %s, 이전 %s)' % (kst(t).strftime('%m/%d %H:%M'), e['country'], e['title'], e.get('forecast') or '-', e.get('previous') or '-'))

def line(f):
    if f['kind'] == 'coin':
        return '%s 현재 %.0f달러, 최근 12시간 %+.2f%%, 24시간 %+.2f%% (12시간 고가 %.0f / 저가 %.0f)' % (f['name'], f['last'], f['c12'] or 0, f['c24'] or 0, f['hi12'], f['lo12'])
    if f['kind'] == 'yield':
        return '%s %.2f, 전일 대비 %+.1fbp' % (f['name'], f['last'], f['bp'])
    return '%s %.2f, 전일 대비 %+.2f%%, 5거래일 %+.2f%% (기준일 %s)' % (f['name'], f['last'], f['c1'] or 0, f['c5'] or 0, kst(f['asof']).strftime('%m/%d'))

lines = [line(f) for f in facts.values()]
if sector_txt:
    lines.append('미국 섹터 ETF 1일: ' + sector_txt)
if cfg:
    lines.append('코인 공포·탐욕 지수 %d (어제 %d)' % (cfg['last'], cfg['prev']))
out = {'updated': int(now * 1000), 'facts': facts, 'sector': sector_txt, 'events': ev, 'ai': False, 'brief': None, 'model': None}

PROMPT = """너는 한국어로 쓰는 시장 브리핑 작성자다. 사용자는 밤새 자고 일어나 지난 시장 상황을 빠르게 알고 싶어 한다.
아래 [숫자]와 [뉴스 제목], [오늘 일정]에 적힌 내용만 근거로 쓴다. 없는 사실, 숫자, 원인을 지어내지 마라. 원인은 뉴스 제목에 근거가 있을 때만 "~때문으로 보인다/~영향일 수 있다"처럼 추정 표현으로 쓰고, 근거가 없으면 "뚜렷한 원인은 확인되지 않았다"고 써라.
매수·매도 같은 투자 지시는 하지 마라. "확인할 것/대비할 것"은 일정, 변동성, 위험 관리처럼 일반적인 수준으로만 쓴다.
반드시 아래 JSON 형식만 출력한다:
{"headline":"한 문장 요약","overnight":["밤사이 일어난 일 3~5개, 각각 숫자 포함"],"reasons":["움직임의 추정 이유 2~4개(근거가 된 뉴스 언급)"],"watch":["오늘 확인하고 대비할 것 2~4개"]}
각 항목은 한두 문장으로 쉽게 써라.

[숫자]
%s

[오늘 일정(중요도 높음, 한국시간)]
%s

[뉴스 제목(최근 30시간)]
%s
"""

class NoRedir(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None

def probe(url, tok, body):
    try:
        op = urllib.request.build_opener(NoRedir)
        r = op.open(urllib.request.Request(url, data=body, headers={'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json', 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'}), timeout=60)
        return r.status, dict(r.headers), r.read()[:300]
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()[:300]
    except Exception as e:
        return 'ERR', {}, str(e)[:200]

tok = os.environ.get('GITHUB_TOKEN')
if tok:
    try:
        r = urllib.request.urlopen(urllib.request.Request('https://models.github.ai/catalog/models', headers={'Authorization': 'Bearer ' + tok, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'}), timeout=30)
        print('CATALOG', r.status, r.read()[:300])
    except Exception as e:
        print('CATALOG ERR', e, getattr(e, 'read', lambda: b'')()[:300])
    print('PROBE', probe('https://models.github.ai/inference/chat/completions', tok, json.dumps({'model': 'openai/gpt-4.1-mini', 'messages': [{'role': 'user', 'content': 'ping'}]}).encode()))
if tok:
    body = PROMPT % ('\n'.join(lines), '\n'.join(ev) or '없음', '\n'.join('- ' + h for h in heads) or '없음')
    for model, url in (('openai/gpt-4.1-mini', 'https://models.github.ai/inference/chat/completions'), ('openai/gpt-4o-mini', 'https://models.github.ai/inference/chat/completions'),
                       ('gpt-4o-mini', 'https://models.inference.ai.azure.com/chat/completions')):
        req = json.dumps({'model': model, 'messages': [{'role': 'user', 'content': body}], 'temperature': 0.3, 'response_format': {'type': 'json_object'}}).encode()
        b = get(url, 2, {'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json', 'Accept': 'application/json'}, req, 90)
        if not b:
            continue
        try:
            txt = json.loads(b)['choices'][0]['message']['content']
            br = json.loads(txt)
            if br.get('headline') and isinstance(br.get('overnight'), list):
                out.update({'ai': True, 'brief': {k: br.get(k) for k in ('headline', 'overnight', 'reasons', 'watch')}, 'model': model})
                break
        except Exception as e:
            print('bad ai output', model, url, str(e)[:100], str(b)[:200])
else:
    print('GITHUB_TOKEN 없음')

if not out['ai']:
    out['brief'] = {'headline': '', 'overnight': lines[:6], 'reasons': [], 'watch': ev[:4]}
print(json.dumps({k: v for k, v in out.items() if k != 'facts'}, ensure_ascii=False)[:1500])
if not facts:
    raise SystemExit('no facts')
json.dump(out, open('data/briefing.json', 'w'), ensure_ascii=False)
