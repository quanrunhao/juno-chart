import json,urllib.request
H={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36','Accept':'application/json,text/plain,*/*','Referer':'https://m.stock.naver.com/'}
def g(u):
    return json.loads(urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=20).read().decode('utf8'))
out={}
try:
    j=g('https://m.stock.naver.com/api/stocks/marketValue/KOSPI?page=1&pageSize=100')
    out['mv_keys']=list(j.keys()); out['mv_count']=len(j['stocks']); out['mv_total']=j.get('totalCount'); out['mv_first']=j['stocks'][0]
    j2=g('https://m.stock.naver.com/api/stocks/marketValue/KOSPI?page=2&pageSize=100'); out['mv2_count']=len(j2['stocks']); out['mv2_first']=j2['stocks'][0]['stockName']
except Exception as e: out['mv_err']=str(e)[:200]
try:
    codes=','.join(s['itemCode'] for s in j['stocks'][:60])
    p=g('https://polling.finance.naver.com/api/realtime?query=SERVICE_ITEM:'+codes)
    d=p['result']['areas'][0]['datas']; out['poll_count']=len(d); out['poll_first']=d[0]; out['poll_interval']=p['result'].get('pollingInterval'); out['time']=p['result'].get('time')
except Exception as e: out['poll_err']=str(e)[:200]
try:
    j3=g('https://m.stock.naver.com/api/stocks/marketValue/KOSDAQ?page=1&pageSize=3'); out['kosdaq']=[s['stockName'] for s in j3['stocks']]
except Exception as e: out['kosdaq_err']=str(e)[:200]
json.dump(out,open('data/probe.json','w'),ensure_ascii=False,indent=1)
