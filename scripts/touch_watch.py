"""닿음신호 서버 감시: data/touchwatch.json 의 선에 가격이 닿았는지 5분봉으로 확인해 텔레그램으로 알린다.
시세는 OKX(무기한 스왑) 5분봉. (바이비트는 GitHub 서버에서 막혀 있음)
상태(어느 쪽에 있었는지)는 data/ 가 아니라 .state/touchstate.json 에 두고 Actions 캐시로 이어 받는다."""
import json, os, sys, urllib.request, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WATCH = os.path.join(ROOT, 'data', 'touchwatch.json')
STATE = os.path.join(ROOT, '.state', 'touchstate.json')
TG_TOKEN, TG_CHAT = os.environ.get('TG_TOKEN', ''), os.environ.get('TG_CHAT', '')


def get(url):
    r = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=20)
    return json.loads(r.read().decode('utf8'))


def okx_inst(sym):
    return sym[:-4] + '-USDT-SWAP' if sym.endswith('USDT') else None


def bars(sym):
    """[(시작초, 고가, 저가, 종가)] 오래된 순"""
    inst = okx_inst(sym)
    if not inst:
        return []
    j = get('https://www.okx.com/api/v5/market/candles?instId=%s&bar=5m&limit=100' % inst)
    if j.get('code') != '0':
        raise RuntimeError(j.get('msg'))
    return [(int(r[0]) // 1000, float(r[2]), float(r[3]), float(r[4])) for r in reversed(j['data'])]


def values(d, t):
    a = d['pts'][0]
    b = d['pts'][1] if len(d['pts']) > 1 else None
    if d['type'] == 'hline' or not b or b['t'] == a['t']:
        base = a['p']
    else:
        base = a['p'] + (b['p'] - a['p']) * (t - a['t']) / (b['t'] - a['t'])
    if d['type'] != 'channel':
        return [base]
    n, off = d.get('n', 2), d.get('off', 0)
    return [base + k * off for k in range(-n, n + 1)]


def tg(text):
    if not TG_TOKEN or not TG_CHAT:
        print('텔레그램 TG_TOKEN / TG_CHAT 이 없어 알림을 보내지 못함:', text)
        return
    data = urllib.parse.urlencode({'chat_id': TG_CHAT, 'text': text}).encode()
    try:
        urllib.request.urlopen('https://api.telegram.org/bot%s/sendMessage' % TG_TOKEN, data, timeout=20)
    except Exception as e:
        print('텔레그램 전송 실패:', type(e).__name__)


def main():
    if not os.path.exists(WATCH):
        print('감시할 선 없음')
        return
    lines = json.load(open(WATCH)).get('lines', [])
    st = {}
    if os.path.exists(STATE):
        try:
            st = json.load(open(STATE))
        except Exception:
            st = {}
    sides, since = st.get('sides', {}), st.get('since', {})
    newsides, newsince, msgs = {}, {}, []
    for sym in sorted({l['sym'] for l in lines}):
        try:
            bs = bars(sym)
        except Exception as e:
            print(sym, '시세 실패:', str(e)[:80])
            for l in lines:
                if l['sym'] == sym:
                    for k in list(sides):
                        if k.startswith(l['id'] + '|'):
                            newsides[k] = sides[k]
            if sym in since:
                newsince[sym] = since[sym]
            continue
        if not bs:
            print(sym, 'OKX에 없는 종목')
            continue
        first_run = sym not in since
        todo = bs[-1:] if first_run else [b for b in bs if b[0] >= since[sym]]
        for l in [x for x in lines if x['sym'] == sym]:
            for (t, hi, lo, cl) in todo:
                for i, v in enumerate(values(l, t)):
                    key = '%s|%d' % (l['id'], i)
                    side = 1 if lo > v else (-1 if hi < v else 0)
                    prev = sides.get(key) if key not in newsides else newsides[key]
                    newsides[key] = side
                    if prev is None or side != 0 or prev == 0:
                        continue
                    nm = {'hline': '수평선', 'trend': '추세선', 'ray': '연장선', 'channel': '채널'}.get(l['type'], '선')
                    msgs.append('%s 가격이 %s에 닿음 (선 %.6g, 현재 %.6g)' % (sym[:-4], nm, v, cl))
        newsince[sym] = bs[-1][0]
    for m in msgs:
        tg('🔔 닿음신호 (서버)\n' + m)
        print(m)
    os.makedirs(os.path.dirname(STATE), exist_ok=True)
    json.dump({'sides': newsides, 'since': newsince}, open(STATE, 'w'))
    print('확인한 선', len(lines), '개 · 알림', len(msgs), '건')


main()
