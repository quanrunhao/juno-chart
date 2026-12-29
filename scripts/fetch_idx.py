#!/usr/bin/env python3
"""실제 미국 지수·ETF 봉(정규장만)을 야후에서 받아 data/idx/<코드>_<시간대>.json 으로 저장한다 (GitHub Actions에서 실행).
사용: fetch_idx.py [intra|daily|all]  (기본 all)"""
import json, os, sys, time, urllib.request

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'}
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'idx')
# 코드(차트에서는 @코드) : (야후 티커, 한글 이름)
SYMS = {
    'SOXX': ('SOXX', '반도체 ETF (SOXX)'), 'QQQ': ('QQQ', '나스닥100 ETF (QQQ)'), 'SPY': ('SPY', 'S&P500 ETF (SPY)'),
    'SMH': ('SMH', '반도체 ETF (SMH)'), 'IWM': ('IWM', '러셀2000 ETF (IWM)'), 'DIA': ('DIA', '다우 ETF (DIA)'),
    'TLT': ('TLT', '미국 장기채 ETF (TLT)'), 'GLD': ('GLD', '금 ETF (GLD)'),
    'IXIC': ('^IXIC', '나스닥 종합지수'), 'NDX': ('^NDX', '나스닥100 지수'), 'GSPC': ('^GSPC', 'S&P500 지수'),
    'SOX': ('^SOX', '필라델피아 반도체지수'), 'DJI': ('^DJI', '다우존스 지수'), 'RUT': ('^RUT', '러셀2000 지수'),
    'VIX': ('^VIX', 'VIX 공포지수'),
}
# 국내: 지수 + 코스피 시가총액 상위 종목(data/kospi.json, 없으면 고정 목록)
KR = {'KS11': ('^KS11', '코스피 지수'), 'KQ11': ('^KQ11', '코스닥 지수'), 'KS200': ('^KS200', '코스피200 지수'),
      '069500': ('069500.KS', 'KODEX 200'), '122630': ('122630.KS', 'KODEX 레버리지')}
KR_TOP = 30
FALLBACK = {'005930': '삼성전자', '000660': 'SK하이닉스', '373220': 'LG에너지솔루션', '207940': '삼성바이오로직스', '005380': '현대차',
            '402340': 'SK스퀘어', '000270': '기아', '035420': 'NAVER', '105560': 'KB금융', '055550': '신한지주'}


def kr_syms():
    out = dict(KR)
    try:
        j = json.load(open(os.path.join(os.path.dirname(OUT), 'kospi.json')))
        top = sorted(j['stocks'], key=lambda x: -(x.get('m') or 0))
        names = {}
        for x in top:
            if x['c'].isdigit() and x['c'].endswith('0'):      # 우선주(끝자리 5·7·9 등)는 뺀다
                names[x['c']] = x['n']
            if len(names) >= KR_TOP:
                break
    except Exception as e:
        print('kospi.json 없음', e); names = FALLBACK
    for c, n in names.items():
        out[c] = (c + '.KS', n)
    return out
# 시간대 : (야후 interval, range)
INTRA = {'5': ('5m', '30d'), '15': ('15m', '60d'), '30': ('30m', '60d'), '60': ('60m', '730d')}
DAILY = {'D': ('1d', 'max')}


def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return json.loads(r.read().decode())
        except Exception as e:
            print('fail', url[:90], e)
            time.sleep(2 * (i + 1))
    return None


def fetch(tk, itv, rng):
    for host in ('query1', 'query2'):
        j = get('https://%s.finance.yahoo.com/v8/finance/chart/%s?interval=%s&range=%s&includePrePost=false' % (host, tk.replace('^', '%5E'), itv, rng))
        try:
            r = j['chart']['result'][0]
            off = r['meta'].get('gmtoffset', 0)
            q = r['indicators']['quote'][0]
            bars = []
            for i, t in enumerate(r['timestamp']):
                o, h, l, c = q['open'][i], q['high'][i], q['low'][i], q['close'][i]
                if None in (o, h, l, c):
                    continue
                v = q['volume'][i] or 0
                if itv == '1d':
                    t = (t + off) // 86400 * 86400      # 거래소 날짜의 UTC 0시로 맞춘다 (바이비트 일봉과 같은 방식)
                bars.append([int(t), round(o, 4), round(h, 4), round(l, 4), round(c, 4), v])
            if len(bars) > 5:
                return bars
        except Exception as e:
            print('bad', tk, itv, e)
    return None


def main():
    args = sys.argv[1:] or ['all']; which = args[0]; reg = args[1] if len(args) > 1 else 'both'
    jobs = {}
    if which in ('intra', 'all'):
        jobs.update(INTRA)
    if which in ('daily', 'all'):
        jobs.update(DAILY)
    os.makedirs(OUT, exist_ok=True)
    ok = 0
    krs = kr_syms()
    todo = []
    if reg in ('us', 'both'):
        todo += [(c, v, 'us') for c, v in SYMS.items()]
    if reg in ('kr', 'both'):
        todo += [(c, v, 'kr') for c, v in krs.items()]
    for code, (tk, name), rg in todo:
        for tf, (itv, rng) in jobs.items():
            bars = fetch(tk, itv, rng)
            time.sleep(0.4)
            if not bars:
                continue
            with open(os.path.join(OUT, '%s_%s.json' % (code, tf)), 'w') as f:
                json.dump({'s': code, 'tf': tf, 'bars': bars}, f, separators=(',', ':'))
            ok += 1
    with open(os.path.join(OUT, 'index.json'), 'w') as f:
        json.dump({'updated': int(time.time() * 1000),
                   'syms': [{'c': c, 'n': v[1]} for c, v in SYMS.items()] +
                           [{'c': c, 'n': v[1], 'r': 'kr', 'p': 0 if c.isdigit() else 2} for c, v in krs.items()],
                   'tfs': ['5', '15', '30', '60', 'D']}, f, ensure_ascii=False, separators=(',', ':'))
    print('saved', ok)


main()
