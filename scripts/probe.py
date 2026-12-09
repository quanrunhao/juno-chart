import json,urllib.request
H={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36','Accept':'application/json,text/plain,*/*','Referer':'https://m.stock.naver.com/'}
T={
 'naver_marketvalue':'https://m.stock.naver.com/api/stocks/marketValue/KOSPI?page=1&pageSize=5',
 'naver_polling':'https://polling.finance.naver.com/api/realtime?query=SERVICE_ITEM:005930,000660',
 'naver_basic':'https://m.stock.naver.com/api/stock/005930/basic',
 'yahoo_chart':'https://query1.finance.yahoo.com/v8/finance/chart/005930.KS?range=1d&interval=5m',
 'yahoo_quote':'https://query1.finance.yahoo.com/v7/finance/quote?symbols=005930.KS,000660.KS',
 'krx':'https://data.krx.co.kr/',
}
out={}
for k,u in T.items():
    try:
        r=urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=20)
        out[k]=[r.status,r.read(400).decode('utf8','ignore')]
    except Exception as e:
        out[k]=['ERR',str(e)[:160]]
json.dump(out,open('data/probe.json','w'),ensure_ascii=False,indent=1)
