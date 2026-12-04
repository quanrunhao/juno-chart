#!/usr/bin/env python3
"""경제 캘린더(JSON)와 뉴스(RSS)를 받아서 data/*.json 으로 저장 (GitHub Actions에서 주기적으로 실행)."""
import json, time, re, urllib.request, urllib.parse
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

UA = {'User-Agent': 'Mozilla/5.0 (compatible; JunoChartFeed/1.0)'}
CAL = ['https://nfs.faireconomy.media/ff_calendar_thisweek.json', 'https://nfs.faireconomy.media/ff_calendar_nextweek.json']
NEWS = [
    ('cd', '코인데스크', 'https://www.coindesk.com/arc/outboundfeeds/rss/'),
    ('ct', '코인텔레그래프', 'https://cointelegraph.com/rss'),
    ('gk', '비트코인(한국어)', 'https://news.google.com/rss/search?q=' + urllib.parse.quote('비트코인 OR 이더리움') + '&hl=ko&gl=KR&ceid=KR:ko'),
    ('ge', '경제·증시(한국어)', 'https://news.google.com/rss/search?q=' + urllib.parse.quote('연준 OR 금리 OR 나스닥 OR 환율') + '&hl=ko&gl=KR&ceid=KR:ko'),
]

def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=25) as r:
                return r.read()
        except Exception as e:
            print('fail', url[:60], e)
            time.sleep(3 * (i + 1))
    return None

def save(path, obj):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))

events = []
for u in CAL:
    b = get(u)
    if b:
        try:
            events += json.loads(b)
        except Exception as e:
            print('bad json', e)
if events:
    save('data/calendar.json', {'updated': int(time.time() * 1000), 'events': events})
    print('calendar', len(events))

items = []
per = {}
for sid, name, u in NEWS:
    b = get(u)
    if not b:
        continue
    try:
        root = ET.fromstring(b)
    except Exception as e:
        print('bad xml', sid, e); continue
    for it in root.iter('item'):
        title = (it.findtext('title') or '').strip(); link = (it.findtext('link') or '').strip()
        try:
            t = int(parsedate_to_datetime(it.findtext('pubDate')).timestamp() * 1000)
        except Exception:
            t = int(time.time() * 1000)
        if title and link and per.get(sid, 0) < 50:
            per[sid] = per.get(sid, 0) + 1
            items.append({'title': re.sub(r'\s+', ' ', title), 'link': link, 't': t, 'src': name, 'sid': sid})
if items:
    items.sort(key=lambda x: -x['t'])
    save('data/news.json', {'updated': int(time.time() * 1000), 'items': items[:200]})
    print('news', len(items))
