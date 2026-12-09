"""코스피 시가총액 상위 종목의 현재가를 네이버 증권에서 받아 data/kospi.json 으로 저장한다 (장중 5분마다)."""
import json, os, time, urllib.request

H = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
     'Accept': 'application/json,text/plain,*/*', 'Referer': 'https://m.stock.naver.com/'}
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'kospi.json')
PAGES = 2           # 1페이지 = 100종목 → 시가총액 상위 200개
LIST = 'https://m.stock.naver.com/api/stocks/marketValue/KOSPI?page=%d&pageSize=100'
POLL = 'https://polling.finance.naver.com/api/realtime?query=SERVICE_ITEM:%s'


def get(url, enc='utf8'):
    return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=H), timeout=25).read().decode(enc, 'replace'))


def num(s, d=None):
    try:
        return float(str(s).replace(',', ''))
    except Exception:
        return d


def main():
    stocks, status, openmsg = [], None, None
    for pg in range(1, PAGES + 1):
        j = get(LIST % pg)
        status = status or j.get('marketStatus')
        openmsg = openmsg or j.get('localOpenTimeDesc')
        for s in j.get('stocks', []):
            stocks.append({'c': s['itemCode'], 'n': s['stockName'], 'p': num(s.get('closePriceRaw') or s.get('closePrice')),
                           'd': num(s.get('compareToPreviousClosePriceRaw') or s.get('compareToPreviousClosePrice')),
                           'r': num(s.get('fluctuationsRatio')), 'v': num(s.get('accumulatedTradingVolumeRaw')),
                           'a': num(s.get('accumulatedTradingValueRaw')), 'm': num(s.get('marketValueRaw')),
                           't': s.get('localTradedAt')})
        time.sleep(0.5)
    # 고가·저가·시가는 실시간 시세 API에서 (실패해도 나머지는 그대로 저장)
    try:
        by = {s['c']: s for s in stocks}
        codes = list(by)
        for i in range(0, len(codes), 50):
            d = get(POLL % ','.join(codes[i:i + 50]), 'euc-kr')['result']['areas'][0]['datas']
            for x in d:
                s = by.get(x.get('cd'))
                if s:
                    s['h'], s['l'], s['o'] = x.get('hv'), x.get('lv'), x.get('ov')
            time.sleep(0.5)
    except Exception as e:
        print('고저가 실패:', str(e)[:100])
    if not stocks:
        raise SystemExit('종목을 받지 못함')
    out = {'updated': int(time.time() * 1000), 'status': status, 'msg': openmsg, 'src': '네이버 증권', 'stocks': stocks}
    old = None
    try:
        old = json.load(open(OUT))
    except Exception:
        pass
    # 장이 닫혀 값이 그대로면 쓰지 않는다 (불필요한 커밋 방지)
    if old and old.get('stocks') == stocks and status != 'OPEN':
        print('변화 없음')
        return
    json.dump(out, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('저장', len(stocks), '종목', status)


main()
